"""Checks the requests we build for Claude, the tool loop, and error mapping.

The SDK client is replaced by a stub; no network calls are made here.
"""

import asyncio
from types import SimpleNamespace

import anthropic
import httpx2
import pytest

from app.providers.anthropic_provider import FALLBACK_BETA, WEB_SEARCH_TOOL, AnthropicProvider
from app.providers.base import (
    ChatTurn,
    ProviderAuthError,
    ProviderError,
    ProviderNotConfigured,
    ProviderRateLimited,
    ProviderRefusal,
    SystemPart,
    ToolResult,
)
from tests.conftest import make_settings

SYSTEM = [SystemPart("STABLE", stable=True), SystemPart("VOLATILE")]


def _text(t):
    return SimpleNamespace(type="text", text=t)


def _response(content, stop_reason="end_turn", container=None):
    return SimpleNamespace(
        content=content,
        model="claude-opus-5-5",
        stop_reason=stop_reason,
        usage=SimpleNamespace(input_tokens=10, output_tokens=5),
        container=container,
    )


class StubClient:
    """Returns the scripted responses in order and records every request."""

    def __init__(self, results=None, exc=None):
        self.requests: list[dict] = []
        self._results = list(results or [])
        self._exc = exc
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    async def _create(self, **kwargs):
        # Copy messages: the provider keeps appending to the same list.
        self.requests.append({**kwargs, "messages": list(kwargs["messages"])})
        if self._exc:
            raise self._exc
        return self._results.pop(0)


class FakeTools:
    def __init__(self):
        self.calls = []

    @property
    def specs(self):
        return [{"name": "save_memory", "description": "d", "input_schema": {"type": "object"}}]

    def execute(self, name, tool_input):
        self.calls.append((name, tool_input))
        return ToolResult("Saved memory abc.")


def _run(provider, tools=None):
    return asyncio.run(provider.complete(system=SYSTEM, turns=[ChatTurn("user", "hello")], tools=tools))


def _status_error(cls, code):
    req = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    return cls("err", response=httpx2.Response(code, request=req), body=None)


def test_builds_expected_request():
    stub = StubClient([_response([SimpleNamespace(type="thinking", thinking=""), _text("Hi.")])])
    result = _run(AnthropicProvider(make_settings(), client=stub))
    assert result.text == "Hi."
    req = stub.requests[0]
    assert req["model"] == "claude-opus-5-5"
    assert req["system"] == [
        {"type": "text", "text": "STABLE", "cache_control": {"type": "ephemeral"}},
        {"type": "text", "text": "VOLATILE"},
    ]
    assert req["messages"] == [{"role": "user", "content": "hello"}]
    assert req["output_config"] == {"effort": "medium"}
    assert req["betas"] == [FALLBACK_BETA]
    assert req["fallbacks"] == "default"
    assert "tools" not in req  # no tools, web search off
    assert "thinking" not in req  # Opus 5.5 runs adaptive thinking by default


def test_tool_loop_executes_tools_and_passes_content_back_unchanged():
    tool_use = SimpleNamespace(type="tool_use", id="tu_1", name="save_memory", input={"content": "x", "category": "fact"})
    first_content = [SimpleNamespace(type="thinking", thinking=""), tool_use]
    stub = StubClient([_response(first_content, "tool_use"), _response([_text("Notiert.")])])
    tools = FakeTools()

    result = _run(AnthropicProvider(make_settings(), client=stub), tools=tools)

    assert result.text == "Notiert."
    assert result.tool_calls == 1
    assert tools.calls == [("save_memory", {"content": "x", "category": "fact"})]
    assert stub.requests[0]["tools"] == tools.specs
    second = stub.requests[1]["messages"]
    assert second[1] == {"role": "assistant", "content": first_content}  # same objects, unchanged
    assert second[2] == {
        "role": "user",
        "content": [{"type": "tool_result", "tool_use_id": "tu_1", "content": "Saved memory abc.", "is_error": False}],
    }


def test_web_search_tool_and_pause_turn_resume_with_container():
    paused = [SimpleNamespace(type="server_tool_use", id="s1", name="web_search", input={"query": "q"})]
    stub = StubClient(
        [
            _response(paused, "pause_turn", container=SimpleNamespace(id="cont_1")),
            _response([_text("Laut Quelle X: 42.")]),
        ]
    )
    result = _run(AnthropicProvider(make_settings(RUSH_WEB_SEARCH=True), client=stub))
    assert result.text == "Laut Quelle X: 42."
    assert result.web_searches == 1
    assert WEB_SEARCH_TOOL in stub.requests[0]["tools"]
    assert stub.requests[1]["container"] == "cont_1"
    assert stub.requests[1]["messages"][-1] == {"role": "assistant", "content": paused}


def test_not_configured_without_key():
    with pytest.raises(ProviderNotConfigured):
        _run(AnthropicProvider(make_settings()))


def test_refusal_maps_to_provider_refusal():
    with pytest.raises(ProviderRefusal):
        _run(AnthropicProvider(make_settings(), client=StubClient([_response([], "refusal")])))


def test_empty_text_is_an_error():
    with pytest.raises(ProviderError):
        _run(AnthropicProvider(make_settings(), client=StubClient([_response([_text("   ")])])))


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
