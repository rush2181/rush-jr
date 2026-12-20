"""MEMORY ENGINE: tools, safety guard, API, and how memories reach the model."""

import pytest
from fastapi.testclient import TestClient

from app.core.memory import BlockedContent, MemoryToolbox, check_content
from app.main import create_app
from tests.conftest import RecordingProvider, make_settings


@pytest.mark.parametrize(
    "text",
    [
        "Mein Passwort ist hunter2",
        "password: abc123",
        "Meine PIN lautet 4711",
        "Karte 4111 1111 1111 1111",
        "IBAN DE89 3704 0044 0532 0130 00",
        "x" * 501,
        "   ",
    ],
)
def test_guard_blocks_secrets_and_bad_sizes(text):
    with pytest.raises(BlockedContent):
        check_content(text)


@pytest.mark.parametrize(
    "text",
    [
        "Mag keinen Koriander.",
        "Ich vergesse oft mein Passwort zu ändern.",
        "Geburtstag der Schwester: 12. März",
        "Telefon der Oma: 0171 2345678",
    ],
)
def test_guard_allows_normal_memories(text):
    assert check_content(text) == " ".join(text.split())


def test_toolbox_save_update_delete(repo):
    box = MemoryToolbox(repo)
    r = box.execute("save_memory", {"content": "Lieblingsfarbe ist Blau.", "category": "preference"})
    assert not r.is_error
    mem_id = repo.list_memories()[0].id
    assert not box.execute("update_memory", {"id": mem_id, "content": "Lieblingsfarbe ist Grün."}).is_error
    assert repo.get_memory(mem_id).content == "Lieblingsfarbe ist Grün."
    assert not box.execute("delete_memory", {"id": mem_id}).is_error
    assert repo.list_memories() == []
    assert [e.action for e in box.events] == ["saved", "updated", "deleted"]


def test_toolbox_errors_are_reported_not_raised(repo):
    box = MemoryToolbox(repo)
    assert box.execute("save_memory", {"content": "Passwort: 1234", "category": "fact"}).is_error
    assert box.execute("save_memory", {"content": "x"}).is_error  # missing category
    assert box.execute("delete_memory", {"id": "nope"}).is_error
    assert box.execute("rm_rf", {}).is_error
    assert repo.list_memories() == [] and box.events == []


def test_chat_saves_memory_and_reports_event(repo):
    provider = RecordingProvider(tool_script=[("save_memory", {"content": "Heißt Robin.", "category": "person"})])
    app = create_app(settings=make_settings(), provider=provider, repo=repo)
    with TestClient(app) as c:
        data = c.post("/api/v1/chat", json={"message": "Merk dir, ich heiße Robin"}).json()
        assert data["memory_events"][0]["action"] == "saved"
        assert data["memory_events"][0]["memory"]["content"] == "Heißt Robin."
        # Next turn: the memory is in the model's context.
        c.post("/api/v1/chat", json={"message": "Wie heiße ich?"})
    assert "Heißt Robin." in provider.calls[1]["system"][1].text


def test_memory_off_means_no_tools_and_no_context(client, provider, repo):
    repo.add_memory("Mag Tee.", "preference", "manual")
    assert client.put("/api/v1/memories/settings", json={"enabled": False}).json()["enabled"] is False
    client.post("/api/v1/chat", json={"message": "hi"})
    call = provider.calls[0]
    assert call["tools"] is None
    assert "Mag Tee." not in call["system"][1].text
    assert "switched OFF" in call["system"][1].text


def test_memory_crud_api(client):
    created = client.post("/api/v1/memories", json={"content": "Wohnt in Berlin.", "category": "fact"})
    assert created.status_code == 201
    mem = created.json()
    assert mem["source"] == "manual"
    patched = client.patch(f"/api/v1/memories/{mem['id']}", json={"content": "Wohnt in Hamburg."}).json()
    assert patched["content"] == "Wohnt in Hamburg." and patched["category"] == "fact"
    listing = client.get("/api/v1/memories").json()
    assert listing["enabled"] is True and len(listing["items"]) == 1
    assert client.post("/api/v1/memories", json={"content": "PIN ist 1234"}).status_code == 422
    assert client.delete("/api/v1/memories").status_code == 400  # needs confirm
    assert client.delete("/api/v1/memories?confirm=true").status_code == 204
    assert client.get("/api/v1/memories").json()["items"] == []
    assert client.delete(f"/api/v1/memories/{mem['id']}").status_code == 404
