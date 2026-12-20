"""MEMORY ENGINE: long-term memories RUSH JR. writes down and recalls.

Claude manages memories through three tools (save / update / delete). All
saved memories are given to the model as context on every turn, so it can
recall them. The user can see, edit, delete and switch off memory in the app.

Safety rules enforced here (not only in the prompt):
- Never store secrets: passwords/PINs, payment-card numbers, IBANs.
- Size limits per memory and in total.
"""

import re
from dataclasses import dataclass, field

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.providers.base import ToolResult
from app.storage.models import MEMORY_CATEGORIES, Memory
from app.storage.repository import Repository

MAX_MEMORY_CHARS = 500
MAX_MEMORIES = 300
SETTING_ENABLED = "memory_enabled"


class BlockedContent(ValueError):
    pass


_SECRET_WORDS = re.compile(
    r"\b(passwor(?:d|t)|kennwort|pin|tan|cvv|cvc|security code|sicherheitscode|api[ -]?key|secret key|zugangsdaten)\b"
    r"\s*(?:[:=]|ist|is|lautet|heißt|heisst)\s*\S+",
    re.IGNORECASE,
)
_IBAN = re.compile(r"\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b")
_DIGITS = re.compile(r"(?:\d[ -]?){13,19}")


def _luhn_ok(number: str) -> bool:
    digits = [int(d) for d in number if d.isdigit()]
    total = 0
    for i, d in enumerate(reversed(digits)):
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return len(digits) >= 13 and total % 10 == 0


def check_content(content: str) -> str:
    """Return cleaned content or raise BlockedContent."""
    text = " ".join(content.split())
    if not text:
        raise BlockedContent("Memory is empty.")
    if len(text) > MAX_MEMORY_CHARS:
        raise BlockedContent(f"Memory is longer than {MAX_MEMORY_CHARS} characters. Shorten it.")
    if _SECRET_WORDS.search(text):
        raise BlockedContent("Refused: looks like a password, PIN or other secret. RUSH JR. never stores secrets.")
    if _IBAN.search(text.upper()):
        raise BlockedContent("Refused: looks like a bank account number (IBAN). RUSH JR. never stores those.")
    for m in _DIGITS.finditer(text):
        if _luhn_ok(m.group()):
            raise BlockedContent("Refused: looks like a payment card number. RUSH JR. never stores those.")
    return text


# ---------------------------------------------------------------- tools

class _SaveInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    content: str = Field(min_length=1)
    category: str


class _UpdateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1)
    content: str = Field(min_length=1)


class _DeleteInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1)


TOOLS: list[dict] = [
    {
        "name": "save_memory",
        "description": (
            "Write a durable fact about the user into long-term memory so it is remembered in future "
            "conversations. Use it when the user asks you to remember something (e.g. 'merk dir', "
            "'remember', 'vergiss nicht'), or when they share a stable personal detail that will clearly "
            "help later (name, family, preferences, goals, routines, important dates). Write one short, "
            "self-contained sentence in the user's language, e.g. 'Mag keinen Koriander.' Do not save "
            "small talk, temporary details, or anything already in memory (update instead). Never save "
            "passwords, PINs, card or bank numbers. Health, finances, religion, politics or other sensitive "
            "topics: only if the user explicitly asked you to remember that exact thing."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "content": {"type": "string", "description": "The memory, one concise sentence."},
                "category": {"type": "string", "enum": list(MEMORY_CATEGORIES)},
            },
            "required": ["content", "category"],
            "additionalProperties": False,
        },
        "strict": True,
    },
    {
        "name": "update_memory",
        "description": (
            "Replace the text of an existing memory when information changed or needs correcting. "
            "Use the id shown in the memory list."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "id": {"type": "string"},
                "content": {"type": "string", "description": "The new full text of the memory."},
            },
            "required": ["id", "content"],
            "additionalProperties": False,
        },
        "strict": True,
    },
    {
        "name": "delete_memory",
        "description": "Delete a memory when the user asks you to forget it or it is no longer true.",
        "input_schema": {
            "type": "object",
            "properties": {"id": {"type": "string"}},
            "required": ["id"],
            "additionalProperties": False,
        },
        "strict": True,
    },
]


@dataclass
class MemoryEvent:
    action: str  # saved | updated | deleted
    memory: Memory


ToolOutcome = ToolResult


@dataclass
class MemoryToolbox:
    """Executes memory tool calls for one chat turn and records what happened."""

    repo: Repository
    events: list[MemoryEvent] = field(default_factory=list)

    @property
    def specs(self) -> list[dict]:
        return TOOLS

    def execute(self, name: str, raw_input: object) -> ToolOutcome:
        try:
            if name == "save_memory":
                return self._save(_SaveInput.model_validate(raw_input))
            if name == "update_memory":
                return self._update(_UpdateInput.model_validate(raw_input))
            if name == "delete_memory":
                return self._delete(_DeleteInput.model_validate(raw_input))
        except ValidationError as e:
            return ToolOutcome(f"Invalid input: {e.errors()[0]['msg']}", is_error=True)
        except BlockedContent as e:
            return ToolOutcome(str(e), is_error=True)
        return ToolOutcome(f"Unknown tool: {name}", is_error=True)

    def _save(self, inp: _SaveInput) -> ToolOutcome:
        content = check_content(inp.content)
        category = inp.category if inp.category in MEMORY_CATEGORIES else "other"
        if self.repo.count_memories() >= MAX_MEMORIES:
            return ToolOutcome(
                f"Memory is full ({MAX_MEMORIES} entries). Ask the user what to forget.", is_error=True
            )
        mem = self.repo.add_memory(content, category, "chat")
        self.events.append(MemoryEvent("saved", mem))
        return ToolOutcome(f"Saved memory {mem.id}.")

    def _update(self, inp: _UpdateInput) -> ToolOutcome:
        content = check_content(inp.content)
        mem = self.repo.update_memory(inp.id, content, None)
        if mem is None:
            return ToolOutcome(f"No memory with id {inp.id}.", is_error=True)
        self.events.append(MemoryEvent("updated", mem))
        return ToolOutcome(f"Updated memory {mem.id}.")

    def _delete(self, inp: _DeleteInput) -> ToolOutcome:
        mem = self.repo.get_memory(inp.id)
        if mem is None or not self.repo.delete_memory(inp.id):
            return ToolOutcome(f"No memory with id {inp.id}.", is_error=True)
        self.events.append(MemoryEvent("deleted", mem))
        return ToolOutcome(f"Deleted memory {inp.id}.")


def memory_enabled(repo: Repository) -> bool:
    return repo.get_setting(SETTING_ENABLED) != "false"


def render_memory_context(memories: list[Memory], enabled: bool) -> str:
    if not enabled:
        return (
            "Long-term memory is switched OFF by the user. You cannot save or recall memories right now. "
            "If asked to remember something, say that memory is off and can be enabled in the Memory screen."
        )
    if not memories:
        return "Long-term memory is ON. Nothing is saved yet."
    lines = [f"- [{m.id}] ({m.category}) {m.content}" for m in memories]
    return (
        "Long-term memory is ON. What you know about the user from earlier conversations "
        "(id in brackets, for update_memory / delete_memory):\n" + "\n".join(lines)
    )
