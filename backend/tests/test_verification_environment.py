import pytest

from verification_environment import verification_env


def test_canonical_and_legacy_disposable_settings(monkeypatch):
    for name in ("DOCVERTEX_DISPOSABLE_TEST", "ASKMYDOCS_DISPOSABLE_TEST"):
        monkeypatch.delenv(name, raising=False)
    assert verification_env("DISPOSABLE_TEST", "0") == "0"
    monkeypatch.setenv("ASKMYDOCS_DISPOSABLE_TEST", "1")
    assert verification_env("DISPOSABLE_TEST") == "1"
    monkeypatch.setenv("DOCVERTEX_DISPOSABLE_TEST", "1")
    assert verification_env("DISPOSABLE_TEST") == "1"
    monkeypatch.setenv("DOCVERTEX_DISPOSABLE_TEST", "0")
    with pytest.raises(RuntimeError, match="Conflicting test environment"):
        verification_env("DISPOSABLE_TEST")
    monkeypatch.delenv("ASKMYDOCS_DISPOSABLE_TEST")
    assert verification_env("DISPOSABLE_TEST") == "0"
