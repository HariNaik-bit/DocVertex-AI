from types import SimpleNamespace

import pymupdf

from app.services.exports import export_filename, export_pdf, export_text


def test_conversation_exports_include_brand_and_preserve_citations():
    title = "Watershed <notes>"
    date = "2026-11-20"
    citation = SimpleNamespace(document_name="Park field notes.pdf", page=2, excerpt="Rain gardens slow runoff.")
    messages = [SimpleNamespace(role="assistant", content="Review the <sample>.", citations=[citation])]

    assert export_filename(title, "md") == "docvertex-ai-conversation-Watershed-notes.md"
    assert export_filename("湖", "pdf") == "docvertex-ai-conversation-export.pdf"
    markdown = export_text(title, date, messages, markdown=True)
    plain_text = export_text(title, date, messages)
    assert markdown.startswith("# DocVertex AI — Watershed &lt;notes&gt;\n")
    assert plain_text.startswith("DocVertex AI — Watershed <notes>\n")
    assert "Review the &lt;sample&gt;." in markdown

    with pymupdf.open(stream=export_pdf(title, date, messages), filetype="pdf") as document:
        flags = pymupdf.TEXTFLAGS_TEXT & ~pymupdf.TEXT_PRESERVE_LIGATURES
        pdf_text = "\n".join(page.get_text(flags=flags) for page in document)
    assert "DocVertex AI — Watershed <notes>" in pdf_text
    assert "Review the <sample>." in pdf_text
    for text in (markdown, plain_text, pdf_text):
        assert "Park field notes.pdf, page 2" in text
        assert "Rain gardens slow runoff." in text
