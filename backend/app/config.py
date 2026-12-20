"""Runtime configuration. All secrets come from environment variables / .env."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

Effort = Literal["low", "medium", "high", "xhigh", "max"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Read from the standard variable name so the Anthropic tooling works as usual.
    anthropic_api_key: SecretStr | None = Field(default=None, alias="ANTHROPIC_API_KEY")

    model: str = Field(default="claude-opus-5-5", alias="RUSH_MODEL")
    effort: Effort = Field(default="medium", alias="RUSH_EFFORT")
    max_tokens: int = Field(default=16000, ge=256, le=64000, alias="RUSH_MAX_TOKENS")
    request_timeout_s: float = Field(default=120.0, gt=0, alias="RUSH_REQUEST_TIMEOUT_S")

    # Production: a Postgres URL (e.g. a free Neon database). Empty: local SQLite file.
    database_url: SecretStr | None = Field(default=None, alias="DATABASE_URL")
    database_path: str = Field(default="./data/rush_jr.db", alias="RUSH_DATABASE_PATH")
    # Let RUSH JR. search the web (Anthropic server-side tool, billed per search).
    web_search: bool = Field(default=True, alias="RUSH_WEB_SEARCH")
    # How many past messages are sent to the model as short-term context.
    history_window: int = Field(default=40, ge=2, le=400, alias="RUSH_HISTORY_WINDOW")
    max_message_chars: int = Field(default=8000, ge=1, alias="RUSH_MAX_MESSAGE_CHARS")

    app_token: SecretStr | None = Field(default=None, alias="RUSH_APP_TOKEN")
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:8081"], alias="RUSH_CORS_ORIGINS")

    @property
    def ai_configured(self) -> bool:
        return bool(self.anthropic_api_key and self.anthropic_api_key.get_secret_value())


@lru_cache
def get_settings() -> Settings:
    return Settings()
