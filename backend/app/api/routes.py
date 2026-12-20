from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.api.schemas import (
    ChatRequest,
    ChatResponse,
    ConversationOut,
    HealthOut,
    MessageOut,
)
from app.api.security import require_app_token
from app.core.orchestrator import ConversationNotFound, RushCore
from app.storage.repository import ConversationRepository

VERSION = "0.1.0"

public = APIRouter()
api = APIRouter(prefix="/api/v1", dependencies=[Depends(require_app_token)])


def get_core(request: Request) -> RushCore:
    return request.app.state.core


def get_repo(request: Request) -> ConversationRepository:
    return request.app.state.repo


@public.get("/health", response_model=HealthOut)
def health(request: Request) -> HealthOut:
    s = request.app.state.settings
    return HealthOut(status="ok", name="RUSH JR.", version=VERSION, ai_configured=s.ai_configured, model=s.model)


@api.post("/chat", response_model=ChatResponse)
async def chat(body: ChatRequest, request: Request, core: RushCore = Depends(get_core)) -> ChatResponse:
    limit = request.app.state.settings.max_message_chars
    if len(body.message) > limit:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Message exceeds {limit} characters.")
    try:
        result = await core.chat(body.message, body.conversation_id)
    except ConversationNotFound:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found.") from None
    return ChatResponse(
        conversation=ConversationOut(**asdict(result.conversation)),
        user_message=MessageOut(**_msg(result.user_message)),
        reply=MessageOut(**_msg(result.reply)),
    )


@api.get("/conversations", response_model=list[ConversationOut])
def list_conversations(repo: ConversationRepository = Depends(get_repo)) -> list[ConversationOut]:
    return [ConversationOut(**asdict(c)) for c in repo.list_conversations()]


@api.get("/conversations/{conversation_id}/messages", response_model=list[MessageOut])
def conversation_messages(
    conversation_id: str, repo: ConversationRepository = Depends(get_repo)
) -> list[MessageOut]:
    if repo.get_conversation(conversation_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found.")
    return [MessageOut(**_msg(m)) for m in repo.all_messages(conversation_id)]


@api.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(conversation_id: str, repo: ConversationRepository = Depends(get_repo)) -> None:
    if not repo.delete_conversation(conversation_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found.")


def _msg(m) -> dict:
    d = asdict(m)
    d.pop("conversation_id", None)
    return d
