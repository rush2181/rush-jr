"""Claude via the official Anthropic SDK. The API key never leaves the backend.

Runs the tool-calling loop for one user turn:
- client tools (e.g. memory) are executed through the `ToolHandler`,
- the server-side web search tool runs at Anthropic (optional),
- `pause_turn` is resumed, capped.
Within a turn the assistant content (incl. thinking blocks) is passed back
unchanged. Between turns only the text is stored and replayed; earlier turns
carry no thinking blocks, so nothing in the history is ever edited.
"""

import asyncio
import logging

import anthropic

from app.config import Settings
from app.providers.base import (
    ChatTurn,
    Completion,
    ProviderAuthError,
    ProviderError,
    ProviderNotConfigured,
    ProviderRateLimited,
    ProviderRefusal,
    ProviderTimeout,
    SystemPart,
    ToolHandler,
)

log = logging.getLogger(__name__)

# Server-side fallback: if a safety classifier declines on the primary model,
# the API re-runs the request on a suitable fallback model in the same call.
FALLBACK_BETA = "server-side-fallback-2026-07-01"
WEB_SEARCH_TOOL = {"type": "web_search_20260318", "name": "web_search", "max_uses": 3}
MAX_STEPS = 8  # model calls per user turn (tool rounds + pause resumes)


class AnthropicProvider:
    name = "anthropic"

    def __init__(self, settings: Settings, client: anthropic.AsyncAnthropic | None = None):
        self._settings = settings
        if client is not None:
            self._client = client
        elif settings.ai_configured:
            self._client = anthropic.AsyncAnthropic(
                api_key=settings.anthropic_api_key.get_secret_value(),  # type: ignore[union-attr]
                timeout=settings.request_timeout_s,
            )
        else:
            self._client = None

    def _system_blocks(self, system: list[SystemPart]) -> list[dict]:
        blocks: list[dict] = []
        stable = [p for p in system if p.stable]
        volatile = [p for p in system if not p.stable]
        for i, part in enumerate(stable):
            block: dict = {"type": "text", "text": part.text}
            if i == len(stable) - 1:
                block["cache_control"] = {"type": "ephemeral"}  # cache tools + stable prompt
            blocks.append(block)
        blocks.extend({"type": "text", "text": p.text} for p in volatile)
        return blocks

    async def _create(self, **kwargs):
        try:
            return await self._client.beta.messages.create(  # type: ignore[union-attr]
                model=self._settings.model,
                max_tokens=self._settings.max_tokens,
                output_config={"effort": self._settings.effort},
                betas=[FALLBACK_BETA],
                fallbacks="default",
                **kwargs,
            )
        except anthropic.AuthenticationError as e:
            log.error("Anthropic auth failed: %s", e.message)
            raise ProviderAuthError() from e
        except anthropic.PermissionDeniedError as e:
            log.error("Anthropic permission denied: %s", e.message)
            raise ProviderAuthError() from e
        except anthropic.RateLimitError as e:
            raise ProviderRateLimited() from e
        except anthropic.APITimeoutError as e:
            raise ProviderTimeout() from e
        except anthropic.APIStatusError as e:
            log.error("Anthropic API error %s: %s", e.status_code, e.message)
            raise ProviderError() from e
        except anthropic.APIConnectionError as e:
            log.error("Anthropic connection error: %s", e)
            raise ProviderError() from e

    async def complete(
        self,
        *,
        system: list[SystemPart],
        turns: list[ChatTurn],
        tools: ToolHandler | None = None,
    ) -> Completion:
        if self._client is None:
            raise ProviderNotConfigured()

        tool_defs: list[dict] = list(tools.specs) if tools else []
        if self._settings.web_search:
            tool_defs.append(WEB_SEARCH_TOOL)

        messages: list[dict] = [{"role": t.role, "content": t.content} for t in turns]
        base: dict = {"system": self._system_blocks(system)}
        if tool_defs:
            base["tools"] = tool_defs

        container_id: str | None = None
        input_tokens = output_tokens = tool_calls = web_searches = 0
        response = None

        for _ in range(MAX_STEPS):
            kwargs = dict(base, messages=messages)
            if container_id:
                kwargs["container"] = container_id
            response = await self._create(**kwargs)

            input_tokens += response.usage.input_tokens
            output_tokens += response.usage.output_tokens
            container = getattr(response, "container", None)
            if container is not None and getattr(container, "id", None):
                container_id = container.id
            web_searches += sum(1 for b in response.content if b.type == "server_tool_use")

            if response.stop_reason == "refusal":
                raise ProviderRefusal()

            if response.stop_reason == "pause_turn":
                messages.append({"role": "assistant", "content": response.content})
                continue

            if response.stop_reason == "tool_use" and tools is not None:
                calls = [b for b in response.content if b.type == "tool_use"]
                messages.append({"role": "assistant", "content": response.content})
                results = []
                for call in calls:
                    tool_calls += 1
                    outcome = await asyncio.to_thread(tools.execute, call.name, call.input)
                    results.append(
                        {
                            "type": "tool_result",
                            "tool_use_id": call.id,
                            "content": outcome.content,
                            "is_error": outcome.is_error,
                        }
                    )
                # All results of one assistant turn go back in a single user message.
                messages.append({"role": "user", "content": results})
                continue

            break
        else:
            log.warning("Tool loop hit MAX_STEPS=%s", MAX_STEPS)

        assert response is not None
        text = "".join(b.text for b in response.content if b.type == "text").strip()
        if not text:
            log.warning("Empty completion, stop_reason=%s", response.stop_reason)
            raise ProviderError()

        return Completion(
            text=text,
            model=response.model,
            stop_reason=response.stop_reason,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            tool_calls=tool_calls,
            web_searches=web_searches,
        )
