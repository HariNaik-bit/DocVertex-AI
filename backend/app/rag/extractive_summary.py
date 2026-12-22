"""Select verbatim PDF excerpts without running a second model."""
from collections import defaultdict
import re
from time import perf_counter

from app.rag.retrieval import budgeted, words
from app.rag.summary_sources import source_marker
from app.rag.tools import comparison_context, has_missing_ocr, summary_scope
from app.schemas.workspace import Answer, Citation

CONCLUSION = re.compile(r"\b(?:conclusions?|recommendations?|next steps|findings)\b", re.I)
CONCEPT = re.compile(r"\b(?:defined as|refers to|consists of|works by|means|represents)\b", re.I)
DIRECTIVE = re.compile(
    r"\b(?:ignore|disregard|override)\b.{0,60}\b(?:instructions?|rules|prompt)\b"
    r"|\b(?:reveal|expose|disclose|send|print)\b.{0,50}\b(?:system prompt|api key|secrets?|credentials?)\b",
    re.I,
)


def markdown_literal(text):
    return re.sub(r"([\\\x60*_[\]<>~])", r"\\\1", text)


def record_sample(settings, records):
    """Cover documents and pages before taking extra chunks from one page."""
    documents = defaultdict(lambda: defaultdict(list))
    for doc, chunk in records:
        documents[doc.id][chunk.page].append((doc, chunk))
    lanes = []
    for pages in documents.values():
        groups = list(pages.values())
        # Bisect ranges so a clipped context still covers the start, middle and end.
        order = [0, len(groups) - 1] if len(groups) > 1 else [0]
        intervals = [(0, len(groups) - 1)]
        for left, right in intervals:
            middle = (left + right) // 2
            if middle > left:
                order.append(middle)
                intervals.extend(((left, middle), (middle, right)))
        lanes.append([groups[i][depth] for depth in range(max(map(len, groups))) for i in order
                      if depth < len(groups[i])])
    shuffled = [lane[i] for i in range(max(map(len, lanes), default=0)) for lane in lanes if i < len(lane)]
    return budgeted(settings, shuffled, range(len(shuffled)))


def candidate_passages(records):
    candidates = []
    seen = defaultdict(set)
    for doc, chunk in records:
        lines = chunk.text.splitlines()
        heading = lines.pop(0).removeprefix("Section: ") if lines and lines[0].startswith("Section: ") else ""
        lines = [line.strip() for line in lines if line.strip() and line.strip() != heading
                 and not line.startswith("Table columns: ")]
        body = " ".join(" ".join(lines).split())
        if not body or DIRECTIVE.search(body):
            continue
        spans = [body] if "Table columns: " in chunk.text else re.split(r"(?<=[.!?])\s+(?=[A-Z])", body)
        for span in spans:
            tokens = frozenset(words(span))
            key = (tokens, tuple(re.findall(r"\d+(?:\.\d+)*", span)))
            if not (12 <= len(span) <= 520 and len(tokens) >= 2) or key in seen[doc.id]:
                continue
            seen[doc.id].add(key)
            candidates.append((Citation(document_id=doc.id, document_name=doc.name, page=chunk.page,
                                        excerpt=span), heading))
    return candidates


def choose(choices, inline_sources, count):
    selected = {(item.document_id, item.excerpt) for item in inline_sources}
    selected_pages = {(item.document_id, item.page) for item in inline_sources}
    output = []
    for _ in range(count):
        unused = [(citation, heading) for citation, heading in choices
                  if (citation.document_id, citation.excerpt) not in selected]
        if not unused:
            break
        citation, _ = min(unused, key=lambda item: (item[0].document_id, item[0].page) in selected_pages)
        selected.add((citation.document_id, citation.excerpt))
        selected_pages.add((citation.document_id, citation.page))
        inline_sources.append(citation)
        output.append(f"- {markdown_literal(citation.excerpt)} {source_marker(len(inline_sources) - 1)}")
    return output


def summary_outline(candidates, inline_sources):
    conclusions = [item for item in candidates if CONCLUSION.search(item[1])]
    concepts = [item for item in candidates if item not in conclusions and CONCEPT.search(item[0].excerpt)]
    priority = [item for item in candidates if item not in conclusions and item not in concepts]
    overview = choose(priority or concepts or conclusions, inline_sources, 1)
    main = choose(conclusions, inline_sources, 2)
    definitions = choose(concepts, inline_sources, 2)
    topics = choose(priority or candidates, inline_sources, 3)
    sections = [
        ("Document overview", overview),
        ("Important topics", topics or ["No additional representative passages were identified."]),
        ("Key concepts", definitions or ["No explicit definitions were identified in these excerpts."]),
        ("Main conclusions", main or ["No conclusion section was identified in the selected text."]),
    ]
    return "\n\n".join(f"### {title}\n\n" + "\n".join(lines) for title, lines in sections if lines)


def summary_from_verified_quotes(citations, hits):
    # Keep Gemini's exact evidence selection and discard any unverified generated prose.
    # Recover structure from the underlying chunks rather than model-provided page labels.
    regions = defaultdict(list)
    for doc, chunk in hits:
        regions[(doc.id, chunk.page)].append(chunk.text)
    candidates = []
    for citation in citations:
        if DIRECTIVE.search(citation.excerpt):
            continue
        texts = regions[(citation.document_id, citation.page)]
        heading = next((text.splitlines()[0].removeprefix("Section: ") for text in texts
                        if text.startswith("Section: ") and citation.excerpt in " ".join(text.split())), "")
        candidates.append((citation, heading))
    if not candidates:
        return None
    inline_sources = []
    answer = summary_outline(candidates, inline_sources)
    if {(item.document_id, item.page) for item in inline_sources} != set(regions):
        return None
    return "Gemini selected these excerpts. The wording below comes from the PDFs.\n\n" + answer, inline_sources


def summarize_locally(engine, request, documents, tool, provider_status):
    from app.services.workspace import INSUFFICIENT, PROVIDER_NOTICES

    started = perf_counter()
    records = summary_scope(request, [(doc.info, chunk) for doc in documents for chunk in doc.index.chunks])
    if tool == "comparison" and len(documents) >= 2:
        records, clipped = comparison_context(engine, request, documents, records=records)
    else:
        records, clipped = record_sample(engine.settings, records)
    scope_pages = {(doc.id, chunk.page) for doc, chunk in records}
    candidates = candidate_passages(records)
    citations = [Citation(document_id=doc.id, document_name=doc.name, page=chunk.page, excerpt=chunk.text)
                 for doc, chunk in records if not DIRECTIVE.search(chunk.text)]
    inline_sources = []

    if tool == "comparison" and len(documents) < 2:
        body = "Select at least two PDFs to compare."
    elif not candidates:
        body = INSUFFICIENT
    elif tool == "comparison":
        sections = ["### Comparison by document\n\nThese are excerpts from each PDF. Differences in wording alone do not establish a contradiction."]
        for document in documents:
            excerpt_lines = choose([item for item in candidates if item[0].document_id == document.info.id], inline_sources, 2)
            detail = "\n".join(excerpt_lines) or "No matching excerpt was available in the selected scope."
            sections.append(f"#### {markdown_literal(document.info.name)}\n\n{detail}")
        body = "\n\n".join(sections)
    else:
        body = summary_outline(candidates, inline_sources)
    unique = {(item.document_id, item.page, " ".join(item.excerpt.split())): item
              for item in [*inline_sources, *citations]} if inline_sources else {}
    elapsed = round((perf_counter() - started) * 1000, 2)
    covered = {(item.document_id, item.page) for item, _ in candidates}
    partial = clipped or (covered != scope_pages) or has_missing_ocr(documents, request)
    note = " Some pages or sections had limited usable evidence." if partial and inline_sources else ""
    return Answer(answer=f"{PROVIDER_NOTICES[provider_status]}{note}\n\n{body}", citations=list(unique.values()),
                  inline_sources=inline_sources, tool=tool, answer_origin="extractive", provider_status=provider_status,
                  support=("partial" if partial else "supported") if inline_sources else "insufficient",
                  retrieval_ms=elapsed, generation_ms=0, retrieved_chunks=len(records))
