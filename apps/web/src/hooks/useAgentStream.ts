import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { chatReducer, initialChatState } from '../chat/chat-reducer';
import { api } from '../lib/api';
import type { StoredMessage } from '../lib/types';
import { conversationKeys } from './useConversations';

interface Options {
  conversationId?: string;
  /** Called when the server creates a conversation for the first message. */
  onConversationCreated?: (id: string) => void;
}

export function useAgentStream({ conversationId, onConversationCreated }: Options) {
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(chatReducer, initialChatState);
  const abortRef = useRef<AbortController | null>(null);
  const conversationRef = useRef(conversationId);
  const onCreatedRef = useRef(onConversationCreated);
  onCreatedRef.current = onConversationCreated;

  const run = useCallback(
    async (path: string, body: object) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      dispatch({ type: 'stream_start' });

      try {
        for await (const event of api.stream(path, body, controller.signal)) {
          if (event.type === 'conversation' && conversationRef.current !== event.conversationId) {
            conversationRef.current = event.conversationId;
            onCreatedRef.current?.(event.conversationId);
          }
          dispatch({ type: 'event', event });
        }
        dispatch({ type: 'stream_end' });
      } catch (error) {
        if (controller.signal.aborted) dispatch({ type: 'stream_end' });
        else {
          const message = error instanceof Error ? error.message : 'Something went wrong';
          dispatch({ type: 'failure', message });
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        void queryClient.invalidateQueries({ queryKey: conversationKeys.list });
      }
    },
    [queryClient],
  );

  const send = useCallback(
    (message: string) => {
      dispatch({ type: 'user_message', text: message });
      return run('/agent/chat', { message, conversationId: conversationRef.current });
    },
    [run],
  );

  const confirm = useCallback(
    (toolCallId: string, approved: boolean) =>
      run('/agent/confirm', { conversationId: conversationRef.current, toolCallId, approved }),
    [run],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const load = useCallback((messages: StoredMessage[]) => dispatch({ type: 'load', messages }), []);

  // Don't leave a request streaming after the chat unmounts.
  useEffect(() => () => abortRef.current?.abort(), []);

  return { ...state, send, confirm, stop, load };
}
