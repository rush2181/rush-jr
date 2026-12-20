import { config } from '@/config';
import type { ApiErrorBody, ChatResponse, Conversation, Health, Message } from './types';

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
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  if (config.appToken) headers.Authorization = `Bearer ${config.appToken}`;

  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, { ...init, headers, signal: controller.signal });
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    throw new ApiError(
      aborted ? 'The request timed out.' : `Can't reach RUSH JR. at ${config.apiUrl}.`,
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
};
