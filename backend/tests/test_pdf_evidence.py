import pymupdf

from app.services.pdf import exact_evidence_rects, render_page, render_page_preview


def test_highlight_requires_a_unique_exact_text_span():
    quote = "Mesh nodes forward packets to nearby devices."
    with pymupdf.open() as doc:
        page = doc.new_page()
        page.insert_text((60, 60), quote)
        assert len(exact_evidence_rects(page, quote)) == 1
        assert exact_evidence_rects(page, "mesh nodes forward packets to nearby devices.") == []
        assert exact_evidence_rects(page, "Mesh devices") == []
        original = doc.tobytes()
        assert render_page(original, 1, excerpt=quote) != render_page(original, 1)
        page.insert_text((60, 90), quote)
        assert exact_evidence_rects(page, quote) == []
        page2 = doc.new_page()
        pixmap = doc[0].get_pixmap()
        page2.insert_image(page2.rect, pixmap=pixmap)
        assert exact_evidence_rects(page2, quote) == []

def test_preview_returns_anchor_only_for_rendered_exact_highlight():
    quote = "The gateway is shown near the bottom."
    with pymupdf.open() as doc:
        page = doc.new_page(width=400, height=800)
        page.insert_text((70, 640), quote, fontsize=14)
        original = doc.tobytes()
        png, anchor = render_page_preview(original, 1, excerpt=quote)
        assert png.startswith(b"\x89PNG")
        assert 0.16 < anchor[0] < 0.20
        assert 0.76 < anchor[1] < 0.81
        assert render_page_preview(original, 1, excerpt="Different passage.")[1] is None
        assert render_page_preview(original, 1)[1] is None
        page.set_rotation(90)
        _, rotated = render_page_preview(doc.tobytes(), 1, excerpt=quote)
        assert .19 < rotated[0] < .23 and .16 < rotated[1] < .20
