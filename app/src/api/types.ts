/** Mirrors backend/app/api/schemas.py. Keep in sync. */
export type Role = 'user' | 'assistant';

export interface Message {
  id: string;
  role: Role;
  content: string;
  created_at: string;
  model?: string | null;
}

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatResponse {
  conversation: Conversation;
  user_message: Message;
  reply: Message;
  memory_events: MemoryEvent[];
}

export type MemoryCategory = 'person' | 'preference' | 'fact' | 'goal' | 'routine' | 'other';

export interface Memory {
  id: string;
  content: string;
  category: MemoryCategory;
  source: 'chat' | 'manual';
  created_at: string;
  updated_at: string;
}

export interface MemoryEvent {
  action: 'saved' | 'updated' | 'deleted';
  memory: Memory;
}

export interface MemoryList {
  enabled: boolean;
  items: Memory[];
}

export interface Health {
  status: 'ok';
  name: string;
  version: string;
  ai_configured: boolean;
  model: string;
  storage: 'sqlite' | 'postgres';
  web_search: boolean;
}

export interface ApiErrorBody {
  error: string;
  message: string;
}
