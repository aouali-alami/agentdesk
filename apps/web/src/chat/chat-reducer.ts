import type { AgentEvent, StoredMessage, ToolStatus } from '../lib/types';

export type ToolItemStatus = 'RUNNING' | ToolStatus;

export type ChatItem =
  | { kind: 'user'; id: string; text: string }
  | { kind: 'assistant'; id: string; text: string; streaming: boolean }
  | {
      kind: 'tool';
      id: string;
      name: string;
      args: unknown;
      status: ToolItemStatus;
      result?: unknown;
      latencyMs?: number;
    }
  | { kind: 'error'; id: string; text: string };

export interface ChatState {
  items: ChatItem[];
  streaming: boolean;
}

export type ChatAction =
  | { type: 'load'; messages: StoredMessage[] }
  | { type: 'user_message'; text: string }
  | { type: 'stream_start' }
  | { type: 'stream_end' }
  | { type: 'event'; event: AgentEvent }
  | { type: 'failure'; message: string };

export const initialChatState: ChatState = { items: [], streaming: false };

let localId = 0;
const nextId = (prefix: string) => `${prefix}-${++localId}`;

/** Converts persisted messages into the items the chat renders. */
export function itemsFromMessages(messages: StoredMessage[]): ChatItem[] {
  const items: ChatItem[] = [];
  for (const message of messages) {
    if (message.role === 'USER') {
      items.push({ kind: 'user', id: message.id, text: message.content ?? '' });
    } else if (message.role === 'ASSISTANT') {
      // Assistant turns that only requested tools have no text worth a bubble.
      if (message.content) {
        items.push({ kind: 'assistant', id: message.id, text: message.content, streaming: false });
      }
    } else {
      items.push({
        kind: 'tool',
        id: message.toolCallId ?? message.id,
        name: message.toolName ?? 'unknown',
        args: message.toolArgs,
        status: message.toolStatus ?? 'SUCCESS',
        result: message.toolResult ?? undefined,
      });
    }
  }
  return items;
}

function stopStreamingText(items: ChatItem[]): ChatItem[] {
  return items.map((item) =>
    item.kind === 'assistant' && item.streaming ? { ...item, streaming: false } : item,
  );
}

function updateTool(
  items: ChatItem[],
  id: string,
  patch: Partial<Extract<ChatItem, { kind: 'tool' }>>,
): ChatItem[] {
  return items.map((item) =>
    item.kind === 'tool' && item.id === id ? { ...item, ...patch } : item,
  );
}

function applyEvent(items: ChatItem[], event: AgentEvent): ChatItem[] {
  switch (event.type) {
    case 'text': {
      const last = items.at(-1);
      if (last?.kind === 'assistant' && last.streaming) {
        return [...items.slice(0, -1), { ...last, text: last.text + event.delta }];
      }
      return [...items, { kind: 'assistant', id: nextId('a'), text: event.delta, streaming: true }];
    }
    case 'tool_call':
      return [
        ...stopStreamingText(items),
        { kind: 'tool', id: event.id, name: event.name, args: event.arguments, status: 'RUNNING' },
      ];
    case 'confirmation_required':
      return updateTool(items, event.id, { status: 'PENDING' });
    case 'tool_result':
      return updateTool(items, event.id, {
        status: event.status,
        result: event.result,
        latencyMs: event.latencyMs,
      });
    case 'done':
      return stopStreamingText(items);
    case 'error':
      return [...stopStreamingText(items), { kind: 'error', id: nextId('e'), text: event.message }];
    case 'conversation':
      return items;
  }
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'load':
      return { ...state, items: itemsFromMessages(action.messages) };
    case 'user_message':
      return {
        ...state,
        items: [...state.items, { kind: 'user', id: nextId('u'), text: action.text }],
      };
    case 'stream_start':
      return { ...state, streaming: true };
    case 'stream_end':
      return { streaming: false, items: stopStreamingText(state.items) };
    case 'event':
      return { ...state, items: applyEvent(state.items, action.event) };
    case 'failure':
      return {
        streaming: false,
        items: [
          ...stopStreamingText(state.items),
          { kind: 'error', id: nextId('e'), text: action.message },
        ],
      };
  }
}

export function pendingConfirmation(items: ChatItem[]) {
  return items.find(
    (item): item is Extract<ChatItem, { kind: 'tool' }> =>
      item.kind === 'tool' && item.status === 'PENDING',
  );
}
