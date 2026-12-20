"""Persistent storage for conversations, memories and user settings.

`Repository` is the contract the rest of the backend depends on. One SQL
implementation (`SQLRepository`) runs on two engines:

- `SQLiteRepository`  - local development and tests (stdlib sqlite3)
- `PostgresRepository` - production, e.g. a free Neon database (psycopg 3)

The schema uses only portable SQL (TEXT ids, ISO-8601 timestamps, ON CONFLICT
upserts), so both engines run the same statements.
"""

import sqlite3
import threading
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from app.storage.models import Conversation, Memory, StoredMessage

SCHEMA = [
    """CREATE TABLE IF NOT EXISTS conversations (
        id          TEXT PRIMARY KEY,
        title       TEXT NOT NULL,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS messages (
        id               TEXT PRIMARY KEY,
        conversation_id  TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        role             TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content          TEXT NOT NULL,
        model            TEXT,
        created_at       TEXT NOT NULL,
        seq              INTEGER NOT NULL
    )""",
    "CREATE INDEX IF NOT EXISTS idx_messages_conv_seq ON messages(conversation_id, seq)",
    """CREATE TABLE IF NOT EXISTS memories (
        id          TEXT PRIMARY KEY,
        content     TEXT NOT NULL,
        category    TEXT NOT NULL,
        source      TEXT NOT NULL CHECK (source IN ('chat', 'manual')),
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS user_settings (
        key    TEXT PRIMARY KEY,
        value  TEXT NOT NULL
    )""",
]


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


class Repository(Protocol):
    # conversations
    def create_conversation(self, title: str) -> Conversation: ...
    def get_conversation(self, conversation_id: str) -> Conversation | None: ...
    def list_conversations(self, limit: int = 50) -> list[Conversation]: ...
    def delete_conversation(self, conversation_id: str) -> bool: ...
    def recent_messages(self, conversation_id: str, limit: int) -> list[StoredMessage]: ...
    def all_messages(self, conversation_id: str) -> list[StoredMessage]: ...
    def append_exchange(
        self, conversation_id: str, user_text: str, assistant_text: str, model: str
    ) -> tuple[StoredMessage, StoredMessage]: ...
    # memories
    def list_memories(self) -> list[Memory]: ...
    def get_memory(self, memory_id: str) -> Memory | None: ...
    def count_memories(self) -> int: ...
    def add_memory(self, content: str, category: str, source: str) -> Memory: ...
    def update_memory(self, memory_id: str, content: str | None, category: str | None) -> Memory | None: ...
    def delete_memory(self, memory_id: str) -> bool: ...
    def delete_all_memories(self) -> int: ...
    # settings
    def get_setting(self, key: str) -> str | None: ...
    def set_setting(self, key: str, value: str) -> None: ...
    def close(self) -> None: ...


# Backwards-compatible name used across the codebase.
ConversationRepository = Repository


class SQLRepository:
    """Engine-neutral SQL. Subclasses provide `_cursor()` and the placeholder style."""

    placeholder = "?"

    def _sql(self, sql: str) -> str:
        return sql if self.placeholder == "?" else sql.replace("?", self.placeholder)

    @contextmanager
    def _cursor(self) -> Iterator[Any]:  # pragma: no cover - abstract
        raise NotImplementedError
        yield

    def _exec(self, sql: str, params: tuple = ()) -> int:
        with self._cursor() as cur:
            cur.execute(self._sql(sql), params)
            return cur.rowcount

    def _one(self, sql: str, params: tuple = ()) -> dict | None:
        with self._cursor() as cur:
            cur.execute(self._sql(sql), params)
            row = cur.fetchone()
        return dict(row) if row is not None else None

    def _all(self, sql: str, params: tuple = ()) -> list[dict]:
        with self._cursor() as cur:
            cur.execute(self._sql(sql), params)
            return [dict(r) for r in cur.fetchall()]

    def _init_schema(self) -> None:
        with self._cursor() as cur:
            for stmt in SCHEMA:
                cur.execute(stmt)

    # -- conversations -------------------------------------------------
    def create_conversation(self, title: str) -> Conversation:
        now = _now()
        conv = Conversation(id=str(uuid.uuid4()), title=title, created_at=now, updated_at=now)
        self._exec(
            "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (conv.id, conv.title, conv.created_at, conv.updated_at),
        )
        return conv

    def get_conversation(self, conversation_id: str) -> Conversation | None:
        row = self._one(
            "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?", (conversation_id,)
        )
        return Conversation(**row) if row else None

    def list_conversations(self, limit: int = 50) -> list[Conversation]:
        rows = self._all(
            "SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC LIMIT ?",
            (limit,),
        )
        return [Conversation(**r) for r in rows]

    def delete_conversation(self, conversation_id: str) -> bool:
        with self._cursor() as cur:
            cur.execute(self._sql("DELETE FROM messages WHERE conversation_id = ?"), (conversation_id,))
            cur.execute(self._sql("DELETE FROM conversations WHERE id = ?"), (conversation_id,))
            return cur.rowcount > 0

    @staticmethod
    def _msg(r: dict) -> StoredMessage:
        return StoredMessage(
            id=r["id"],
            conversation_id=r["conversation_id"],
            role=r["role"],
            content=r["content"],
            created_at=r["created_at"],
            model=r["model"],
        )

    def recent_messages(self, conversation_id: str, limit: int) -> list[StoredMessage]:
        rows = self._all(
            "SELECT * FROM (SELECT * FROM messages WHERE conversation_id = ? "
            "ORDER BY seq DESC LIMIT ?) AS recent ORDER BY seq ASC",
            (conversation_id, limit),
        )
        return [self._msg(r) for r in rows]

    def all_messages(self, conversation_id: str) -> list[StoredMessage]:
        rows = self._all("SELECT * FROM messages WHERE conversation_id = ? ORDER BY seq ASC", (conversation_id,))
        return [self._msg(r) for r in rows]

    def append_exchange(
        self, conversation_id: str, user_text: str, assistant_text: str, model: str
    ) -> tuple[StoredMessage, StoredMessage]:
        """Store a user message and its reply atomically, so history always alternates."""
        user = StoredMessage(str(uuid.uuid4()), conversation_id, "user", user_text, _now())
        reply = StoredMessage(str(uuid.uuid4()), conversation_id, "assistant", assistant_text, _now(), model)
        insert = self._sql(
            "INSERT INTO messages (id, conversation_id, role, content, model, created_at, seq) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        with self._cursor() as cur:
            cur.execute(
                self._sql("SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM messages WHERE conversation_id = ?"),
                (conversation_id,),
            )
            next_seq = dict(cur.fetchone())["next"]
            cur.execute(insert, (user.id, conversation_id, "user", user_text, None, user.created_at, next_seq))
            cur.execute(
                insert,
                (reply.id, conversation_id, "assistant", assistant_text, model, reply.created_at, next_seq + 1),
            )
            cur.execute(
                self._sql("UPDATE conversations SET updated_at = ? WHERE id = ?"), (reply.created_at, conversation_id)
            )
        return user, reply

    # -- memories ------------------------------------------------------
    def list_memories(self) -> list[Memory]:
        return [Memory(**r) for r in self._all("SELECT * FROM memories ORDER BY created_at ASC")]

    def get_memory(self, memory_id: str) -> Memory | None:
        row = self._one("SELECT * FROM memories WHERE id = ?", (memory_id,))
        return Memory(**row) if row else None

    def count_memories(self) -> int:
        row = self._one("SELECT COUNT(*) AS n FROM memories")
        return int(row["n"]) if row else 0

    def add_memory(self, content: str, category: str, source: str) -> Memory:
        now = _now()
        mem = Memory(str(uuid.uuid4())[:8], content, category, source, now, now)  # type: ignore[arg-type]
        self._exec(
            "INSERT INTO memories (id, content, category, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (mem.id, mem.content, mem.category, mem.source, mem.created_at, mem.updated_at),
        )
        return mem

    def update_memory(self, memory_id: str, content: str | None, category: str | None) -> Memory | None:
        current = self.get_memory(memory_id)
        if current is None:
            return None
        self._exec(
            "UPDATE memories SET content = ?, category = ?, updated_at = ? WHERE id = ?",
            (content or current.content, category or current.category, _now(), memory_id),
        )
        return self.get_memory(memory_id)

    def delete_memory(self, memory_id: str) -> bool:
        return self._exec("DELETE FROM memories WHERE id = ?", (memory_id,)) > 0

    def delete_all_memories(self) -> int:
        return self._exec("DELETE FROM memories")

    # -- settings ------------------------------------------------------
    def get_setting(self, key: str) -> str | None:
        row = self._one("SELECT value FROM user_settings WHERE key = ?", (key,))
        return row["value"] if row else None

    def set_setting(self, key: str, value: str) -> None:
        self._exec(
            "INSERT INTO user_settings (key, value) VALUES (?, ?) "
            "ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            (key, value),
        )

    def close(self) -> None:
        pass


class SQLiteRepository(SQLRepository):
    placeholder = "?"

    def __init__(self, path: str):
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        # One connection guarded by a lock: simple and safe for a single-user backend.
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON")
        self._lock = threading.Lock()
        self._init_schema()

    @contextmanager
    def _cursor(self) -> Iterator[sqlite3.Cursor]:
        with self._lock, self._conn:  # commits on success, rolls back on error
            yield self._conn.cursor()

    def close(self) -> None:
        self._conn.close()


class PostgresRepository(SQLRepository):
    """One short-lived connection per operation.

    Serverless Postgres (e.g. Neon) closes idle connections; reconnecting per
    call is the simplest robust choice for a single-user assistant.
    """

    placeholder = "%s"

    def __init__(self, url: str):
        import psycopg  # imported lazily: only needed in production
        from psycopg.rows import dict_row

        self._psycopg = psycopg
        self._dict_row = dict_row
        self._url = url
        self._init_schema()

    @contextmanager
    def _cursor(self) -> Iterator[Any]:
        with self._psycopg.connect(self._url, row_factory=self._dict_row, connect_timeout=15) as conn:
            with conn.cursor() as cur:
                yield cur
            # leaving the connection block commits (or rolls back on error)


# Backwards-compatible name.
SQLiteConversationRepository = SQLiteRepository


def build_repository(database_url: str | None, sqlite_path: str) -> Repository:
    if database_url:
        url = database_url.replace("postgres://", "postgresql://", 1)
        return PostgresRepository(url)
    return SQLiteRepository(sqlite_path)
