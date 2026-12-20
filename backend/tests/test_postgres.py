"""Runs the same repository operations against a real Postgres.

Skipped unless TEST_DATABASE_URL is set, e.g.
TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5433/rush_test pytest
"""

import os

import pytest

from app.storage.repository import PostgresRepository, build_repository

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL not set")


@pytest.fixture
def pg():
    repo = build_repository(URL, ":memory:")
    assert isinstance(repo, PostgresRepository)
    with repo._cursor() as cur:
        cur.execute("TRUNCATE messages, conversations, memories, user_settings")
    yield repo


def test_conversations_and_messages(pg):
    conv = pg.create_conversation("Test")
    pg.append_exchange(conv.id, "Hallo", "Hi!", "m")
    pg.append_exchange(conv.id, "Wie gehts?", "Gut.", "m")
    assert [m.content for m in pg.all_messages(conv.id)] == ["Hallo", "Hi!", "Wie gehts?", "Gut."]
    assert [m.content for m in pg.recent_messages(conv.id, 2)] == ["Wie gehts?", "Gut."]
    assert pg.list_conversations()[0].id == conv.id
    assert pg.delete_conversation(conv.id) is True
    assert pg.get_conversation(conv.id) is None and pg.all_messages(conv.id) == []


def test_memories_and_settings(pg):
    m = pg.add_memory("Mag Tee.", "preference", "chat")
    assert pg.count_memories() == 1
    assert pg.update_memory(m.id, "Mag grünen Tee.", None).content == "Mag grünen Tee."
    assert pg.delete_memory(m.id) is True
    assert pg.get_setting("memory_enabled") is None
    pg.set_setting("memory_enabled", "false")
    pg.set_setting("memory_enabled", "true")
    assert pg.get_setting("memory_enabled") == "true"


def test_schema_init_is_idempotent(pg):
    PostgresRepository(URL)  # runs CREATE ... IF NOT EXISTS again
