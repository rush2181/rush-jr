"""RUSH JR. CORE: turns a user message into a reply.

Phase 1 flow: validate -> load short-term context -> ask the AI provider ->
persist the exchange. Tool selection, memory retrieval and planning plug in
here in later phases (see ARCHITECTURE.md).
"""

import asyncio
from dataclasses import dataclass

from app.core.personality import SYSTEM_PROMPT
from app.providers.base import AIProvider, ChatTurn
from app.storage.models import Conversation, StoredMessage
from app.storage.repository import ConversationRepository


class ConversationNotFound(Exception):
    pass


@dataclass(frozen=True)
class ChatResult:
    conversation: Conversation
    user_message: StoredMessage
    reply: StoredMessage


def _title_from(text: str, limit: int = 48) -> str:
    line = " ".join(text.split())
    return line if len(line) <= limit else line[: limit - 1].rstrip() + "…"


class RushCore:
    def __init__(self, provider: AIProvider, repo: ConversationRepository, history_window: int):
        self._provider = provider
        self._repo = repo
        self._history_window = history_window

    async def chat(self, text: str, conversation_id: str | None = None) -> ChatResult:
        if conversation_id:
            conversation = await asyncio.to_thread(self._repo.get_conversation, conversation_id)
            if conversation is None:
                raise ConversationNotFound(conversation_id)
            history = await asyncio.to_thread(
                self._repo.recent_messages, conversation_id, self._history_window
            )
        else:
            conversation = None
            history = []

        # The window may start on an assistant turn; the API expects user first.
        while history and history[0].role != "user":
            history = history[1:]

        turns = [ChatTurn(m.role, m.content) for m in history]
        turns.append(ChatTurn("user", text))

        # Provider errors propagate; nothing is persisted for a failed exchange.
        completion = await self._provider.complete(system=SYSTEM_PROMPT, turns=turns)

        if conversation is None:
            conversation = await asyncio.to_thread(self._repo.create_conversation, _title_from(text))

        user_msg, reply = await asyncio.to_thread(
            self._repo.append_exchange, conversation.id, text, completion.text, completion.model
        )
        return ChatResult(conversation=conversation, user_message=user_msg, reply=reply)
