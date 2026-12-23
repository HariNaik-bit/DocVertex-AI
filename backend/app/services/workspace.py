import re
from threading import BoundedSemaphore
from time import perf_counter

from app.core.config import Settings
from app.rag.function_encoder import SentenceEncoder
from app.rag.index import Chunk
from app.rag.retrieval import IDENTIFIER, NUMBERED_LINE, catalog_table_item, retrieve, table_cells, topic_words
from app.rag.tools import action_plan, select_tool
from app.rag.extractive_summary import explain_locally, summarize_locally, summary_from_verified_quotes
from app.rag.summary_sources import INLINE_SOURCE, source_marker
from app.rag.verification import assess, numeric_claims
from app.rag.gemini import GeminiBudgetExceeded, GeminiGenerator, ProviderUnavailable
from app.rag.outbound_screen import GeminiContentBlocked, clean_outbound_text, screen_gemini_context
from app.services.pdf_text import original_pdf_quote
from app.services.workspace_errors import DocumentLimit, DuplicateDocument, IndexUnavailable
from app.schemas.workspace import Answer, AskRequest, Citation, DocumentInfo

INSUFFICIENT = "I couldn't find sufficient information in the uploaded documents to answer this question."


PROVIDER_NOTICES = {
    "off": "Gemini is off for this request.",
    "restricted": "Gemini was skipped because the request may contain restricted information.",
    "unreadable": "Gemini was skipped because some extracted characters could not be safely read.",
    "screening_error": "Gemini was skipped because the safety check could not validate this request.",
    "quota": "The shared Gemini allowance is temporarily exhausted.",
    "unavailable": "Gemini is temporarily unavailable.",
    "unverified": "Gemini did not provide enough verifiable evidence for this summary.",
}


class RagEngine:
    def __init__(self, settings: Settings, generator, encoder=None):
        self.settings = settings
        self.generator = generator
        self.encoder = encoder if encoder is not None else SentenceEncoder(settings.embedding_model,
                                                                            settings.embedding_revision)
        self._slots = BoundedSemaphore(2)

    def _embed(self, texts):
        try:
            return self.encoder.encode(texts)
        except (OSError, RuntimeError, ValueError, ImportError) as error:
            raise IndexUnavailable("The embedding model is unavailable. Check the local model cache or connection.") from error

    def answer_for_documents(self, request: AskRequest, documents, *, progress=None, cancelled=None) -> Answer:
        start = perf_counter()
        tool = select_tool(request)
        requires_consent = self.settings.hosted or "gemini_consent" in request.model_fields_set
        routing_ms = round((perf_counter() - start) * 1000, 3)
        if progress:
            progress(f"Selected tool: {tool}")
        if not self._slots.acquire(blocking=False):
            raise IndexUnavailable("The AI workspace is busy. Try again shortly.")
        try:
            if requires_consent and not request.gemini_consent and tool not in {"questions", "keywords"}:
                result = self._private_answer(request, documents, tool, "off")
            else:
                try:
                    result = (self._answer_search(request, documents, progress=progress, cancelled=cancelled)
                              if tool == "search" else action_plan(self, request, documents, tool, progress, cancelled))
                    if (requires_consent and tool in {"summary", "comparison"} and not result.citations
                            and result.model_calls and not (cancelled and cancelled())):
                        fallback = self._private_answer(request, documents, tool, "unverified")
                        fallback.model_calls = result.model_calls
                        fallback.generation_ms = result.generation_ms
                        fallback.verification_ms = result.verification_ms
                        fallback.verification_status = result.verification_status
                        result = fallback
                except ProviderUnavailable as error:
                    if not requires_consent and tool == "search":
                        raise
                    if isinstance(error, GeminiContentBlocked):
                        status = error.reason
                    elif isinstance(error, GeminiBudgetExceeded):
                        status = "quota"
                    else:
                        status = "unavailable"
                    result = self._private_answer(request, documents, tool, status)
                    result.model_calls = getattr(error, "completed_model_calls", 0)
        finally:
            self._slots.release()
        result.total_ms = round((perf_counter() - start) * 1000, 2)
        result.routing_ms = routing_ms
        return result

    def _private_answer(self, request, documents, tool, provider_status):
        if tool in {"summary", "comparison"}:
            return summarize_locally(self, request, documents, tool, provider_status)
        reason = PROVIDER_NOTICES[provider_status]
        start = perf_counter()
        found = retrieve(self.settings, self._embed, request.question, request.previous_questions, documents)
        hits = found.hits
        retrieval_ms = round((perf_counter() - start) * 1000, 2)
        if found.catalog:
            return self._catalog_answer(request, found, retrieval_ms)
        citations = [Citation(document_id=doc.id, document_name=doc.name, page=chunk.page, excerpt=chunk.text)
                     for doc, chunk in hits]
        if explanation := explain_locally(request, hits):
            message, inline_sources, partial = explanation
            if not inline_sources:
                return Answer(answer=f"{reason}\n\n{message}", citations=[], tool="search",
                              retrieval_ms=retrieval_ms, generation_ms=0, provider_status=provider_status,
                              support="insufficient", retrieved_chunks=len(hits))
            unique = {(item.document_id, item.page, item.excerpt): item for item in [*inline_sources, *citations]}
            return Answer(answer=f"{reason}\n\n{message}", citations=list(unique.values()),
                          inline_sources=inline_sources, tool="search", answer_origin="extractive",
                          retrieval_ms=retrieval_ms, generation_ms=0, provider_status=provider_status,
                          support="partial" if partial else "supported", retrieved_chunks=len(hits))
        message = "Open the cited passages below for relevant search results." if citations else INSUFFICIENT
        if len({source.document_id for source in citations}) > 1:
            message += " Each passage is labeled with its source so you can check differing details."
        return Answer(answer=f"{reason} {message}", citations=citations, tool="search",
                      retrieval_ms=retrieval_ms, generation_ms=0, provider_status=provider_status,
                      support="supported" if citations else "insufficient", retrieved_chunks=len(hits))

    def _answer_search(self, request: AskRequest, documents, *, progress=None, cancelled=None) -> Answer:
        start = perf_counter()
        found = retrieve(self.settings, self._embed, request.question, request.previous_questions, documents)
        hits = found.hits
        retrieval_ms = round((perf_counter() - start) * 1000, 2)
        if not hits:
            return Answer(answer=INSUFFICIENT, citations=[], retrieval_ms=retrieval_ms, generation_ms=0,
                          support="insufficient")

        if found.catalog:
            return self._catalog_answer(request, found, retrieval_ms)

        if progress:
            progress("Generating and verifying answer")
        if cancelled and cancelled():
            return Answer(answer=INSUFFICIENT, citations=[], retrieval_ms=retrieval_ms, generation_ms=0)
        result = self.generate_verified({
            "question": request.question,
            "previous_questions": request.previous_questions,
            "response_mode": found.mode,
            "context_truncated": found.truncated,
        }, hits, deadline=start + self.settings.agent_timeout_seconds, cancelled=cancelled)
        if result.citations and found.truncated and found.mode == "complete_list":
            result.answer = "Based on the portion of the document available for this answer:\n\n" + result.answer
            result.support = "partial"
        result.retrieval_ms = retrieval_ms
        return result

    def _catalog_answer(self, request, found, retrieval_ms):
        hits = found.hits
        items = []
        citations = []
        seen = set()
        topics = topic_words(request.question)
        for document, chunk in hits:
            _, cells = table_cells(chunk)
            if len(cells) >= 2:
                code, name = catalog_table_item(topics, cells)
                row = chunk.text.split("Table columns: ", 1)[-1].split("\n", 1)[-1]
            else:
                row = chunk.text.splitlines()[-1]
                item = NUMBERED_LINE.fullmatch(row)
                code, name = item.groups()
            key = (document.id, code.casefold(), name.casefold())
            if key in seen:
                continue
            seen.add(key)
            items.append(f"- **{code}** — {name}" if name else f"- **{code}**")
            citations.append(Citation(document_id=document.id, document_name=document.name,
                                      page=chunk.page, excerpt=" ".join(row.split())))
        expected = re.search(r"\ball\s+(\d+)\b", request.question, re.I)
        partial = found.truncated or bool(expected and int(expected[1]) != len(items))
        lead = "Partial list from the available evidence.\n\n" if partial else ""
        return Answer(answer=lead + "\n".join(items), citations=citations,
                      retrieval_ms=retrieval_ms, generation_ms=0, retrieved_chunks=len(hits),
                      tool="catalog", support="partial" if partial else "supported")

    def generate_verified(self, payload, hits, *, allow_retry=True, deadline, cancelled=None, inline_citations=False):
        generation = verification = 0.0
        calls = 0
        answer, citations, support = INSUFFICIENT, [], "insufficient"
        labels = {}
        inline_sources = []
        verification_status = None
        answer_origin = None
        multiple_documents = len({doc.id for doc, _ in hits}) > 1
        comparison = payload.get("response_mode") == "comparison"
        excerpts = []
        for i, (doc, chunk) in enumerate(hits, 1):
            labels.setdefault(doc.id, chr(65 + len(labels)))
            text = clean_outbound_text(chunk.text) if self.settings.hosted else chunk.text
            excerpt = {"source_id": i, "text": text}
            if multiple_documents or comparison:
                excerpt["document"] = labels[doc.id]
            excerpts.append(excerpt)
        context = {**payload, "excerpts": excerpts}
        if payload.get("response_mode") == "summary":
            page_sources = {}
            for index, (doc, chunk) in enumerate(hits, 1):
                page_sources.setdefault((doc.id, chunk.page), index)
            if len(page_sources) <= 16:
                context["coverage_source_ids"] = list(page_sources.values())
        for _ in range(min(self.settings.agent_max_calls, 2 if allow_retry else 1)):
            remaining = deadline - perf_counter()
            if remaining <= 0 or (cancelled and cancelled()):
                break
            start = perf_counter()
            if self.settings.hosted:
                screen_gemini_context(context)
            if isinstance(self.generator, GeminiGenerator):
                generated = self.generator.generate(context, timeout_ms=max(1, int(remaining * 1000)))
            else:
                generated = self.generator.generate(context)
            calls += 1
            generation += (perf_counter() - start) * 1000
            if generated is None:
                if self.settings.hosted:
                    error = ProviderUnavailable("Gemini did not return a usable response.")
                    error.completed_model_calls = calls
                    raise error
                support = "unavailable"
                break
            if generated.insufficient or not generated.answer.strip():
                verification_status = "empty"
                break
            start = perf_counter()
            claimed_sources = {item.source_id for item in generated.evidence}
            candidate = normalize_source_markers(generated.answer, claimed_sources)
            source_map = {}
            citations = verified_citations(generated.evidence, hits, answer=candidate,
                                           source_map=source_map) if candidate else []
            check_labels = labels if multiple_documents or comparison else None
            support = assess(candidate, citations, payload["question"], check_labels)
            verification_status = ("unknown_source" if not candidate else "unmatched_excerpt" if not citations
                                   else "unsupported_claim" if support == "insufficient" else None)
            if inline_citations and citations and support != "insufficient":
                annotated = annotate_summary(generated.answer, source_map, check_labels)
                if annotated is None:
                    support = "insufficient"
                    verification_status = "misattributed_claim"
                else:
                    candidate, inline_sources = annotated
            if (inline_citations and payload.get("response_mode") == "summary" and citations
                    and verification_status == "unsupported_claim"):
                repaired = summary_from_verified_quotes(citations, hits)
                if repaired:
                    candidate, inline_sources = repaired
                    support = "supported"
                    answer_origin = "gemini_extractive"
            verification += (perf_counter() - start) * 1000
            if citations and support != "insufficient":
                answer = candidate.strip()
                if multiple_documents and not comparison:
                    named = {label.upper() for label in re.findall(
                        r"\b(?:document|report)\s+([A-Z])\b", answer, re.I)}
                    sources = {citation.document_id: citation.document_name for citation in citations}
                    legend = [f"- Document {labels[identity]}: {name}" for identity, name in sources.items()
                              if labels[identity] in named]
                    if legend:
                        answer += "\n\n" + "\n".join(legend)
                if support == "partial" and allow_retry:
                    answer = "Some claims have limited supporting evidence.\n\n" + answer
                break
            citations = []
            context["correction"] = (
                "Use only known evidence markers, without numbering headings. Copy exact quotes from the stated "
                "source. Every cited sentence must have a quote that includes its identifiers and values. "
                "Omit any fact you cannot support exactly."
            )
        return Answer(
            answer=answer, citations=citations, retrieval_ms=0, generation_ms=round(generation, 2),
            verification_ms=round(verification, 2), support=support, model_calls=calls, retrieved_chunks=len(hits),
            inline_sources=inline_sources, verification_status=verification_status, answer_origin=answer_origin,
        )

    def search(self, question, documents):
        return retrieve(self.settings, self._embed, question, [], documents, semantic_only=True).hits


NUMBERED_SOURCE = re.compile(r"(?<!\[)\[(\d+)\](?![\[(])")


def annotate_summary(answer, source_map, labels):
    if INLINE_SOURCE.search(answer):
        return None
    annotated_lines, inline_sources = [], []
    positions = {}
    for line in answer.splitlines():
        refs = list(dict.fromkeys(int(match[1]) for match in NUMBERED_SOURCE.finditer(line)))
        claim = normalize_source_markers(line, set(refs))
        relevant = {ref: source_map[ref] for ref in refs}
        evidence = [citation for candidates in relevant.values() for citation in candidates]
        if evidence and assess(claim, evidence, labels=labels) == "insufficient":
            return None
        replacements = {}
        for ref, candidates in relevant.items():
            claim_words = set(topic_words(claim))
            numbers = numeric_claims(claim)
            citation = max(candidates, key=lambda item: (len(numbers & numeric_claims(item.excerpt)),
                                                          len(claim_words & topic_words(item.excerpt))))
            key = (citation.document_id, citation.page, citation.excerpt)
            if key not in positions:
                positions[key] = len(inline_sources)
                inline_sources.append(citation)
            replacements[ref] = source_marker(positions[key])
        annotated_lines.append(NUMBERED_SOURCE.sub(lambda match: replacements[int(match[1])], line))
    return "\n".join(annotated_lines), inline_sources


def normalize_source_markers(answer: str, sources: set[int]) -> str:
    # Only standalone model-emitted source markers, never markdown links or numbered lists.
    matches = list(NUMBERED_SOURCE.finditer(answer))
    source_labels = {str(source) for source in sources}
    if any(match[1] not in source_labels for match in matches):
        return ""
    return re.sub(r"[ \t]+([.,;:!?])", r"\1", NUMBERED_SOURCE.sub("", answer))


def verified_citations(evidence, hits: list[tuple[DocumentInfo, Chunk]], *, answer="", source_map=None) -> list[Citation]:
    citations = []
    seen = set()
    for item in evidence:
        if not 1 <= item.source_id <= len(hits):
            return []
        document, chunk = hits[item.source_id - 1]
        quote = " ".join(item.quote.split())
        text = " ".join(chunk.text.split())
        if len(quote) < 12:
            return []
        quote = original_pdf_quote(text, quote)
        if quote is None:
            return []
        # A table chunk is one row. Retain its key when the provider quotes only a cell.
        # Prose can extend to an immediately following explicit identifier in the same chunk.
        missing_ids = {value.casefold() for value in IDENTIFIER.findall(answer)} - {
            value.casefold() for value in IDENTIFIER.findall(quote)}
        cells = table_cells(chunk)[1]
        if cells and cells[0][1].casefold() in missing_ids:
            row = " ".join(chunk.text.split("Table columns: ", 1)[-1].splitlines()[1:])
            row = " ".join(row.split())
            if quote in row and len(row) <= 1800:
                quote = row
        elif missing_ids and text.count(quote) == 1:
            tail = text.split(quote, 1)[1]
            continuation = re.match(r"\s*\.?(?:\s+)(?:the\s+)?[\w -]{1,36}\s+(?:is|was|:)\s*([\w.-]+)(?:[.!?]|$)",
                                    tail, re.I)
            if continuation and continuation[1].rstrip(".").casefold() in missing_ids:
                extended = quote + continuation[0]
                if len(extended) <= 1800:
                    quote = extended
        key = (document.id, chunk.page, quote)
        citation = Citation(document_id=document.id, document_name=document.name, page=chunk.page, excerpt=quote)
        if source_map is not None:
            source_map.setdefault(item.source_id, []).append(citation)
        if key not in seen:
            seen.add(key)
            citations.append(citation)
    return citations
