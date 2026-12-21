"""Read canonical test settings with compatibility for saved local runners."""

import os


def verification_env(setting: str, default: str | None = None) -> str | None:
    current = os.environ.get(f"DOCVERTEX_{setting}")
    legacy = os.environ.get(f"ASKMYDOCS_{setting}")
    if current is not None and legacy is not None and current != legacy:
        raise RuntimeError(f"Conflicting test environment settings for {setting}.")
    if current is not None:
        return current
    return legacy if legacy is not None else default
