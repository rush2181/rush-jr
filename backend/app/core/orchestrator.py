"""RUSH JR. CORE: turns a user message into a reply.

Flow: load short-term context (recent messages) + long-term memory ->
ask the AI provider (with memory tools) -> persist the exchange.
"""

import asyncio
from dataclasses import dataclass, field
from datetime import UTC, datetime

from app.core.memory import MemoryEvent, MemoryToolbox, memory_enabled, render_memory_context
from app.core.personality import SYSTEM_PROMPT
from app.providers.base import AIProvider, ChatTurn, SystemPart
from app.storage.models import Conversation, StoredMessage
from app.storage.repository import Repository


class ConversationNotFound(Exception):
    pass


@dataclass(frozen=True)
class ChatResult:
    conversation: Conversation
    user_message: StoredMessage
    reply: StoredMessage
    memory_events: list[MemoryEvent] = field(default_factory=list)


def _title_from(text: str, limit: int = 48) -> str:
    line = " ".join(text.split())
    return line if len(line) <= limit else line[: limit - 1].rstrip() + "…"


class RushCore:
    def __init__(self, provider: AIProvider, repo: Repository, history_window: int):
        self._provider = provider
        self._repo = repo
        self._history_window = history_window

    def _context(self) -> tuple[list[SystemPart], MemoryToolbox | None]:
        enabled = memory_enabled(self._repo)
        memories = self._repo.list_memories() if enabled else []
        today = datetime.now(UTC).strftime("%A, %Y-%m-%d (UTC)")
        system = [
            SystemPart(SYSTEM_PROMPT, stable=True),
            SystemPart(f"Today is {today}.\n\n{render_memory_context(memories, enabled)}"),
        ]
        return system, (MemoryToolbox(self._repo) if enabled else None)

    async def chat(self, text: str, conversation_id: str | None = None) -> ChatResult:
        if conversation_id:
            conversation = await asyncio.to_thread(self._repo.get_conversation, conversation_id)
            if conversation is None:
                raise ConversationNotFound(conversation_id)
            history = await asyncio.to_thread(self._repo.recent_messages, conversation_id, self._history_window)
        else:
            conversation = None
            history = []

        # The window may start on an assistant turn; the API expects user first.
        while history and history[0].role != "user":
            history = history[1:]

        turns = [ChatTurn(m.role, m.content) for m in history]
        turns.append(ChatTurn("user", text))
        system, toolbox = await asyncio.to_thread(self._context)

        # Provider errors propagate; nothing is persisted for a failed exchange
        # (memories saved by tools before a failure stay saved and are visible in the app).
        completion = await self._provider.complete(system=system, turns=turns, tools=toolbox)

        if conversation is None:
            conversation = await asyncio.to_thread(self._repo.create_conversation, _title_from(text))

        user_msg, reply = await asyncio.to_thread(
            self._repo.append_exchange, conversation.id, text, completion.text, completion.model
        )
        events = toolbox.events if toolbox else []
        return ChatResult(conversation=conversation, user_message=user_msg, reply=reply, memory_events=events)
