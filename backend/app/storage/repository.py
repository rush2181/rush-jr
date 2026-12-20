"""Conversation storage.

`ConversationRepository` is the contract the rest of the backend depends on.
`SQLiteConversationRepository` is the Phase 1 implementation (stdlib sqlite3,
no ORM). A PostgreSQL implementation only has to satisfy the same Protocol;
the SQL below sticks to portable types (TEXT ids, ISO-8601 timestamps).
"""

import sqlite3
import threading
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol

from app.storage.models import Conversation, StoredMessage

SCHEMA = """
CREATE TABLE IF NOT EXISTS conversations (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
    id               TEXT PRIMARY KEY,
    conversation_id  TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role             TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content          TEXT NOT NULL,
    model            TEXT,
    created_at       TEXT NOT NULL,
    seq              INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_conv_seq ON messages(conversation_id, seq);
"""


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


class ConversationRepository(Protocol):
    def create_conversation(self, title: str) -> Conversation: ...
    def get_conversation(self, conversation_id: str) -> Conversation | None: ...
    def list_conversations(self, limit: int = 50) -> list[Conversation]: ...
    def delete_conversation(self, conversation_id: str) -> bool: ...
    def recent_messages(self, conversation_id: str, limit: int) -> list[StoredMessage]: ...
    def all_messages(self, conversation_id: str) -> list[StoredMessage]: ...
    def append_exchange(
        self, conversation_id: str, user_text: str, assistant_text: str, model: str
    ) -> tuple[StoredMessage, StoredMessage]: ...


class SQLiteConversationRepository:
    def __init__(self, path: str):
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        # One connection guarded by a lock: simple and safe for a single-user backend.
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON")
        self._lock = threading.Lock()
        with self._lock, self._conn:
            self._conn.executescript(SCHEMA)

    def close(self) -> None:
        self._conn.close()

    # -- conversations -------------------------------------------------
    def create_conversation(self, title: str) -> Conversation:
        now = _now()
        conv = Conversation(id=str(uuid.uuid4()), title=title, created_at=now, updated_at=now)
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
                (conv.id, conv.title, conv.created_at, conv.updated_at),
            )
        return conv

    def get_conversation(self, conversation_id: str) -> Conversation | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
        return Conversation(**dict(row)) if row else None

    def list_conversations(self, limit: int = 50) -> list[Conversation]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, title, created_at, updated_at FROM conversations "
                "ORDER BY updated_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [Conversation(**dict(r)) for r in rows]

    def delete_conversation(self, conversation_id: str) -> bool:
        with self._lock, self._conn:
            cur = self._conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
        return cur.rowcount > 0

    # -- messages ------------------------------------------------------
    def _row_to_msg(self, r: sqlite3.Row) -> StoredMessage:
        return StoredMessage(
            id=r["id"],
            conversation_id=r["conversation_id"],
            role=r["role"],
            content=r["content"],
            created_at=r["created_at"],
            model=r["model"],
        )

    def recent_messages(self, conversation_id: str, limit: int) -> list[StoredMessage]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM (SELECT * FROM messages WHERE conversation_id = ? "
                "ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC",
                (conversation_id, limit),
            ).fetchall()
        return [self._row_to_msg(r) for r in rows]

    def all_messages(self, conversation_id: str) -> list[StoredMessage]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM messages WHERE conversation_id = ? ORDER BY seq ASC",
                (conversation_id,),
            ).fetchall()
        return [self._row_to_msg(r) for r in rows]

    def append_exchange(
        self, conversation_id: str, user_text: str, assistant_text: str, model: str
    ) -> tuple[StoredMessage, StoredMessage]:
        """Store a user message and its reply atomically, so history always alternates."""
        user_at = _now()
        reply_at = _now()
        user = StoredMessage(str(uuid.uuid4()), conversation_id, "user", user_text, user_at)
        reply = StoredMessage(
            str(uuid.uuid4()), conversation_id, "assistant", assistant_text, reply_at, model
        )
        with self._lock, self._conn:
            (next_seq,) = self._conn.execute(
                "SELECT COALESCE(MAX(seq), 0) + 1 FROM messages WHERE conversation_id = ?",
                (conversation_id,),
            ).fetchone()
            self._conn.executemany(
                "INSERT INTO messages (id, conversation_id, role, content, model, created_at, seq) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    (user.id, conversation_id, "user", user_text, None, user_at, next_seq),
                    (reply.id, conversation_id, "assistant", assistant_text, model, reply_at, next_seq + 1),
                ],
            )
            self._conn.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?", (reply_at, conversation_id)
            )
        return user, reply
