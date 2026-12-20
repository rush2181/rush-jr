from dataclasses import dataclass
from typing import Literal

MemoryCategory = Literal["person", "preference", "fact", "goal", "routine", "other"]
MEMORY_CATEGORIES: tuple[str, ...] = ("person", "preference", "fact", "goal", "routine", "other")


@dataclass(frozen=True)
class Conversation:
    id: str
    title: str
    created_at: str
    updated_at: str


@dataclass(frozen=True)
class StoredMessage:
    id: str
    conversation_id: str
    role: Literal["user", "assistant"]
    content: str
    created_at: str
    model: str | None = None


@dataclass(frozen=True)
class Memory:
    id: str
    content: str
    category: str
    source: Literal["chat", "manual"]
    created_at: str
    updated_at: str
