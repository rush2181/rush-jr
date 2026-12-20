import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, api } from '@/api/client';
import type { ChatResponse, Message, MemoryEvent } from '@/api/types';

export type ChatStatus = 'idle' | 'loading-history' | 'sending';

export interface ChatState {
  messages: Message[];
  conversationId: string | null;
  status: ChatStatus;
  error: ApiError | null;
  /** Text of the message that failed, so it can be retried. */
  failedText: string | null;
  /** Memory changes made while producing a reply, keyed by the reply's message id. */
  memoryEvents: Record<string, MemoryEvent[]>;
}

function toApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError('Something went wrong.', 'unknown', null);
}

export function useChat(initialConversationId?: string | null) {
  const [state, setState] = useState<ChatState>({
    messages: [],
    conversationId: initialConversationId ?? null,
    status: initialConversationId ? 'loading-history' : 'idle',
    error: null,
    failedText: null,
    memoryEvents: {},
  });
  const busy = useRef(false);
  const convRef = useRef<string | null>(initialConversationId ?? null);

  useEffect(() => {
    if (!initialConversationId) return;
    let cancelled = false;
    api
      .messages(initialConversationId)
      .then((messages) => !cancelled && setState((s) => ({ ...s, messages, status: 'idle' })))
      .catch((e) => !cancelled && setState((s) => ({ ...s, status: 'idle', error: toApiError(e) })));
    return () => {
      cancelled = true;
    };
  }, [initialConversationId]);

  const send = useCallback(async (raw: string): Promise<ChatResponse | null> => {
    const text = raw.trim();
    if (!text || busy.current) return null;
    busy.current = true;

    // Optimistic bubble; replaced by the stored message on success.
    const tempId = `pending-${Date.now()}`;
    const pending: Message = { id: tempId, role: 'user', content: text, created_at: new Date().toISOString() };
    setState((s) => ({ ...s, messages: [...s.messages, pending], status: 'sending', error: null, failedText: null }));

    try {
      const res = await api.chat(text, convRef.current);
      convRef.current = res.conversation.id;
      setState((s) => ({
        ...s,
        conversationId: res.conversation.id,
        status: 'idle',
        messages: [...s.messages.filter((m) => m.id !== tempId), res.user_message, res.reply],
        memoryEvents: res.memory_events?.length ? { ...s.memoryEvents, [res.reply.id]: res.memory_events } : s.memoryEvents,
      }));
      return res;
    } catch (e) {
      setState((s) => ({
        ...s,
        status: 'idle',
        error: toApiError(e),
        failedText: text,
        messages: s.messages.filter((m) => m.id !== tempId),
      }));
      return null;
    } finally {
      busy.current = false;
    }
  }, []);

  const retry = useCallback(() => {
    if (state.failedText) void send(state.failedText);
  }, [send, state.failedText]);

  const dismissError = useCallback(() => setState((s) => ({ ...s, error: null })), []);

  return { ...state, send, retry, dismissError };
}
