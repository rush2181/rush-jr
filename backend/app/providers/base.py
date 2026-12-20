"""Provider-neutral contract for AI models.

RUSH JR. CORE only talks to `AIProvider`. Adding another model vendor means
adding one class that implements `complete()` (including its own tool-calling
loop) and mapping its errors onto the `ProviderError` hierarchy below.
"""

from dataclasses import dataclass, field
from typing import Literal, Protocol

Role = Literal["user", "assistant"]


@dataclass(frozen=True)
class ChatTurn:
    role: Role
    content: str


@dataclass(frozen=True)
class SystemPart:
    """A piece of the system prompt. `stable` parts come first and are cached."""

    text: str
    stable: bool = False


@dataclass(frozen=True)
class ToolResult:
    content: str
    is_error: bool = False


class ToolHandler(Protocol):
    """Client-side tools offered to the model for one turn."""

    @property
    def specs(self) -> list[dict]: ...  # name, description, input_schema (JSON Schema)

    def execute(self, name: str, tool_input: object) -> ToolResult: ...


@dataclass(frozen=True)
class Completion:
    text: str
    model: str
    stop_reason: str | None
    input_tokens: int = 0
    output_tokens: int = 0
    tool_calls: int = 0
    web_searches: int = 0
    extra: dict = field(default_factory=dict)


class ProviderError(Exception):
    """Base class. `user_message` is safe to show in the app."""

    status_code = 502
    code = "provider_error"
    user_message = "RUSH JR. couldn't reach its AI model. Please try again."


class ProviderNotConfigured(ProviderError):
    status_code = 503
    code = "provider_not_configured"
    user_message = "The AI model isn't configured on the server yet."


class ProviderAuthError(ProviderError):
    status_code = 502
    code = "provider_auth"
    user_message = "The server's AI credentials were rejected."


class ProviderRateLimited(ProviderError):
    status_code = 429
    code = "provider_rate_limited"
    user_message = "Too many requests right now. Give it a moment and try again."


class ProviderTimeout(ProviderError):
    status_code = 504
    code = "provider_timeout"
    user_message = "The AI model took too long to answer. Please try again."


class ProviderRefusal(ProviderError):
    status_code = 422
    code = "provider_refusal"
    user_message = "RUSH JR. can't help with that request."


class AIProvider(Protocol):
    name: str

    async def complete(
        self,
        *,
        system: list[SystemPart],
        turns: list[ChatTurn],
        tools: ToolHandler | None = None,
    ) -> Completion: ...
