"""Checks the request we build for Claude and how responses/errors are mapped.

The SDK client is replaced by a stub; no network calls are made here.
"""

import asyncio
from types import SimpleNamespace

import anthropic
import httpx2
import pytest

from app.providers.anthropic_provider import FALLBACK_BETA, AnthropicProvider
from app.providers.base import (
    ChatTurn,
    ProviderAuthError,
    ProviderError,
    ProviderNotConfigured,
    ProviderRateLimited,
    ProviderRefusal,
)
from tests.conftest import make_settings


def _response(text="Hi.", stop_reason="end_turn"):
    content = [SimpleNamespace(type="thinking", thinking=""), SimpleNamespace(type="text", text=text)]
    return SimpleNamespace(
        content=content,
        model="claude-opus-5-5",
        stop_reason=stop_reason,
        usage=SimpleNamespace(input_tokens=10, output_tokens=5),
    )


class StubClient:
    def __init__(self, result=None, exc=None):
        self.kwargs = None
        self._result, self._exc = result, exc
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    async def _create(self, **kwargs):
        self.kwargs = kwargs
        if self._exc:
            raise self._exc
        return self._result


def _run(provider):
    return asyncio.run(provider.complete(system="SYS", turns=[ChatTurn("user", "hello")]))


def _status_error(cls, code):
    req = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    return cls("err", response=httpx2.Response(code, request=req), body=None)


def test_builds_expected_request():
    stub = StubClient(result=_response())
    result = _run(AnthropicProvider(make_settings(), client=stub))
    assert result.text == "Hi."
    assert stub.kwargs["model"] == "claude-opus-5-5"
    assert stub.kwargs["system"] == "SYS"
    assert stub.kwargs["messages"] == [{"role": "user", "content": "hello"}]
    assert stub.kwargs["output_config"] == {"effort": "medium"}
    assert stub.kwargs["betas"] == [FALLBACK_BETA]
    assert stub.kwargs["fallbacks"] == "default"
    assert "thinking" not in stub.kwargs  # Opus 5.5 runs adaptive thinking by default


def test_not_configured_without_key():
    with pytest.raises(ProviderNotConfigured):
        _run(AnthropicProvider(make_settings()))


def test_refusal_maps_to_provider_refusal():
    with pytest.raises(ProviderRefusal):
        _run(AnthropicProvider(make_settings(), client=StubClient(result=_response("", "refusal"))))


def test_empty_text_is_an_error():
    with pytest.raises(ProviderError):
        _run(AnthropicProvider(make_settings(), client=StubClient(result=_response("   "))))


@pytest.mark.parametrize(
    ("exc", "expected"),
    [
        (_status_error(anthropic.RateLimitError, 429), ProviderRateLimited),
        (_status_error(anthropic.AuthenticationError, 401), ProviderAuthError),
        (_status_error(anthropic.InternalServerError, 500), ProviderError),
    ],
)
def test_sdk_errors_are_mapped(exc, expected):
    with pytest.raises(expected):
        _run(AnthropicProvider(make_settings(), client=StubClient(exc=exc)))
