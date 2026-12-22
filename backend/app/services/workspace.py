import re
from threading import BoundedSemaphore
from time import perf_counter

from app.core.config import Settings
from app.rag.function_encoder import SentenceEncoder
from app.rag.index import Chunk
from app.rag.retrieval import IDENTIFIER, NUMBERED_LINE, catalog_table_item, retrieve, table_cells, topic_words
from app.rag.tools import action_plan, select_tool
from app.rag.verification import assess
from app.rag.gemini import GeminiBudgetExceeded, GeminiGenerator, ProviderUnavailable
from app.rag.outbound_screen import GeminiContentBlocked, screen_gemini_context
from app.services.workspace_errors import DocumentLimit, DuplicateDocument, IndexUnavailable
from app.schemas.workspace import Answer, AskRequest, Citation, DocumentInfo

INSUFFICIENT = "I couldn't find sufficient information in the uploaded documents to answer this question."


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
                result = self._private_search(request, documents, "Gemini is off for this request.")
            else:
                try:
                    result = (self._answer_search(request, documents, progress=progress, cancelled=cancelled)
                              if tool == "search" else action_plan(self, request, documents, tool, progress, cancelled))
                except ProviderUnavailable as error:
                    if not requires_consent:
                        raise
                    if isinstance(error, GeminiContentBlocked):
                        reason = "Gemini was skipped because the request may contain restricted information or could not be screened."
                    elif isinstance(error, GeminiBudgetExceeded):
                        reason = "The shared Gemini allowance is temporarily exhausted."
                    else:
                        reason = "Gemini is temporarily unavailable."
                    result = self._private_search(request, documents, reason)
        finally:
            self._slots.release()
        result.total_ms = round((perf_counter() - start) * 1000, 2)
        result.routing_ms = routing_ms
        return result

    def _private_search(self, request, documents, reason):
        start = perf_counter()
        found = retrieve(self.settings, self._embed, request.question, request.previous_questions, documents)
        hits = found.hits
        retrieval_ms = round((perf_counter() - start) * 1000, 2)
        if found.catalog:
            return self._catalog_answer(request, found, retrieval_ms)
        citations = [Citation(document_id=doc.id, document_name=doc.name, page=chunk.page, excerpt=chunk.text)
                     for doc, chunk in hits]
        message = "Open the cited passages below for relevant search results." if citations else INSUFFICIENT
        if len({source.document_id for source in citations}) > 1:
            message += " Each passage is labeled with its source so you can check differing details."
        return Answer(answer=f"{reason} {message}", citations=citations, tool="search",
                      retrieval_ms=retrieval_ms, generation_ms=0,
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

    def generate_verified(self, payload, hits, *, allow_retry=True, deadline, cancelled=None):
        generation = verification = 0.0
        calls = 0
        answer, citations, support = INSUFFICIENT, [], "insufficient"
        labels = {}
        multiple_documents = len({doc.id for doc, _ in hits}) > 1
        comparison = payload.get("response_mode") == "comparison"
        excerpts = []
        for i, (doc, chunk) in enumerate(hits, 1):
            labels.setdefault(doc.id, chr(65 + len(labels)))
            excerpt = {"source_id": i, "text": chunk.text}
            if multiple_documents or comparison:
                excerpt["document"] = labels[doc.id]
            excerpts.append(excerpt)
        context = {**payload, "excerpts": excerpts}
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
                    raise ProviderUnavailable("Gemini did not return a usable response.")
                support = "unavailable"
                break
            if generated.insufficient or not generated.answer.strip():
                break
            start = perf_counter()
            candidate = normalize_source_markers(generated.answer, {item.source_id for item in generated.evidence})
            citations = verified_citations(generated.evidence, hits, answer=candidate) if candidate else []
            support = assess(candidate, citations, payload["question"],
                             labels if multiple_documents or comparison else None)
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
            context["correction"] = ("Copy exact supporting spans from the provided source IDs. "
                                     "Include identifiers and values together or omit unsupported details.")
        return Answer(
            answer=answer, citations=citations, retrieval_ms=0, generation_ms=round(generation, 2),
            verification_ms=round(verification, 2), support=support, model_calls=calls, retrieved_chunks=len(hits),
        )

    def search(self, question, documents):
        return retrieve(self.settings, self._embed, question, [], documents, semantic_only=True).hits


def normalize_source_markers(answer: str, sources: set[int]) -> str:
    # Only standalone model-emitted source markers, never markdown links or numbered lists.
    marker = re.compile(r"(?<!\[)\[(\d+)\](?![\[(])")
    matches = list(marker.finditer(answer))
    source_labels = {str(source) for source in sources}
    if any(match[1] not in source_labels for match in matches):
        return ""
    return re.sub(r"[ \t]+([.,;:!?])", r"\1", marker.sub("", answer))


def verified_citations(evidence, hits: list[tuple[DocumentInfo, Chunk]], *, answer="") -> list[Citation]:
    citations = []
    seen = set()
    for item in evidence:
        if not 1 <= item.source_id <= len(hits):
            return []
        document, chunk = hits[item.source_id - 1]
        quote = " ".join(item.quote.split())
        text = " ".join(chunk.text.split())
        if len(quote) < 12 or quote not in text:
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
        if key not in seen:
            seen.add(key)
            citations.append(Citation(document_id=document.id, document_name=document.name, page=chunk.page, excerpt=quote))
    return citations
