import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers.base import ChatTurn, Completion, ProviderError
from app.storage.repository import SQLiteConversationRepository


class RecordingProvider:
    """Test double: records what CORE sends and returns a canned reply."""

    name = "test"

    def __init__(self, reply: str = "Hello from RUSH JR.", error: ProviderError | None = None):
        self.reply = reply
        self.error = error
        self.calls: list[dict] = []

    async def complete(self, *, system: str, turns: list[ChatTurn]) -> Completion:
        self.calls.append({"system": system, "turns": list(turns)})
        if self.error:
            raise self.error
        return Completion(text=f"{self.reply} #{len(self.calls)}", model="test-model", stop_reason="end_turn")


def make_settings(**overrides) -> Settings:
    base = {"ANTHROPIC_API_KEY": None, "RUSH_DATABASE_PATH": ":memory:", "RUSH_APP_TOKEN": None}
    base.update(overrides)
    return Settings(_env_file=None, **base)


@pytest.fixture
def provider() -> RecordingProvider:
    return RecordingProvider()


@pytest.fixture
def repo():
    r = SQLiteConversationRepository(":memory:")
    yield r
    r.close()


@pytest.fixture
def client(provider, repo):
    app = create_app(settings=make_settings(), provider=provider, repo=repo)
    with TestClient(app) as c:
        yield c
