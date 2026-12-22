"""Citation markers use server-verified excerpts independent of database row order."""
import re

INLINE_SOURCE = re.compile(r"\[source:(\d+)\]")


def source_marker(index):
    return f"[source:{index + 1}]"


def offset_source(match, offset):
    return source_marker(int(match[1]) - 1 + offset)


def describe_sources(text, sources):
    def describe(match):
        index = int(match[1]) - 1
        if not 0 <= index < len(sources):
            return ""
        source = sources[index]
        return f'({source["document_name"]}, p. {source["page"]})'

    return INLINE_SOURCE.sub(describe, text) if sources else text
