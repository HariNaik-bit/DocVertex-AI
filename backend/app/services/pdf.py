from threading import Lock

import pymupdf

# PyMuPDF does not support concurrent calls from Python threads.
PDF_LOCK = Lock()


class InvalidPDF(ValueError):
    pass


def extract_pages(content: bytes, max_pages: int) -> list[str]:
    if not content.startswith(b"%PDF-"):
        raise InvalidPDF("The file must be a PDF.")
    try:
        with PDF_LOCK, pymupdf.open(stream=content, filetype="pdf") as pdf:
            if pdf.needs_pass:
                raise InvalidPDF("Password-protected PDFs are not supported.")
            if not 1 <= len(pdf) <= max_pages:
                raise InvalidPDF(f"PDFs must contain between 1 and {max_pages} pages.")
            pages = []
            total_characters = 0
            for page in pdf:
                page_text = page.get_text(sort=True)
                total_characters += len(page_text)
                if total_characters > 1_000_000:
                    raise InvalidPDF("The PDF exceeds the one-million-character text limit.")
                pages.append(page_text)
            return pages
    except (pymupdf.FileDataError, RuntimeError, ValueError) as error:
        if isinstance(error, InvalidPDF):
            raise
        raise InvalidPDF("The PDF could not be read.") from error


def exact_evidence_rects(page, excerpt: str):
    tokens = excerpt.split()
    if len(tokens) < 2:
        return []
    words = page.get_text("words", sort=True)
    matches = []
    for index, word in enumerate(words):
        if word[4] != tokens[0]:
            continue
        span = words[index:index + len(tokens)]
        if [part[4] for part in span] == tokens and all(
            earlier[5] == later[5] or (
                0 < later[1] - earlier[1] <= 2 * max(earlier[3] - earlier[1], later[3] - later[1])
                and later[0] < earlier[2]
            )
            for earlier, later in zip(span, span[1:])
        ):
            matches.append(span)
            if len(matches) > 1:
                return []
    if not matches:
        return []
    lines = {}
    for word in matches[0]:
        rect = pymupdf.Rect(word[:4])
        line = tuple(word[5:7])
        lines[line] = lines[line] | rect if line in lines else rect
    return list(lines.values())


def render_page(content: bytes, page_number: int, *, excerpt: str | None = None) -> bytes:
    return render_page_preview(content, page_number, excerpt=excerpt)[0]


def render_page_preview(content: bytes, page_number: int, *, excerpt: str | None = None):
    with PDF_LOCK, pymupdf.open(stream=content, filetype="pdf") as pdf:
        page = pdf[page_number - 1]
        scale = min(2, 1400 / max(page.rect.width, page.rect.height, 1))
        matrix = pymupdf.Matrix(scale, scale)
        rects = exact_evidence_rects(page, excerpt) if excerpt else []
        if rects:
            page.add_highlight_annot(rects)
        image = page.get_pixmap(matrix=matrix, alpha=False)
        anchor = None
        if rects:
            rect = rects[0] * page.rotation_matrix * matrix
            if image.width and image.height:
                x = (rect.x0 - image.x) / image.width
                y = (rect.y0 - image.y) / image.height
                if 0 <= x <= 1 and 0 <= y <= 1:
                    anchor = (x, y)
        return image.tobytes("png"), anchor
