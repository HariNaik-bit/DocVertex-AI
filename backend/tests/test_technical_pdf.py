from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pymupdf
import pytest

from app.core.config import Settings
from app.rag.index import Chunk, split_structured_pages
from app.rag.outbound_screen import GeminiContentBlocked, clean_outbound_text, screen_gemini_context
from app.rag.tools import select_tool
from app.schemas.workspace import AskRequest, DocumentInfo
from app.services.layout import extract_structured_pages, header_columns
from app.services.pdf import exact_evidence_rects
from app.services.pdf_text import original_pdf_quote
from app.services.workspace import RagEngine


def test_symbol_bullet_normalizes_with_original_citation_mapping():
    raw = "Protocol processing\n\uf0b7 A regu\u00adlator controls the current."
    cleaned = clean_outbound_text(raw)
    assert cleaned == "Protocol processing\n• A regulator controls the current."
    screen_gemini_context({"text": cleaned})
    assert original_pdf_quote(raw, "• A regulator controls the current.") == "\uf0b7 A regu\u00adlator controls the current."


@pytest.mark.parametrize(("text","reason"), [
    ("A private glyph \uf001 remains in the expression.", "unreadable"),
    ("The string confi\uf0b7dential is unreadable.", "unreadable"),
    ("Technical note: \uf0b7 Contact: synthetic@example.test", "restricted"),
    ("A binary example: 01011010.00100100.01010011.10010010", "restricted"),
    ("The direction control \u202e remains unsafe.", "unreadable"),
])
def test_pdf_normalization_never_relaxes_other_safety_checks(text, reason):
    with pytest.raises(GeminiContentBlocked) as blocked:
        screen_gemini_context({"text": clean_outbound_text(text)})
    assert blocked.value.reason == reason


def test_layout_rejoins_a_wrapped_list_and_highlights_the_original_words():
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        page.insert_text((48, 60), "2.1 Transport Overview", fontname="hebo", fontsize=12)
        page.insert_text((69, 84), "o The controller delivers packets through", fontsize=12)
        page.insert_text((85, 99), "a shared queue when traffic is high.", fontsize=12)
        page.insert_text((48, 122), "The following diagram represents the queue-", fontsize=12)
        content = pdf.tobytes()
        excerpt = "The controller delivers packets through a shared queue when traffic is high."
        assert exact_evidence_rects(page, excerpt)
    blocks = extract_structured_pages(content, 4)[0]
    assert any(block.kind == "heading" and block.text == "2.1 Transport Overview" for block in blocks)
    assert any(block.kind == "list" and excerpt in block.text for block in blocks)
    chunks = split_structured_pages([blocks], 700, 100)
    assert any(excerpt in chunk.text and chunk.page == 1 for chunk in chunks)


def test_merged_table_header_preserves_geometric_columns():
    cells = [(0, 20, 50, 35), (50, 20, 100, 35), (100, 20, 150, 35)]
    table = SimpleNamespace(bbox=(0, 0, 150, 35), rows=[
        SimpleNamespace(bbox=(0, 0, 150, 20), cells=[(0, 0, 150, 20), None, None]),
        SimpleNamespace(bbox=(0, 20, 150, 35), cells=cells),
    ])
    page = Mock()
    page.get_text.return_value = [
        (4, 3, 24, 16, "Hop"), (54, 3, 72, 16, "Cost"), (104, 3, 135, 16, "Next"),
    ]
    assert header_columns(page, table, [["Hop Cost Next", None, None], ["2", "∞", "R2"]]) == (
        ["Hop", "Cost", "Next"], 0)
    page.get_text.return_value = [(4, 3, 135, 16, "A merged paragraph typed as one span")]
    assert header_columns(page, table, [["A merged paragraph typed as one span", None, None], ["2", "∞", "R2"]]) is None


def fixture_document(chunks):
    info = DocumentInfo(id=uuid4(), name="Technical notes.pdf", size=500, page_count=max(item.page for item in chunks),
                        chunk_count=len(chunks))
    return SimpleNamespace(info=info, index=SimpleNamespace(chunks=chunks))


def local_engine(**options):
    settings = SimpleNamespace(**Settings(_env_file=None, **options).model_dump(), hosted=True)
    return RagEngine(settings, Mock(), encoder=Mock())


def test_exam_notes_cover_sections_and_reject_fragments_and_raw_table_rows():
    doc = fixture_document([
        Chunk(1, "Section: 2.1 Network queues\nThese headers:\n\nThe controller schedules packets based on priority. "
                 "The queue holds bursts until bandwidth becomes available."),
        Chunk(2, "Section: 2.2 Forwarding rules\nThe following diagram represents the forwarding table-\n\n"
                 "The router selects the matching destination prefix before forwarding the packet.\n\n"
                 "Table columns: Node | Cost | Next\nNode: R2\nCost: ∞\nNext: R1"),
        Chunk(3, "Section: 2.3 A visual diagram\nThe following figure shows the logical links."),
    ])
    rag = local_engine()
    request = AskRequest(question="Generate important exam notes.")
    assert select_tool(request) == "summary"
    result = rag.answer_for_documents(request, [doc])
    assert {ref.page for ref in result.inline_sources} == {1, 2}
    assert "Network queues" in result.answer and "Forwarding rules" in result.answer
    assert "No complete passage was available for this section." in result.answer
    assert "These headers" not in result.answer and "following diagram" not in result.answer
    assert "Cost: ∞" not in result.answer
    rag.generator.generate.assert_not_called()


def test_hosted_sampling_cannot_hide_restricted_numbers_elsewhere_in_summary_scope():
    doc = fixture_document([
        Chunk(1, "Network queues store packets before forwarding them."),
        Chunk(2, "The routing table records paths and their next hops."),
        Chunk(3, "A binary example is 01011010.00100100.01010011.10010010."),
        *[Chunk(page, f"Router {page} stores an independent table for reachable networks.") for page in range(4, 12)],
    ])
    rag = local_engine(rag_context_chunks=5)
    result = rag.answer_for_documents(AskRequest(question="Summarize PDF", gemini_consent=True), [doc])
    assert result.provider_status == "restricted" and result.answer_origin == "extractive"
    rag.generator.generate.assert_not_called()


def test_opening_topic_prioritizes_the_section_subject_over_an_unrelated_claim():
    doc = fixture_document([
        Chunk(1, "Orbital sensors overview\n\nOcean currents change in different seasons. "
                 "Orbital sensors collect measurements of sunlight reflected from the Earth."),
        Chunk(2, "Section: 2.1 Signal calibration\nThe receiver adjusts the baseline to correct instrument drift."),
    ])
    result = local_engine().answer_for_documents(
        AskRequest(question="Summarize PDF", gemini_consent=False), [doc])
    overview = result.answer.split("### Document overview",1)[1].split("### Important topics",1)[0]
    assert "Orbital sensors collect measurements" in overview
    assert "Ocean currents" not in overview


def test_comparison_within_one_pdf_gives_each_identifier_its_own_page():
    import numpy as np

    from app.rag.index import VectorIndex

    doc = fixture_document([
        Chunk(2, "Section: AX4\nAX4 uses a fixed header for every message."),
        Chunk(4, "Section: AX6\nAX6 uses a variable header to support extensions."),
    ])
    doc.index = VectorIndex(doc.index.chunks, np.ones((2, 2), dtype=np.float32))
    rag = local_engine()
    rag.encoder.encode.side_effect = lambda values: np.ones((len(values), 2), dtype=np.float32)
    result = rag.answer_for_documents(AskRequest(question="Compare AX4 and AX6."), [doc])
    assert "#### AX4" in result.answer and "#### AX6" in result.answer
    assert [item.page for item in result.inline_sources] == [2, 4]
    rag.generator.generate.assert_not_called()


def test_study_questions_include_complete_cited_source_answers():
    doc = fixture_document([
        Chunk(1, "Section: 2.1 Network queues\nThe scheduler stores packets when the network is busy."),
        Chunk(2, "Section: 2.2 Forwarding rules\nThe router picks the next hop from the forwarding table."),
    ])
    result = local_engine().answer_for_documents(
        AskRequest(question="Generate important questions and answers."), [doc])
    assert result.tool == "questions" and result.answer_origin == "extractive"
    assert "network queues?" in result.answer.lower()
    assert "forwarding rules?" in result.answer.lower()
    assert {source.page for source in result.inline_sources} == {1, 2}
    assert any("picks the next hop" in source.excerpt for source in result.citations)


def test_focused_explanation_prefers_the_mechanism_over_a_generic_match():
    from app.rag.extractive_summary import explain_locally

    doc = fixture_document([
        Chunk(1, "Some hosts use static IP addresses for the local network."),
        Chunk(2, "An IP datagram is fragmented when it exceeds the outgoing limit."),
        Chunk(3, "An IP address identifies a device within a network."),
    ])
    result = explain_locally(AskRequest(question="Explain IP fragmentation."), [
        (doc.info, chunk) for chunk in doc.index.chunks
    ])
    assert result is not None
    text, sources, _ = result
    assert "datagram is fragmented" in text
    assert "static IP addresses" not in text
    assert {source.page for source in sources} == {2}


def test_standalone_passages_exclude_promised_details_and_unbound_references():
    from app.rag.extractive_summary import candidate_passages

    doc = fixture_document([
        Chunk(1, "The fixed header contains the following information. "
                 "The router selects a configured next hop.This number is useful during reassembly. "
                 "Only the first revision uses the above header."),
    ])
    candidates = candidate_passages([(doc.info, doc.index.chunks[0])])
    assert [source.excerpt for source, _, _ in candidates] == [
        "The router selects a configured next hop."
    ]
