"""Claude via the official Anthropic SDK. The API key never leaves the backend."""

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
)

log = logging.getLogger(__name__)

# Server-side fallback: if a safety classifier declines on the primary model,
# the API re-runs the request on a suitable fallback model in the same call.
FALLBACK_BETA = "server-side-fallback-2026-07-01"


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

    async def complete(self, *, system: str, turns: list[ChatTurn]) -> Completion:
        if self._client is None:
            raise ProviderNotConfigured()

        try:
            response = await self._client.beta.messages.create(
                model=self._settings.model,
                max_tokens=self._settings.max_tokens,
                system=system,
                messages=[{"role": t.role, "content": t.content} for t in turns],
                output_config={"effort": self._settings.effort},
                betas=[FALLBACK_BETA],
                fallbacks="default",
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

        if response.stop_reason == "refusal":
            raise ProviderRefusal()

        text = "".join(b.text for b in response.content if b.type == "text").strip()
        if not text:
            log.warning("Empty completion, stop_reason=%s", response.stop_reason)
            raise ProviderError()

        return Completion(
            text=text,
            model=response.model,
            stop_reason=response.stop_reason,
            input_tokens=response.usage.input_tokens,
            output_tokens=response.usage.output_tokens,
        )
