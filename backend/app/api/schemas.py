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


class HealthOut(BaseModel):
    status: Literal["ok"]
    name: str
    version: str
    ai_configured: bool
    model: str


class ErrorOut(BaseModel):
    error: str
    message: str
