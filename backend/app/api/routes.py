from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.api.schemas import (
    ChatRequest,
    ChatResponse,
    ConversationOut,
    HealthOut,
    MemoryCreate,
    MemoryEventOut,
    MemoryListOut,
    MemoryOut,
    MemoryPatch,
    MemorySettingsIn,
    MessageOut,
)
from app.api.security import require_app_token
from app.core.memory import SETTING_ENABLED, BlockedContent, check_content, memory_enabled
from app.core.orchestrator import ConversationNotFound, RushCore
from app.storage.repository import ConversationRepository, PostgresRepository

VERSION = "0.2.0"

public = APIRouter()
api = APIRouter(prefix="/api/v1", dependencies=[Depends(require_app_token)])


def get_core(request: Request) -> RushCore:
    return request.app.state.core


def get_repo(request: Request) -> ConversationRepository:
    return request.app.state.repo


@public.get("/health", response_model=HealthOut)
def health(request: Request) -> HealthOut:
    s = request.app.state.settings
    storage = "postgres" if isinstance(request.app.state.repo, PostgresRepository) else "sqlite"
    return HealthOut(
        status="ok",
        name="RUSH JR.",
        version=VERSION,
        ai_configured=s.ai_configured,
        model=s.model,
        storage=storage,
        web_search=s.web_search,
    )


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
        memory_events=[
            MemoryEventOut(action=e.action, memory=MemoryOut(**asdict(e.memory)))  # type: ignore[arg-type]
            for e in result.memory_events
        ],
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


# -- memory ---------------------------------------------------------------
@api.get("/memories", response_model=MemoryListOut)
def list_memories(repo: ConversationRepository = Depends(get_repo)) -> MemoryListOut:
    return MemoryListOut(
        enabled=memory_enabled(repo), items=[MemoryOut(**asdict(m)) for m in repo.list_memories()]
    )


@api.post("/memories", response_model=MemoryOut, status_code=status.HTTP_201_CREATED)
def create_memory(body: MemoryCreate, repo: ConversationRepository = Depends(get_repo)) -> MemoryOut:
    try:
        content = check_content(body.content)
    except BlockedContent as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from None
    return MemoryOut(**asdict(repo.add_memory(content, body.category, "manual")))


@api.patch("/memories/{memory_id}", response_model=MemoryOut)
def patch_memory(memory_id: str, body: MemoryPatch, repo: ConversationRepository = Depends(get_repo)) -> MemoryOut:
    content = None
    if body.content is not None:
        try:
            content = check_content(body.content)
        except BlockedContent as e:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from None
    mem = repo.update_memory(memory_id, content, body.category)
    if mem is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Memory not found.")
    return MemoryOut(**asdict(mem))


@api.delete("/memories/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(memory_id: str, repo: ConversationRepository = Depends(get_repo)) -> None:
    if not repo.delete_memory(memory_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Memory not found.")


@api.delete("/memories", status_code=status.HTTP_204_NO_CONTENT)
def delete_all_memories(confirm: bool = False, repo: ConversationRepository = Depends(get_repo)) -> None:
    if not confirm:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Add ?confirm=true to delete all memories.")
    repo.delete_all_memories()


@api.put("/memories/settings", response_model=MemoryListOut)
def set_memory_settings(body: MemorySettingsIn, repo: ConversationRepository = Depends(get_repo)) -> MemoryListOut:
    repo.set_setting(SETTING_ENABLED, "true" if body.enabled else "false")
    return list_memories(repo)


def _msg(m) -> dict:
    d = asdict(m)
    d.pop("conversation_id", None)
    return d
