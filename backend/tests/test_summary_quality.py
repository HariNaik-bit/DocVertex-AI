from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pymupdf
import pytest

from app.core.config import Settings
from app.rag.gemini import GeminiBudgetExceeded, ProviderUnavailable
from app.rag.index import Chunk, split_structured_pages
from app.rag.outbound_screen import GeminiContentBlocked, screen_gemini_context
from app.rag.tools import select_tool
from app.schemas.workspace import AskRequest, DocumentInfo, GeneratedAnswer
from app.services.exports import export_text
from app.services.layout import extract_structured_pages
from app.services.workspace import INSUFFICIENT, RagEngine


def document(name, *chunks, ocr=None):
    info = DocumentInfo(id=uuid4(), name=name, size=500, page_count=max(chunk.page for chunk in chunks),
                        chunk_count=len(chunks), ocr_pages=ocr or [])
    return SimpleNamespace(info=info, index=SimpleNamespace(chunks=list(chunks)))


def engine(generator=None, **settings):
    config = Settings(_env_file=None, **settings)
    return RagEngine(SimpleNamespace(**config.model_dump(), hosted=True), generator or Mock(), encoder=Mock())


def answer(rag, question, documents, **options):
    return rag.answer_for_documents(AskRequest(question=question, **options), documents)


@pytest.mark.parametrize("question", [
    "Summarize PDF", "Explain this document", "Give important points", "Explain chapter 3",
    "Generate study notes", "Summarize pages 1–2",
])
def test_natural_summary_routes(question):
    assert select_tool(AskRequest(question=question)) == "summary"


def test_pdf_discretionary_hyphen_is_normalized_before_screening_and_recoverable_for_highlight():
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        page.insert_font(fontname="FixtureFont", fontbuffer=pymupdf.Font("cjk").buffer)
        page.insert_text((50, 60), "The observatory uses a temperature regu\u00adlator.", fontname="FixtureFont")
        chunks = split_structured_pages(extract_structured_pages(pdf.tobytes(), 5), 700, 100)
    assert "\u00ad" in chunks[0].text
    with pytest.raises(GeminiContentBlocked) as blocked:
        screen_gemini_context({"excerpts": [{"text": chunks[0].text}]})
    assert blocked.value.reason == "unreadable"

    provider = Mock()
    quote = "The observatory uses a temperature regulator."
    provider.generate.return_value = GeneratedAnswer(
        insufficient=False,
        answer="### 1. Document overview\n\n" + quote + " [1]",
        evidence=[{"source_id": 1, "quote": quote}],
    )
    output = answer(engine(provider), "Summarize PDF", [document("ordinary.pdf", *chunks)], gemini_consent=True)
    provider.generate.assert_called_once()
    assert provider.generate.call_args.args[0]["excerpts"] == [{"source_id": 1, "text": quote}]
    assert output.answer_origin == "gemini" and "[source:1]" in output.answer
    assert output.inline_sources[0].excerpt == chunks[0].text
    assert output.inline_sources[0].page == 1


@pytest.mark.parametrize(("tainted", "expected"), [
    ("Contact: synthetic\u00ad@example.org", "restricted"),
    ("This is confi\u00addential material.", "restricted"),
    ("Water\u202e temperatures are measured.", "unreadable"),
    ("Extraction failed\ufffd", "unreadable"),
])
def test_consent_does_not_override_blocked_document_text(tainted, expected):
    rag = engine()
    doc = document("restricted.pdf", Chunk(1, tainted), Chunk(2, "The telescope measures light intensity."))
    output = answer(rag, "Summarize PDF", [doc], gemini_consent=True)
    rag.generator.generate.assert_not_called()
    assert output.provider_status == expected
    assert output.answer_origin == "extractive" and output.model_calls == 0


@pytest.mark.parametrize(("failure", "status"), [(GeminiBudgetExceeded(60), "quota"),
                                                  (ProviderUnavailable("server rejected request"), "unavailable")])
def test_summary_remains_readable_when_provider_fails(failure, status):
    rag = engine()
    rag.generator.generate.side_effect = failure
    doc = document("technical.pdf", Chunk(1, "Sensors measure air temperature inside the observatory."),
                   Chunk(2, "Section: Key concepts\nThermal drift refers to measurements changing with temperature."),
                   Chunk(3, "Section: Conclusions\nThe calibration procedure reduced drift."))
    output = answer(rag, "Generate study notes", [doc], gemini_consent=True)
    assert output.answer_origin == "extractive" and output.provider_status == status
    assert all(heading in output.answer for heading in (
        "Document overview", "Important topics", "Key concepts", "Main conclusions"))
    assert {item.page for item in output.inline_sources} == {1, 2, 3}
    assert all(item.excerpt in doc.index.chunks[item.page - 1].text for item in output.inline_sources)
    rag.encoder.encode.assert_not_called()


def test_extract_48_chunks_without_dumping_48_chat_points():
    doc = document("many-pages.pdf", *(Chunk(page, f"Section: Chapter {page}\n"
                   f"Chapter evidence describes array number {page} with a distinct reservoir configuration.")
                   for page in range(1, 49)))
    rag = engine()
    output = answer(rag, "Summarize PDF", [doc])
    assert 2 <= len(output.inline_sources) <= 8
    assert {item.page for item in output.citations} == set(range(1, 49))
    assert output.answer_origin == "extractive" and output.provider_status == "off"
    rag.generator.generate.assert_not_called()
    rag.encoder.encode.assert_not_called()
    assert output.inline_sources[0].page == 1
    assert any(item.page >= 24 for item in output.inline_sources)


def test_scope_followup_does_not_confuse_chapter_three_and_thirty():
    rag = engine()
    doc = document("chapters.pdf", Chunk(1, "Section: Chapter 30\nUnrelated inventory totals are recorded."),
                   Chunk(2, "Section: Chapter 3 — Sensors\nThe optical sensor detects nearby objects."))
    result = answer(rag, "And chapter 3?", [doc], previous_questions=["Explain this document"])
    assert result.tool == "summary"
    assert {item.page for item in result.citations} == {2}
    assert "Unrelated inventory" not in result.answer
    unsupported = answer(rag, "Explain chapter 9", [doc])
    assert INSUFFICIENT in unsupported.answer and not unsupported.citations


def test_private_comparison_keeps_identical_excerpts_attributed_to_each_document():
    common = "The irrigation controller checks soil moisture each hour."
    reports = [document("alpha.pdf", Chunk(1, common)), document("beta.pdf", Chunk(1, common))]
    result = answer(engine(), "Compare these documents", reports)
    assert result.tool == "comparison"
    assert {item.document_id for item in result.inline_sources} == {doc.info.id for doc in reports}
    assert "#### alpha.pdf" in result.answer and "#### beta.pdf" in result.answer


def test_otherwise_plausible_generated_number_with_wrong_summary_marker_is_rejected():
    one, two = "The irrigation test used 15 liters.", "The aeration test used 25 liters."
    doc = document("technical.pdf", Chunk(1, one), Chunk(2, two))
    rag = engine()
    rag.generator.generate.return_value = GeneratedAnswer(insufficient=False,
        answer="The irrigation test used 15 liters. [2]",
        evidence=[{"source_id": 1, "quote": one}, {"source_id": 2, "quote": two}])
    result = answer(rag, "Summarize this PDF", [doc], gemini_consent=True)
    assert result.answer_origin == "extractive" and result.provider_status == "unverified"
    assert result.model_calls == 2 and all(item.excerpt in (one, two) for item in result.citations)
    assert result.verification_status == "misattributed_claim"


def test_extract_marks_ocr_coverage_gap_and_exports_inline_pages():
    seen = "Optical scans confirmed the pressure valve position."
    source = document("scanned.pdf", Chunk(1, seen), Chunk(2, ""),
                      ocr=[{"page": 1, "status": "recognized"}, {"page": 2, "status": "low_quality"}])
    result = answer(engine(), "Summarize PDF", [source])
    assert result.support == "partial" and result.inline_sources[0].page == 1
    message = SimpleNamespace(role="assistant", content=result.answer, citations=result.citations,
                              assessment=result.model_dump(mode="json"))
    exported = export_text("Scan", "2026-01-01", [message])
    assert "(scanned.pdf, p. 1)" in exported and "[source:" not in exported


def test_distinct_quotes_from_one_chunk_each_get_their_own_inline_reference():
    one, two = "The irrigation test used 15 liters.", "The aeration test used 25 liters."
    doc = document("operations.pdf", Chunk(1, one + " " + two))
    rag = engine()
    rag.generator.generate.return_value = GeneratedAnswer(insufficient=False,
        answer=f"### Important topics\n\n- {one} [1]\n- {two} [1]",
        evidence=[{"source_id": 1, "quote": one}, {"source_id": 1, "quote": two}])
    result = answer(rag, "Summarize this PDF", [doc], gemini_consent=True)
    assert result.answer_origin == "gemini"
    assert [item.excerpt for item in result.inline_sources] == [one, two]
    assert "[source:1]" in result.answer and "[source:2]" in result.answer


def test_gemini_can_select_a_structured_summary_without_reusing_unsupported_claims():
    one = "Solar batteries power the weather station."
    two = "The Polaris weather station calibration code is 7319."
    doc = document("technical.pdf", Chunk(1, one), Chunk(2, two))
    rag = engine()
    rag.generator.generate.return_value = GeneratedAnswer(insufficient=False,
        answer="The calibration code is 8129. [2]",
        evidence=[{"source_id": 1, "quote": one}, {"source_id": 2, "quote": two}])
    result = answer(rag, "Summarize this PDF", [doc], gemini_consent=True)
    assert result.answer_origin == "gemini_extractive" and result.model_calls == 1
    assert "8129" not in result.answer and "7319" in result.answer
    assert {item.page for item in result.inline_sources} == {1, 2}
    assert result.verification_status == "unsupported_claim"
