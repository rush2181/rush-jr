from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1)
    conversation_id: str | None = Field(default=None, pattern=r"^[0-9a-fA-F-]{36}$")

    @field_validator("message")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("message must not be blank")
        return v


class MessageOut(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    created_at: str
    model: str | None = None


class ConversationOut(BaseModel):
    id: str
    title: str
    created_at: str
    updated_at: str


class ChatResponse(BaseModel):
    conversation: ConversationOut
    user_message: MessageOut
    reply: MessageOut
    memory_events: list["MemoryEventOut"] = []


class HealthOut(BaseModel):
    status: Literal["ok"]
    name: str
    version: str
    ai_configured: bool
    model: str
    storage: Literal["sqlite", "postgres"]
    web_search: bool


class ErrorOut(BaseModel):
    error: str
    message: str


MemoryCategoryIn = Literal["person", "preference", "fact", "goal", "routine", "other"]


class MemoryOut(BaseModel):
    id: str
    content: str
    category: str
    source: Literal["chat", "manual"]
    created_at: str
    updated_at: str


class MemoryEventOut(BaseModel):
    action: Literal["saved", "updated", "deleted"]
    memory: MemoryOut


class MemoryListOut(BaseModel):
    enabled: bool
    items: list[MemoryOut]


class MemoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    content: str = Field(min_length=1, max_length=500)
    category: MemoryCategoryIn = "other"


class MemoryPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    content: str | None = Field(default=None, min_length=1, max_length=500)
    category: MemoryCategoryIn | None = None


class MemorySettingsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool


ChatResponse.model_rebuild()
