import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers.base import ChatTurn, Completion, ProviderError, SystemPart, ToolHandler
from app.storage.repository import SQLiteRepository


class RecordingProvider:
    """Test double: records what CORE sends and returns a canned reply.

    `tool_script` lets a test make the "model" call tools: a list of
    (tool_name, input) executed through the real ToolHandler before replying.
    """

    name = "test"

    def __init__(
        self,
        reply: str = "Hello from RUSH JR.",
        error: ProviderError | None = None,
        tool_script: list[tuple[str, dict]] | None = None,
    ):
        self.reply = reply
        self.error = error
        self.tool_script = tool_script or []
        self.calls: list[dict] = []
        self.tool_results: list = []

    async def complete(
        self, *, system: list[SystemPart], turns: list[ChatTurn], tools: ToolHandler | None = None
    ) -> Completion:
        self.calls.append({"system": system, "turns": list(turns), "tools": tools})
        if self.error:
            raise self.error
        if tools is not None:
            for name, tool_input in self.tool_script:
                self.tool_results.append(tools.execute(name, tool_input))
        return Completion(text=f"{self.reply} #{len(self.calls)}", model="test-model", stop_reason="end_turn")


def make_settings(**overrides) -> Settings:
    base = {
        "ANTHROPIC_API_KEY": None,
        "DATABASE_URL": None,
        "RUSH_DATABASE_PATH": ":memory:",
        "RUSH_APP_TOKEN": None,
        "RUSH_WEB_SEARCH": False,
    }
    base.update(overrides)
    return Settings(_env_file=None, **base)


@pytest.fixture
def provider() -> RecordingProvider:
    return RecordingProvider()


@pytest.fixture
def repo():
    r = SQLiteRepository(":memory:")
    yield r
    r.close()


@pytest.fixture
def client(provider, repo):
    app = create_app(settings=make_settings(), provider=provider, repo=repo)
    with TestClient(app) as c:
        yield c
