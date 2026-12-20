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
}

export interface Health {
  status: 'ok';
  name: string;
  version: string;
  ai_configured: boolean;
  model: string;
}

export interface ApiErrorBody {
  error: string;
  message: string;
}
