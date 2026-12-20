import { getConnection, requestTimeoutMs } from '@/config';
import type { ApiErrorBody, ChatResponse, Conversation, Health, Memory, MemoryCategory, MemoryList, Message } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Worth offering a "try again" button for. */
  get retryable(): boolean {
    return this.status === null || this.status === 429 || this.status >= 500;
  }
}

function isErrorBody(x: unknown): x is ApiErrorBody {
  return typeof x === 'object' && x !== null && 'message' in x && 'error' in x;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const { apiUrl, appToken } = getConnection();
  const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  if (appToken) headers.Authorization = `Bearer ${appToken}`;

  let res: Response;
  try {
    res = await fetch(`${apiUrl}${path}`, { ...init, headers, signal: controller.signal });
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    throw new ApiError(
      aborted ? 'The request timed out.' : `Can't reach RUSH JR. at ${apiUrl}.`,
      aborted ? 'timeout' : 'network',
      null,
    );
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (isErrorBody(body)) throw new ApiError(body.message, body.error, res.status);
    throw new ApiError(`Server error (${res.status}).`, 'http_error', res.status);
  }
  return body as T;
}

export const api = {
  health: () => request<Health>('/health'),
  chat: (message: string, conversationId?: string | null) =>
    request<ChatResponse>('/api/v1/chat', {
      method: 'POST',
      body: JSON.stringify(conversationId ? { message, conversation_id: conversationId } : { message }),
    }),
  conversations: () => request<Conversation[]>('/api/v1/conversations'),
  messages: (conversationId: string) =>
    request<Message[]>(`/api/v1/conversations/${encodeURIComponent(conversationId)}/messages`),
  deleteConversation: (conversationId: string) =>
    request<void>(`/api/v1/conversations/${encodeURIComponent(conversationId)}`, { method: 'DELETE' }),

  memories: () => request<MemoryList>('/api/v1/memories'),
  addMemory: (content: string, category: MemoryCategory) =>
    request<Memory>('/api/v1/memories', { method: 'POST', body: JSON.stringify({ content, category }) }),
  updateMemory: (id: string, patch: { content?: string; category?: MemoryCategory }) =>
    request<Memory>(`/api/v1/memories/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteMemory: (id: string) => request<void>(`/api/v1/memories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deleteAllMemories: () => request<void>('/api/v1/memories?confirm=true', { method: 'DELETE' }),
  setMemoryEnabled: (enabled: boolean) =>
    request<{ enabled: boolean }>('/api/v1/memories/settings', { method: 'PUT', body: JSON.stringify({ enabled }) }),
};
