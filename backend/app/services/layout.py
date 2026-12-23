import re
from dataclasses import dataclass
from statistics import median

import pymupdf

from app.services.pdf import PDF_LOCK, InvalidPDF
from app.services.ocr import needs_ocr, recognize

EXTRACTION_VERSION = 1
LIST_START = re.compile(r"^\s*(?:[•●▪‣–\uf0b7]|\d{1,4}[.)]|o(?=\s+[A-Z]))\s+")
NUMBERED_HEADING = re.compile(r"^\d+(?:\.\d+)+\s+[A-Z]")
ROW_CODE = re.compile(r"[A-Z]{1,8}[-.]?\d{1,6}(?:\.\d+)*", re.I)


@dataclass(frozen=True)
class Block:
    text: str
    kind: str = "paragraph"


def clean(text):
    joined = re.sub(r"(?<=\w)-[ \t]*\r?\n[ \t]*(?=\w)", "-", text or "")
    return " ".join(joined.split())


def header_columns(page, table, matrix):
    """Reassemble labels from their coordinates when a header row is merged."""
    words = None
    for index, row in enumerate(table.rows[:2]):
        values = [clean(cell) for cell in matrix[index]]
        names = [value for value in values if value]
        if len(names) >= 2 or len(names) != 1:
            continue
        bands = next((candidate.cells for candidate in table.rows[index + 1:]
                      if all(candidate.cells)), None)
        if not bands:
            continue
        if words is None:
            words = page.get_text("words", clip=pymupdf.Rect(table.bbox))
        columns = [[] for _ in bands]
        top, bottom = row.bbox[1], row.bbox[3]
        for x0, y0, x1, y1, word, *_ in words:
            if not top <= (y0 + y1) / 2 < bottom:
                continue
            for column, band in zip(columns, bands, strict=True):
                if band[0] <= (x0 + x1) / 2 < band[2]:
                    column.append((x0, word))
                    break
        labels = [" ".join(word for _, word in sorted(column)) for column in columns]
        populated = [label for label in labels if label]
        if (len(populated) >= max(3, len(bands) - 1)
                and len(set(populated)) == len(populated) and max(map(len, populated)) <= 32
                and all(re.search(r"[A-Za-z]", label) for label in populated)):
            return labels, index
    return None


def table_output(page, previous):
    try:
        tables = page.find_tables(strategy="lines_strict").tables
        if not tables:
            tables = page.find_tables(strategy="lines").tables
    except (ValueError, RuntimeError, TypeError):
        return [], None
    extracted = []
    following = None
    for table in tables:
        matrix = table.extract()
        if not matrix or not 2 <= table.col_count <= 30:
            continue
        header = [clean(cell) for cell in table.header.names]
        rows = matrix if table.header.external else matrix[1:]
        rect = pymupdf.Rect(table.bbox) | pymupdf.Rect(table.header.bbox)
        first_cell = clean(matrix[0][0])
        if previous and table.bbox[1] < page.rect.height * .2 and len(previous) == len(header):
            if ROW_CODE.fullmatch(first_cell) or first_cell.isdigit():
                header, rows = previous, matrix
        if sum(bool(cell) for cell in header) < 2 and (restored := header_columns(page, table, matrix)):
            header, index = restored
            rows = matrix[index + 1:]
            rect.y0 = table.rows[index].bbox[1]
        if not rows or sum(bool(cell) for cell in header) < 2:
            continue
        formatted = []
        for row in rows:
            cells = [clean(cell) for cell in row]
            if cells == header or sum(bool(cell) for cell in cells) < 2:
                continue
            pairs = [f"{label or f'Column {index + 1}'}: {value}"
                     for index, (label, value) in enumerate(zip(header, cells)) if value]
            formatted.append(Block("Table columns: " + " | ".join(header) + "\n" + "\n".join(pairs), "row"))
        if formatted:
            extracted.append((rect, formatted))
            following = header
    return extracted, following


def reading_order(items, width):
    """Read independent columns left to right, separated by spanning blocks."""
    center = width / 2
    left = [item for item in items if item[0].x1 < center]
    right = [item for item in items if item[0].x0 > center]
    if len(left) < 2 or len(right) < 2:
        return sorted(items, key=lambda item: (item[0].y0, item[0].x0))
    side = left + right
    anchors = sorted((item for item in items if item not in side), key=lambda item: item[0].y0)
    result = []
    for anchor in [*anchors, None]:
        cutoff = anchor[0].y0 if anchor else float("inf")
        for column in (left, right):
            preceding = [item for item in column if item[0].y0 < cutoff]
            result.extend(sorted(preceding, key=lambda item: item[0].y0))
            column[:] = [item for item in column if item[0].y0 >= cutoff]
        if anchor:
            result.append(anchor)
    return result


def span_text(spans):
    """Use visible separation when the PDF omitted a space between text runs."""
    pieces = []
    last = None
    for span in spans:
        text = span["text"]
        if not text:
            continue
        if (last is not None and pieces[-1][-1].isalnum() and text[0].isalnum()
                and abs(span["origin"][1] - last["origin"][1]) < 2
                and span["bbox"][0] - last["bbox"][2] > max(1.5, span["size"] * .24)):
            pieces.append(" ")
        pieces.append(text)
        last = span
    return clean("".join(pieces))


def heading_line(text, spans, typical, isolated):
    if not 3 <= len(text) <= 125 or not 1 <= len(text.split()) <= 14:
        return False
    if LIST_START.match(text) or text.endswith((".", "?", "!")):
        return False
    visible = [span for span in spans if span["text"].strip()]
    prominent = visible and all(span["size"] > typical * 1.15 or span["flags"] & 16 for span in visible)
    return bool(prominent and (isolated or NUMBERED_HEADING.match(text)))


def prose_output(page, tables):
    items = []
    raw = [block for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)["blocks"] if block["type"] == 0]
    sizes = [span["size"] for block in raw for line in block["lines"] for span in line["spans"]]
    typical = median(sizes) if sizes else 0
    for block in raw:
        entries = []
        occupied = pymupdf.Rect()
        for line in block["lines"]:
            bounds = pymupdf.Rect(line["bbox"])
            if any(bounds.tl + (bounds.br - bounds.tl) / 2 in rect for rect, _ in tables):
                continue
            value = span_text(line["spans"])
            if not value:
                continue
            occupied |= bounds
            if heading_line(value, line["spans"], typical, len(block["lines"]) == 1):
                kind = "heading"
            elif LIST_START.match(value):
                kind = "list"
            else:
                kind = "paragraph"
            if kind == "paragraph" and entries and entries[-1].kind != "heading":
                previous = entries[-1]
                entries[-1] = Block(previous.text + " " + value, previous.kind)
            else:
                entries.append(Block(value, kind))
        if entries:
            items.append((occupied, entries))
    return items


def join_wrapped_blocks(ordered):
    blocks = []
    previous_bounds = None
    for bounds, entries in ordered:
        for block in entries:
            prior = blocks[-1] if blocks else None
            if (prior and prior.kind in {"paragraph", "list"} and block.kind == "paragraph"
                    and prior.text[-1:] not in ".!?:;"
                    and re.match(r"^[a-z]", block.text)
                    and previous_bounds and -2 <= bounds.y0 - previous_bounds.y1 <= 8
                    and -3 <= bounds.x0 - previous_bounds.x0 <= 34):
                blocks[-1] = Block(prior.text + " " + block.text, prior.kind)
            else:
                blocks.append(block)
            previous_bounds = bounds
    return blocks


def extract_structured_pages(content, max_pages, *, ocr_settings=None, ocr_report=None, on_ocr=None):
    if not content.startswith(b"%PDF-"):
        raise InvalidPDF("The file must be a PDF.")
    try:
        with PDF_LOCK, pymupdf.open(stream=content, filetype="pdf") as pdf:
            if pdf.needs_pass:
                raise InvalidPDF("Password-protected PDFs are not supported.")
            if not 1 <= len(pdf) <= max_pages:
                raise InvalidPDF(f"PDFs must contain between 1 and {max_pages} pages.")
            pages, previous, characters = [], None, 0
            attempts = 0
            for number, page in enumerate(pdf, start=1):
                tables, previous = table_output(page, previous)
                ordered = reading_order(prose_output(page, tables) + tables, page.rect.width)
                blocks = join_wrapped_blocks(ordered)
                if not blocks:
                    blocks = [Block(page.get_text(sort=True).strip())]
                native = " ".join(block.text for block in blocks)
                if ocr_settings and needs_ocr(page, native):
                    status, elapsed = "disabled", 0
                    if ocr_settings.ocr_enabled:
                        status = "page_limit"
                        if attempts < ocr_settings.ocr_max_pages:
                            attempts += 1
                            if on_ocr:
                                on_ocr()
                            recognized = recognize(page, ocr_settings)
                            status, elapsed = recognized.status, recognized.elapsed_ms
                            if recognized.text:
                                blocks = [Block(line, "list" if LIST_START.match(line) else "paragraph")
                                          for line in recognized.text.splitlines() if line.strip()]
                    if ocr_report is not None:
                        ocr_report.append({"page": number, "status": status, "elapsed_ms": elapsed})
                characters += sum(len(block.text) for block in blocks)
                if characters > 1_000_000:
                    raise InvalidPDF("The PDF exceeds the one-million-character text limit.")
                pages.append(blocks)
            return pages
    except (pymupdf.FileDataError, RuntimeError, ValueError) as error:
        if isinstance(error, InvalidPDF):
            raise
        raise InvalidPDF("The PDF could not be read.") from error
