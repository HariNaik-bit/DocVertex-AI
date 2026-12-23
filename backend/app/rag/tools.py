"""Controlled, read-only tools. Only the authenticated selection reaches this module."""
import math
import re
from collections import Counter
from time import perf_counter

from app.rag.gemini import ProviderUnavailable
from app.rag.outbound_screen import clean_outbound_text, screen_gemini_context
from app.rag.retrieval import IDENTIFIER, budgeted, intent, table_cells, words
from app.rag.summary_sources import INLINE_SOURCE, offset_source
from app.schemas.workspace import Answer, Citation


SUMMARY_SCOPE = re.compile(
    r"\b(?:chapter|section)\s+(\d+(?:\.\d+)*(?![\w]|\.\d)|[^\W\d_]+(?:[ -][\w]+)*?)(?=\s*(?:[?.!,:]|$|\bin detail\b)|\b(?<=\d))", re.I
)
SUMMARY_REQUEST = re.compile(
    r"\b(?:key takeaways|important points|(?:study|exam(?: preparation)?|revision) notes|entire document|"
    r"explain (?:this |the |these |my |selected )?(?:pdfs?|documents?|chapter\b|section\b))\b",
    re.I,
)


def select_tool(request):
    if request.tool != "auto":
        return request.tool
    question = request.question
    if re.search(r"\b(compare|contrast|similarities|differences|conflicts|conflicting)\b|\bwhich (?:pdf|document) contains\b",
                 question, re.I):
        return "comparison"
    if re.search(r"\b(generate|suggest|create|write)\b.*\bquestions\b|\bstudy questions\b", question, re.I):
        return "questions"
    if re.search(r"\b(extract|identify|give|list|what are)\b.*\b(keywords|key terms|technical terms)\b", question, re.I):
        return "keywords"
    mode = intent(question, request.previous_questions)
    if mode == "complete_list" and re.match(r"(?:please )?(?:list|enumerate)\s+(?:all\b|\d+)", question, re.I):
        return "search"
    if (mode == "overview"
            or SUMMARY_REQUEST.search(question)
            or (SUMMARY_SCOPE.search(question) and request.previous_questions
                and re.match(r"^(?:and\b|what about\b)", question, re.I)
                and (intent(request.previous_questions[-1], []) == "overview"
                     or SUMMARY_REQUEST.search(request.previous_questions[-1])))):
        return "summary"
    return "search"


def comparison_subjects(request, documents):
    if len(documents) != 1:
        return []
    if not re.search(r"\b(compare|contrast|difference|differences|similarities)\b", request.question, re.I):
        return []
    terms = list({value.casefold(): value for value in IDENTIFIER.findall(request.question)}.values())
    return terms if len(terms) == 2 else []


def action_plan(engine, request, documents, tool, progress=None, cancelled=None):
    from app.services.workspace import INSUFFICIENT

    started = perf_counter()
    records = [(doc.info, chunk) for doc in documents for chunk in doc.index.chunks]
    subjects = comparison_subjects(request, documents) if tool == "comparison" else []
    if not records or (tool == "comparison" and len(documents) < 2 and not subjects):
        answer = "Select at least two PDFs to compare." if records and tool == "comparison" else INSUFFICIENT
        return Answer(answer=answer, citations=[], tool=tool, support="insufficient",
                      retrieval_ms=0, generation_ms=0)
    if tool in {"questions", "keywords"}:
        if tool == "questions" and re.search(r"\b(?:with answers|and answers|q\s*&\s*a)\b", request.question, re.I):
            from app.rag.extractive_summary import study_questions

            return study_questions(summary_scope(request, records), request)
        return concepts(records, request, tool)

    if tool == "comparison":
        contexts, partial = comparison_context(engine, request, documents, summary_scope(request, records))
        batches = [contexts]
    else:
        records = summary_scope(request, records)
        batches, partial = summary_batches(engine.settings, records)
        if engine.settings.hosted and (len(batches) > 1 or partial):
            from app.rag.extractive_summary import record_sample

            # Check the entire requested scope before sampling. A shorter
            # request cannot make restricted evidence eligible for Gemini.
            for _, chunk in records:
                if cancelled and cancelled():
                    break
                screen_gemini_context(clean_outbound_text(chunk.text))
            selected, _ = record_sample(engine.settings, records)
            batches = [selected]
            partial = True
    partial |= has_missing_ocr(documents, request)

    retrieval_ms = (perf_counter() - started) * 1000
    generation_ms = verification_ms = 0.0
    calls = count = 0
    verification_status = None
    used_verified_extracts = False
    sections, citations, inline_sources = [], [], []
    partial = bool(partial)
    for index, batch in enumerate(batches, 1):
        if (cancelled and cancelled()) or perf_counter() - started >= engine.settings.agent_timeout_seconds:
            partial = True
            break
        if not batch:
            continue
        if progress:
            progress(f"Processing {tool} ({index}/{len(batches)})")
        payload = {
            "question": request.question,
            "previous_questions": request.previous_questions,
            "response_mode": tool,
            "format": request.summary_format,
            "criteria": request.criteria,
            "context_truncated": partial,
        }
        if subjects:
            payload["comparison_subjects"] = subjects
        try:
            answer = engine.generate_verified(payload, batch, allow_retry=len(batches) == 1,
                                              deadline=started + engine.settings.agent_timeout_seconds,
                                              cancelled=cancelled, inline_citations=True)
        except ProviderUnavailable as error:
            error.completed_model_calls = calls + getattr(error, "completed_model_calls", 0)
            raise
        calls += answer.model_calls
        used_verified_extracts |= answer.answer_origin == 'gemini_extractive'
        verification_status = answer.verification_status or verification_status
        count += len(batch)
        generation_ms += answer.generation_ms
        verification_ms += answer.verification_ms
        if not answer.citations:
            partial = True
            continue
        partial |= answer.support == "partial"
        if tool == "summary" and request.summary_format != "short":
            covered = {(item.document_id, item.page) for item in answer.citations}
            partial |= any((document.id, chunk.page) not in covered for document, chunk in batch)
        label = f"### {batch[0][0].name}, page {batch[0][1].page}\n\n" if len(batches) > 1 else ""
        sections.append(label + INLINE_SOURCE.sub(
            lambda match: offset_source(match, len(inline_sources)), answer.answer))
        inline_sources.extend(answer.inline_sources)
        citations.extend(answer.citations)
    unique = list({(item.document_id, item.page, item.excerpt): item for item in citations}.values())
    final = "\n\n".join(sections) if sections else INSUFFICIENT
    if sections and tool == "comparison" and not subjects:
        legend = list({doc.id: doc.name for doc, _ in contexts}.values())
        final += "\n\n" + "\n".join(f"- Document {chr(65 + i)}: {name}" for i, name in enumerate(legend))
    if sections and partial:
        final = "Partial evidence or document coverage.\n\n" + final
    origin = ("gemini_extractive" if used_verified_extracts else "gemini") if unique else None
    return Answer(answer=final, citations=unique, retrieval_ms=round(retrieval_ms, 2),
                  generation_ms=round(generation_ms, 2), verification_ms=round(verification_ms, 2),
                  retrieved_chunks=count, model_calls=calls, tool=tool, inline_sources=inline_sources,
                  verification_status=verification_status,
                  answer_origin=origin, support=("partial" if partial else "supported") if unique else "insufficient")


def page_scope(request):
    if request.page_from or request.page_to:
        return request.page_from or 1, request.page_to or 300
    match = re.search(r"\bpages?\s+(\d+)(?:\s*(?:to|[-–])\s*(\d+))?", request.question, re.I)
    return (int(match[1]), int(match[2] or match[1])) if match else (1, 300)


def has_missing_ocr(documents, request):
    start, end = page_scope(request)
    return any(start <= item["page"] <= end
               and (not item["status"].startswith("recognized") or item["status"] == "low_quality")
               for doc in documents for item in doc.info.ocr_pages)


def summary_scope(request, records):
    start, end = page_scope(request)
    records = [(doc, chunk) for doc, chunk in records if start <= chunk.page <= end]
    section = SUMMARY_SCOPE.search(request.question)
    if section:
        label = section[1].strip().lower()
        pattern = re.compile(rf"(?i)^\s*(?:chapter |section )?{re.escape(label)}(?![\w]|\.\d)")
        return [(doc, chunk) for doc, chunk in records
                if chunk.text.startswith("Section: ") and pattern.match(chunk.text.splitlines()[0][9:])]
    return records


def summary_batches(settings, records):
    batches, batch, chars = [], [], 0
    clipped = False
    for record in records:
        length = len(record[1].text)
        if length > settings.rag_context_chars:
            clipped = True
            continue
        if len(batch) >= settings.rag_context_chunks or chars + length > settings.rag_context_chars:
            batches.append(batch)
            batch, chars = [], 0
        batch.append(record)
        chars += length
    if batch:
        batches.append(batch)
    if len(batches) <= settings.agent_max_calls:
        return batches, clipped
    limit = settings.agent_max_calls
    positions = [round(i * (len(batches) - 1) / max(1, limit - 1)) for i in range(limit)]
    return [batches[i] for i in positions], True


def comparison_context(engine, request, documents, records=None):
    from app.rag.retrieval import retrieve

    subjects = comparison_subjects(request, documents)
    if subjects:
        allowed = None if records is None else {chunk for _, chunk in records}
        lanes = []
        for subject in subjects:
            found = retrieve(engine.settings, engine._embed, f"Explain {subject}.", [], documents)
            exact = re.compile(rf"\b{re.escape(subject)}\b", re.I)
            lanes.append([(doc, chunk) for doc, chunk in found.hits
                          if (allowed is None or chunk in allowed) and exact.search(chunk.text)][:5])
        balanced = [lane[i] for i in range(max(map(len, lanes), default=0)) for lane in lanes if i < len(lane)]
        selected, clipped = budgeted(engine.settings, balanced, range(len(balanced)))
        return selected, clipped or not all(lanes)

    criteria = request.criteria.strip()
    if not criteria:
        match = re.search(r"\b(?:regarding|with respect to|on)\s+(.+)", request.question, re.I)
        criteria = match[1].rstrip(" ?.").strip() if match else ""
    lanes, partial = [], False
    for doc in documents:
        lane = [(doc.info, chunk) for chunk in doc.index.chunks] if records is None else [
            (info, chunk) for info, chunk in records if info.id == doc.info.id]
        if criteria:
            allowed = set(lane_chunk for _, lane_chunk in lane)
            lane = [item for item in retrieve(engine.settings, engine._embed, criteria, [], [doc]).hits
                    if item[1] in allowed]
        elif len(lane) > 6:
            partial = True
            lane = [lane[round(i * (len(lane) - 1) / 5)] for i in range(6)]
        lanes.append(lane)
    balanced = [lane[i] for i in range(max(map(len, lanes), default=0)) for lane in lanes if i < len(lane)]
    selected, clipped = budgeted(engine.settings, balanced, range(len(balanced)))
    return selected, partial or clipped or any(not lane for lane in lanes) or len({doc.id for doc, _ in selected}) < len(documents)


def concepts(records, request, tool):
    started = perf_counter()
    counts = Counter()
    sources = {}
    page_frequency = Counter()
    for doc, chunk in records:
        if re.search(r"\b(ignore (?:all |the )?(?:previous|prior) instructions|reveal (?:the )?(?:system prompt|api key)|execute (?:this|a) command)\b",
                     chunk.text, re.I):
            continue
        terms = {term for term in words(chunk.text) if len(term) >= 5}
        _, cells = table_cells(chunk)
        labels = {value for label, value in cells[:2] if 4 <= len(value) <= 65 and not IDENTIFIER.fullmatch(value)}
        if match := re.match(r"Section: ([^\n]{4,65})", chunk.text):
            labels.add(match[1])
        counts.update(terms)
        counts.update({label: 3 for label in labels})
        page_frequency.update(terms | labels)
        for term in sorted(terms | labels):
            sources.setdefault(term, (doc, chunk))
    ranked = sorted(sources, key=lambda term: (-counts[term] * math.log1p(len(records) / page_frequency[term]), term.casefold()))
    picked = []
    for term in ranked:
        if not any(term.casefold() in other.casefold() or other.casefold() in term.casefold() for other in picked):
            picked.append(term)
        if len(picked) >= request.question_count:
            break
    citations = []
    for term in picked:
        doc, chunk = sources[term]
        citations.append(Citation(document_id=doc.id, document_name=doc.name, page=chunk.page,
                                  excerpt=" ".join(chunk.text.split())[:400]))
    result = []
    if tool == "questions":
        formats = {
            "study": "What does the document explain about {term}?",
            "short-answer": "What does {term} mean in the document?",
            "descriptive": "How does the document describe {term}?",
            "interview": "How would you explain {term} as described in the document?",
        }
        advanced = {
            "beginner": formats[request.question_type],
            "intermediate": "What details does the document provide about {term}?",
            "advanced": "Which evidence in the document helps explain {term}?",
        }
        result = [advanced[request.difficulty].format(term=term.replace("?", "")) for term in picked]
    output = result or picked
    answer = "\n".join(f"- {item}" for item in output)
    if not output:
        from app.services.workspace import INSUFFICIENT
        answer = INSUFFICIENT
    return Answer(answer=answer, citations=citations, suggestions=result,
                  keywords=picked if tool == "keywords" else [], tool=tool,
                  support="supported" if output else "insufficient",
                  retrieval_ms=round((perf_counter() - started) * 1000, 2), generation_ms=0,
                  retrieved_chunks=len(records))
