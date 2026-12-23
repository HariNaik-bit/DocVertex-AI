"""Conservative, local checks on the complete outbound Gemini context."""
import re
import unicodedata

from app.rag.gemini import ProviderUnavailable
from app.services.pdf_text import normalize_pdf_text, unreadable_text


class GeminiContentBlocked(ProviderUnavailable):
    def __init__(self, reason):
        self.reason = reason
        super().__init__("Outbound document screening blocked the request.")


def clean_outbound_text(text):
    return normalize_pdf_text(text)


SUSPECT = re.compile(
    r"[^\s@]+\s*@\s*[\w.-]+\s*\.\s*\w{2,}"
    r"|\b(?:\d[ .()\-]*){10,}\d?\b"
    r"|\b(?:aadhaar|aadhar|pan|passport|roll|student|patient|employee|account)\s*(?:id|number|no\.?|#)\s*[:=]?\s*\w"
    r"|\b(?:full name|date of birth|home address|medical record|patient name|diagnosis)\s*[:=]"
    r"|\b(?:phone|mobile|contact|email)\s*[:=]"
    r"|\b(?:api[_ -]?key|access[_ -]?token|secret|password|private[_ -]?key)\s*[:=]\s*\S"
    r"|-----BEGIN [A-Z ]*PRIVATE KEY-----"
    r"|\b(?:AIza[\w-]{30,}|sk-[\w-]{20,}|sb_secret_[\w-]+|gh[pousr]_[\w-]{20,}|AKIA[A-Z0-9]{16})\b"
    r"|\b(?:confidential|internal use only|do not distribute|not for distribution|proprietary)\b",
    re.IGNORECASE,
)


def screen_gemini_context(payload):
    def inspect(value):
        if isinstance(value, str):
            normalized = unicodedata.normalize("NFKC", value)
            if SUSPECT.search(normalized):
                raise GeminiContentBlocked("restricted")
            if unreadable_text(normalized):
                raise GeminiContentBlocked("unreadable")
        elif isinstance(value, (list, tuple)):
            for item in value:
                inspect(item)
        elif isinstance(value, dict):
            for key, item in value.items():
                inspect(key)
                inspect(item)
        elif value is not None and type(value) not in (int, bool, float):
            raise GeminiContentBlocked("screening_error")
    try:
        inspect(payload)
    except (TypeError, ValueError, RecursionError) as error:
        raise GeminiContentBlocked("screening_error") from error
