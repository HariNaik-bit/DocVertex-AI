"""Select verbatim PDF excerpts without running a second model."""
from collections import Counter, defaultdict
import re
from time import perf_counter

from app.rag.retrieval import IDENTIFIER, budgeted, topic_words, words
from app.rag.summary_sources import source_marker
from app.rag.tools import comparison_context, comparison_subjects, has_missing_ocr, summary_scope
from app.schemas.workspace import Answer, Citation
from app.services.pdf_text import normalize_pdf_text, unreadable_text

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
    sections = section_map(records)
    starts = {}
    page_starts = {}
    for position, (doc, chunk) in enumerate(shuffled):
        title, _ = sections[doc.id, chunk]
        body = split_heading(chunk)[1]
        if "Table columns: " not in body and "." in body and len(words(body)) >= 12:
            page_starts.setdefault((doc.id, chunk.page), position)
            if title:
                starts.setdefault((doc.id, title), position)
    order = list(dict.fromkeys([*starts.values(), *page_starts.values(), *range(len(shuffled))]))
    return budgeted(settings, shuffled, order)


MAJOR_HEADING = re.compile(r"^(\d+)\.(\d+)(?:\.\d+)*\s+[A-Za-z].{1,105}$")
LIST_PREFIX = re.compile(r"^\s*(?:(?:[•●▪‣–\uf0b7]|o(?=\s+[A-Z]))\s+|\d{1,4}[.)](?:\s+|(?=[A-Z])))")
ABBREVIATION = re.compile(r"\b(?:e\.g|i\.e|etc|fig|vs|mr|dr|no)\.$", re.I)
SENTENCE_BREAK = re.compile(
    r"(?<=[.!?])(?:\s+(?=[A-Z0-9])|(?=(?:The|This|These|Those|It|They|A|An|When|If|Host|Network|Only|So)\s))"
)
REFERENCE = re.compile(
    r"^(?:(?:in|from|see|refer to|as shown in)\b.{0,35}\b(?:figure|diagram|table|above|below)\b|"
    r"(?:this is because|this means|these headers|therefore|similarly|for example|because|"
    r"the following (?:figure|diagram|table)|this (?:technique|algorithm|protocol|approach|method)|"
    r"this (?:number|value|field)|it)\b)"
    r"|\b(?:figure|diagram|table)\b.{0,16}\b(?:below|above|represents|depicts)\b"
    r"|\b(?:above|below) (?:header|list|table|diagram)\b"
    r"|\b(?:the following information|the following parameters|as shown below)\s*[.!?]?$",
    re.I,
)
DEFINITION = re.compile(r"\b(?:is|are|uses?|provides?|controls?|calculates?|finds?|selects?|"
                        r"determines?|performs?|establishes?|contains?|implements?|delivers?)\b", re.I)


def split_heading(chunk):
    first, _, rest = chunk.text.partition("\n")
    return (first.removeprefix("Section: "), rest) if first.startswith("Section: ") else ("", chunk.text)


def section_map(records):
    """Track actual outline headings across pages, including older stored chunks."""
    major = {}
    by_chunk = {}
    for doc, chunk in records:
        heading, body = split_heading(chunk)
        for label in [heading, *body.split("\n\n")[:4]]:
            label = label.strip()
            match = MAJOR_HEADING.fullmatch(label)
            if not match or label.endswith((".", "?", "!")):
                continue
            key = tuple(map(int, match.groups()))
            if doc.id not in major or key > major[doc.id][0]:
                major[doc.id] = (key, label)
        title = major.get(doc.id, ((), ""))[1]
        by_chunk[(doc.id, chunk)] = (title, heading)
    return by_chunk


def complete_sentences(body):
    fragments = SENTENCE_BREAK.split(body)
    sentences = []
    for fragment in fragments:
        if sentences and ABBREVIATION.search(sentences[-1]):
            sentences[-1] += " " + fragment
        else:
            sentences.append(fragment)
    for sentence in sentences:
        if (sentence[-1:] in {".", "?", "!"} and re.match(r"[A-Z0-9]", sentence)
                and 15 <= len(sentence) <= 470 and len(words(sentence)) >= 3
                and not REFERENCE.search(sentence) and not ABBREVIATION.search(sentence)
                and not re.fullmatch(r"[\W\d]+", sentence)):
            yield sentence


def candidate_passages(records, sections=None):
    candidates = []
    seen = defaultdict(set)
    for doc, chunk in records:
        heading, body = split_heading(chunk)
        title, subheading = (sections or {}).get((doc.id, chunk), ("", heading))
        if DIRECTIVE.search(body):
            continue
        for paragraph in re.split(r"\n\s*\n|\s+(?=[•\uf0b7]\s)|(?<=[.!?])\s+(?=\d{1,3}\)\s*[A-Z])", body):
            if paragraph.startswith("Table columns: "):
                continue
            text = " ".join(paragraph.split())
            if not text or text == heading:
                continue
            text = LIST_PREFIX.sub("", text)
            if unreadable_text(normalize_pdf_text(text)):
                continue
            sentences = list(complete_sentences(text))
            for index, sentence in enumerate(sentences):
                # Include a neighboring sentence when it is consecutive in the
                # same paragraph and restores context without adding a new source.
                following = " ".join(sentences[index:index + 2])
                span = following if len(following) <= 470 and following in text else sentence
                tokens = frozenset(words(span))
                numbers = tuple(re.findall(r"\d+(?:\.\d+)*", span))
                if (tokens, numbers) in seen[doc.id]:
                    continue
                seen[doc.id].add((tokens, numbers))
                citation = Citation(document_id=doc.id, document_name=doc.name, page=chunk.page, excerpt=span)
                candidates.append((citation, subheading, title))
    return candidates


def near_duplicate(first, second):
    if first.document_id != second.document_id:
        return False
    left = " ".join(first.excerpt.casefold().split())
    right = " ".join(second.excerpt.casefold().split())
    if left in right or right in left:
        return True
    first_words, second_words = set(words(first.excerpt)), set(words(second.excerpt))
    # Keep parallel passages when values or identifiers differ.
    first_numbers = set(re.findall(r"\d+(?:\.\d+)*", first.excerpt))
    second_numbers = set(re.findall(r"\d+(?:\.\d+)*", second.excerpt))
    if first_numbers != second_numbers:
        return False
    return bool(first_words and second_words and
                len(first_words & second_words) >= .82 * min(len(first_words), len(second_words)))


def choose(choices, inline_sources, count, focus=""):
    output = []
    focus_words = topic_words(focus)
    for _ in range(count):
        selected_pages = {(item.document_id, item.page) for item in inline_sources}
        unused = [(citation, heading, title) for citation, heading, title in choices
                  if not any(near_duplicate(citation, original) for original in inline_sources)]
        if not unused:
            break
        used_terms = set().union(*(topic_words(item.excerpt) for item in inline_sources))
        def rank(item):
            citation, heading, _ = item
            terms = topic_words(citation.excerpt)
            lead = SENTENCE_BREAK.split(citation.excerpt, maxsplit=1)[0]
            return (len(terms & (focus_words - used_terms)), len(topic_words(lead) & focus_words), len(terms & focus_words),
                    bool(DEFINITION.search(citation.excerpt)), (citation.document_id, citation.page) not in selected_pages,
                    bool(terms & topic_words(heading)), min(len(terms), 25))
        citation, _, _ = max(unused, key=rank) if focus or any(item[2] for item in unused) else min(
            unused, key=lambda item: (item[0].document_id, item[0].page) in selected_pages)
        inline_sources.append(citation)
        display = normalize_pdf_text(citation.excerpt)
        display = re.sub(r"(?<=[a-z0-9])\.(?=(?:The|This|These|Those|It|They|A|An|When|If|Host|Network)\s)", ". ", display)
        output.append(f"- {markdown_literal(display)} {source_marker(len(inline_sources) - 1)}")
    return output


def summary_outline(candidates, inline_sources, *, detailed=False, available_sections=(), opening_topic=""):
    conclusions = [item for item in candidates if CONCLUSION.search(item[1])]
    concepts = [item for item in candidates if item not in conclusions and CONCEPT.search(item[0].excerpt)]
    priority = [item for item in candidates if item not in conclusions]
    # First choose an overview from the opening section. Pages may arrive in
    # sampled order, so use the earliest relevant evidence.
    ordered = sorted(priority or conclusions, key=lambda item: item[0].page)
    first = ordered[0] if ordered else None
    opening = [item for item in ordered if first and item[0].page == first[0].page]
    overview = choose(opening, inline_sources, 1, opening_topic)
    if available_sections:
        topics = []
        for title in available_sections[:(8 if detailed else 6)]:
            relevant = [item for item in priority if item[2] == title]
            limit = 3 if detailed else 2 if len(available_sections) <= 5 else 1
            identifiers = list(dict.fromkeys(value.casefold() for value in IDENTIFIER.findall(title)))
            selections = []
            if 1 < len(identifiers) <= limit:
                # When an outline explicitly names two versions or models,
                # give each its own passage if the source contains one.
                named = set(identifiers)
                for name in identifiers:
                    exact = [item for item in relevant
                             if {value.casefold() for value in IDENTIFIER.findall(item[0].excerpt)} & named == {name}]
                    definition = re.compile(rf"^\b{re.escape(name)}\b\s*(?:\([^)]*\)\s*)?"
                                            r"(?:short for|stands for|is\b|uses?\b|fixed header\b)", re.I)
                    direct = [item for item in exact if definition.search(item[0].excerpt)]
                    selections.extend(choose(direct or exact, inline_sources, 1, name))
            selections.extend(choose(relevant, inline_sources, limit - len(selections), title))
            note = "No complete passage was available for this section."
            topics.append(f"#### {markdown_literal(normalize_pdf_text(title.rstrip(': -')))}\n\n" +
                          ("\n".join(selections) or note))
        if len(available_sections) > (8 if detailed else 6):
            topics.append("Additional sections remain in the PDF beyond this summary's coverage.")
        topics = ["\n\n".join(topics)]
    else:
        topics = choose(priority or candidates, inline_sources, 3 if not detailed else 6)
    definitions = choose(concepts, inline_sources, 2)
    main = choose(conclusions, inline_sources, 2)
    sections = [
        ("Document overview", overview),
        ("Important topics", topics or ["No additional representative passages were identified."]),
        ("Key concepts", definitions or ["No additional explicit definitions were identified in the selected passages."]),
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
        candidates.append((citation, heading, ""))
    if not candidates:
        return None
    inline_sources = []
    answer = summary_outline(candidates, inline_sources)
    if {(item.document_id, item.page) for item in inline_sources} != set(regions):
        return None
    return "Gemini selected these excerpts. The wording below comes from the PDFs.\n\n" + answer, inline_sources


def terms_for_focus(text):
    terms = set(words(text)) - {"handle", "describe", "explanation", "exam", "note", "detail", "example", "its"}
    return {re.sub(r"(?:ations?|ing|ed|ion)$", "", word) if len(word) >= 8 else word for word in terms}


def explanatory_request(request):
    return bool(re.search(r"^\s*(?:please\s+)?(?:explain|describe|how\s+(?:does|do|is))\b", request.question, re.I))


def explain_locally(request, hits):
    """Select complete supporting passages for explanatory search questions."""
    if not explanatory_request(request):
        return None
    candidates = candidate_passages(hits)
    search = terms_for_focus(request.question)
    ids = {value.casefold() for value in IDENTIFIER.findall(request.question)}
    follow_up = not ids and request.previous_questions and re.search(r"\b(?:it|they|that one)\b", request.question, re.I)
    if follow_up:
        ids = {value.casefold() for value in IDENTIFIER.findall(request.previous_questions[-1])}
    selected = []
    for candidate in candidates:
        citation, heading, _ = candidate
        named = {value.casefold() for value in IDENTIFIER.findall(citation.excerpt)}
        anchored = ids & (named | {value.casefold() for value in IDENTIFIER.findall(heading)})
        relevant = search & terms_for_focus(citation.excerpt)
        if relevant and (not ids or anchored and (not named or ids & named)):
            if follow_up and not (search - ids) & terms_for_focus(citation.excerpt):
                continue
            selected.append(candidate)
    if not selected:
        return ("The selected passages do not describe this follow-up for the named topic.", [], True) if follow_up else None
    if len(search) > 1 and not re.search(r"\band\b", request.question, re.I):
        frequencies = Counter(term for item in selected for term in (search & terms_for_focus(item[0].excerpt)))
        if frequencies:
            rare = {term for term, count in frequencies.items() if count == min(frequencies.values())}
            selected = [item for item in selected if rare & terms_for_focus(item[0].excerpt)]
    inline_sources = []
    passages = choose(selected, inline_sources, 3, " ".join(sorted(search | ids)))
    evidence_terms = set().union(*(terms_for_focus(item.excerpt) for item in inline_sources))
    missing = search - evidence_terms
    # An explanatory question may ask for two mechanisms while the PDF
    # supports only one. Make that coverage gap visible without guessing.
    partial = bool(missing and re.search(r"\band\b", request.question, re.I))
    prefix = "These passages support part of the question.\n\n" if partial else ""
    return prefix + "### Relevant explanations from the PDF\n\n" + "\n".join(passages), inline_sources, partial


def study_questions(records, request):
    from app.services.workspace import INSUFFICIENT

    started = perf_counter()
    grouped = section_map(records)
    # Cover later sections before taking extra chunks from one page.
    count = min(len(records), 400)
    if len(records) > count:
        records = [records[round(i * (len(records) - 1) / (count - 1))] for i in range(count)]
    samples = candidate_passages(records, grouped)
    by_topic = {}
    for item in samples:
        _, section, major = item
        label = major or section
        if label and len(label) <= 125:
            by_topic.setdefault(label, []).append(item)
    inline_sources = []
    pairs = []
    for title, available in by_topic.items():
        if len(pairs) >= request.question_count:
            break
        excerpt = choose(available, inline_sources, 1, title)
        if excerpt:
            cited_topic = next((section for source, section, _ in available
                                if source == inline_sources[-1] and section), title)
            label = re.sub(r"^\d+(?:\.\d+)+\s+", "", cited_topic).strip(" :.-")
            pairs.append(f"#### What does the PDF explain about {markdown_literal(normalize_pdf_text(label))}?\n\n" + excerpt[0])
    if not pairs:
        selections = choose(samples, inline_sources, min(3, request.question_count))
        pairs = [f"#### What can you explain from passage {index}?\n\n{excerpt}"
                 for index, excerpt in enumerate(selections, 1)]
    return Answer(answer="### Study questions and source answers\n\n" + "\n\n".join(pairs) if pairs else INSUFFICIENT,
                  citations=inline_sources, inline_sources=inline_sources, answer_origin="extractive",
                  tool="questions", support="supported" if pairs else "insufficient",
                  retrieval_ms=round((perf_counter() - started) * 1000, 2), generation_ms=0,
                  retrieved_chunks=count)


def summarize_locally(engine, request, documents, tool, provider_status):
    from app.services.workspace import INSUFFICIENT, PROVIDER_NOTICES

    started = perf_counter()
    records = summary_scope(request, [(doc.info, chunk) for doc in documents for chunk in doc.index.chunks])
    sections = section_map(records)
    available_sections = list(dict.fromkeys(title for title, _ in sections.values() if title))
    # Score complete local passages from moderately sized documents before
    # the evidence display budget clips pages. No extra embeddings are needed.
    candidate_records = records if tool == "summary" and sum(
        len(chunk.text) for _, chunk in records) <= engine.settings.rag_context_chars * 6 else None
    subjects = comparison_subjects(request, documents) if tool == "comparison" else []
    if tool == "comparison" and (len(documents) >= 2 or subjects):
        records, clipped = comparison_context(engine, request, documents, records=records)
    else:
        records, clipped = record_sample(engine.settings, records)
    scope_pages = {(doc.id, chunk.page) for doc, chunk in records}
    complete_scope = {(doc.id, chunk): (doc, chunk) for doc, chunk in records}
    if candidate_records is not None:
        for doc, chunk in candidate_records:
            complete_scope.setdefault((doc.id, chunk), (doc, chunk))
    candidates = candidate_passages(complete_scope.values(), sections)
    citations = [Citation(document_id=doc.id, document_name=doc.name, page=chunk.page, excerpt=chunk.text)
                 for doc, chunk in records if not DIRECTIVE.search(chunk.text)]
    inline_sources = []

    missing_topic = False
    if tool == "comparison" and len(documents) < 2 and not subjects:
        body = "Select at least two PDFs to compare, or name two identifiers in the selected PDF."
    elif not candidates:
        body = INSUFFICIENT
    elif subjects:
        sections = ["### Comparison using excerpts from the selected PDF"]
        named = {name.casefold() for name in subjects}
        for name in subjects:
            specific = [item for item in candidates
                        if {value.casefold() for value in IDENTIFIER.findall(item[0].excerpt)} & named == {name.casefold()}]
            excerpts = choose(specific, inline_sources, 2, name)
            missing_topic |= not excerpts
            sections.append(f"#### {markdown_literal(name)}\n\n" + (
                "\n".join(excerpts) or "No complete passage describes this subject separately."))
        body = "\n\n".join(sections)
    elif tool == "comparison":
        sections = ["### Comparison by document\n\nThese are excerpts from each PDF. Differences in wording alone do not establish a contradiction."]
        for document in documents:
            excerpt_lines = choose([item for item in candidates if item[0].document_id == document.info.id], inline_sources, 2)
            detail = "\n".join(excerpt_lines) or "No matching excerpt was available in the selected scope."
            sections.append(f"#### {markdown_literal(document.info.name)}\n\n{detail}")
        body = "\n\n".join(sections)
    else:
        detailed = request.summary_format in {"detailed", "sections"} or bool(
            re.search(r"\b(?:study|exam(?: preparation)?|revision) notes\b", request.question, re.I))
        opening_topic = ""
        original = candidate_records if candidate_records is not None else records
        if original:
            first_page = min(chunk.page for _, chunk in original)
            labels = []
            for _, chunk in (item for item in original if item[1].page == first_page):
                heading, passage = split_heading(chunk)
                labels.extend([heading, *passage.split("\n\n")[:2]])
                if len(labels) >= 15:
                    break
            headings = [label.strip(" :") for label in labels if 2 <= len(words(label)) <= 10
                        and len(label) <= 86 and not label.endswith((".", "!", "?"))
                        and not LIST_PREFIX.match(label) and not REFERENCE.search(label)]
            opening_topic = min(headings, key=lambda label: len(words(label)), default="")
        body = summary_outline(candidates, inline_sources, detailed=detailed,
                               available_sections=available_sections, opening_topic=opening_topic)
    unique = {(item.document_id, item.page, " ".join(item.excerpt.split())): item
              for item in [*inline_sources, *citations]} if inline_sources else {}
    elapsed = round((perf_counter() - started) * 1000, 2)
    covered = {(item.document_id, item.page) for item, _, _ in candidates}
    partial = missing_topic or clipped or (covered != scope_pages) or has_missing_ocr(documents, request)
    note = " Some pages or sections had limited usable evidence." if partial and inline_sources else ""
    return Answer(answer=f"{PROVIDER_NOTICES[provider_status]}{note}\n\n{body}", citations=list(unique.values()),
                  inline_sources=inline_sources, tool=tool, answer_origin="extractive", provider_status=provider_status,
                  support=("partial" if partial else "supported") if inline_sources else "insufficient",
                  retrieval_ms=elapsed, generation_ms=0, retrieved_chunks=len(records))
