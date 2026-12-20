"""Selects the AI provider. Extend `_PROVIDERS` to add vendors."""

from collections.abc import Callable

from app.config import Settings
from app.providers.anthropic_provider import AnthropicProvider
from app.providers.base import AIProvider

_PROVIDERS: dict[str, Callable[[Settings], AIProvider]] = {
    "anthropic": AnthropicProvider,
}


def build_provider(settings: Settings, name: str = "anthropic") -> AIProvider:
    try:
        return _PROVIDERS[name](settings)
    except KeyError as e:
        raise ValueError(f"Unknown AI provider: {name}") from e
