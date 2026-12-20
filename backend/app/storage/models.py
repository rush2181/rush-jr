from dataclasses import dataclass
from typing import Literal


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
