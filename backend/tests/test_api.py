from fastapi.testclient import TestClient

from app.core.personality import SYSTEM_PROMPT
from app.main import create_app
from app.providers.base import ProviderNotConfigured, ProviderRateLimited
from tests.conftest import RecordingProvider, make_settings


def test_health_reports_status_without_secrets(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["name"] == "RUSH JR."
    assert body["ai_configured"] is False
    assert "key" not in str(body).lower()


def test_chat_creates_conversation_and_persists(client, provider):
    r = client.post("/api/v1/chat", json={"message": "  Plan my week  "})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["user_message"]["content"] == "Plan my week"
    assert data["reply"]["role"] == "assistant"
    assert data["reply"]["model"] == "test-model"
    assert data["conversation"]["title"] == "Plan my week"

    call = provider.calls[0]
    assert call["system"][0].text == SYSTEM_PROMPT and call["system"][0].stable
    assert "memory is ON" in call["system"][1].text
    assert [(t.role, t.content) for t in call["turns"]] == [("user", "Plan my week")]

    conv_id = data["conversation"]["id"]
    msgs = client.get(f"/api/v1/conversations/{conv_id}/messages").json()
    assert [m["role"] for m in msgs] == ["user", "assistant"]


def test_follow_up_sends_history(client, provider):
    first = client.post("/api/v1/chat", json={"message": "Hi"}).json()
    conv_id = first["conversation"]["id"]
    r = client.post("/api/v1/chat", json={"message": "And now?", "conversation_id": conv_id})
    assert r.status_code == 200
    turns = provider.calls[1]["turns"]
    assert [t.role for t in turns] == ["user", "assistant", "user"]
    assert turns[1].content == first["reply"]["content"]
    assert len(client.get("/api/v1/conversations").json()) == 1


def test_history_window_starts_with_user(repo):
    provider = RecordingProvider()
    app = create_app(settings=make_settings(RUSH_HISTORY_WINDOW=3), provider=provider, repo=repo)
    with TestClient(app) as c:
        conv = c.post("/api/v1/chat", json={"message": "one"}).json()["conversation"]["id"]
        c.post("/api/v1/chat", json={"message": "two", "conversation_id": conv})
        c.post("/api/v1/chat", json={"message": "three", "conversation_id": conv})
    turns = provider.calls[2]["turns"]
    assert turns[0].role == "user"
    assert turns[-1].content == "three"


def test_rejects_blank_and_unknown_fields(client):
    assert client.post("/api/v1/chat", json={"message": "   "}).status_code == 422
    r = client.post("/api/v1/chat", json={"message": "hi", "admin": True})
    assert r.status_code == 422
    assert r.json()["error"] == "invalid_request"


def test_rejects_too_long_message(repo):
    app = create_app(settings=make_settings(RUSH_MAX_MESSAGE_CHARS=10), provider=RecordingProvider(), repo=repo)
    with TestClient(app) as c:
        r = c.post("/api/v1/chat", json={"message": "x" * 11})
    assert r.status_code == 422


def test_unknown_conversation_is_404(client):
    r = client.post(
        "/api/v1/chat",
        json={"message": "hi", "conversation_id": "00000000-0000-0000-0000-000000000000"},
    )
    assert r.status_code == 404
    assert r.json()["error"] == "http_error"


def test_provider_errors_are_safe_and_nothing_is_stored(repo):
    app = create_app(
        settings=make_settings(), provider=RecordingProvider(error=ProviderRateLimited()), repo=repo
    )
    with TestClient(app) as c:
        r = c.post("/api/v1/chat", json={"message": "hi"})
        assert r.status_code == 429
        assert r.json() == {"error": "provider_rate_limited", "message": ProviderRateLimited.user_message}
        assert c.get("/api/v1/conversations").json() == []


def test_not_configured_returns_503(repo):
    app = create_app(
        settings=make_settings(), provider=RecordingProvider(error=ProviderNotConfigured()), repo=repo
    )
    with TestClient(app) as c:
        assert c.post("/api/v1/chat", json={"message": "hi"}).status_code == 503


def test_app_token_enforced(repo):
    app = create_app(settings=make_settings(RUSH_APP_TOKEN="s3cret"), provider=RecordingProvider(), repo=repo)
    with TestClient(app) as c:
        assert c.get("/health").status_code == 200  # public
        assert c.get("/api/v1/conversations").status_code == 401
        assert c.get("/api/v1/conversations", headers={"Authorization": "Bearer nope"}).status_code == 401
        ok = c.get("/api/v1/conversations", headers={"Authorization": "Bearer s3cret"})
        assert ok.status_code == 200


def test_delete_conversation(client):
    conv = client.post("/api/v1/chat", json={"message": "hi"}).json()["conversation"]["id"]
    assert client.delete(f"/api/v1/conversations/{conv}").status_code == 204
    assert client.delete(f"/api/v1/conversations/{conv}").status_code == 404
    assert client.get(f"/api/v1/conversations/{conv}/messages").status_code == 404
