"""Conservative display normalization for extracted PDF text."""
import re
import unicodedata

# Some PDF Symbol fonts map a visible bullet to this private-use code. Treat it
# as a bullet only in a standalone position. Unknown private-use glyphs survive.
SYMBOL_BULLET = re.compile(r"(?<!\S)\uf0b7(?!\S)")


def normalize_pdf_text(text):
    return SYMBOL_BULLET.sub("•", text).replace("\u00ad", "")


def unreadable_text(text):
    return "\ufffd" in text or any(
        unicodedata.category(char) in {"Cf", "Cs", "Co", "Cn"}
        or (unicodedata.category(char) == "Cc" and char not in "\n\r\t")
        for char in text
    )


def original_pdf_quote(text, quote):
    """Recover the exact original span behind a normalized, consecutive quote."""
    if quote in text:
        return quote
    normalized = normalize_pdf_text(text)
    if normalized == text:
        return None
    start = normalized.find(quote)
    if start < 0:
        return None
    # The known Symbol bullet is a one-character replacement. Only the
    # discretionary hyphen is removed, so the mapping stays unambiguous.
    positions = [index for index, char in enumerate(text) if char != "\u00ad"]
    return text[positions[start]:positions[start + len(quote) - 1] + 1]
