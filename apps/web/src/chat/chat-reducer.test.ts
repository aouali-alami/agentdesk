import { describe, expect, it } from 'vitest';
import type { AgentEvent, StoredMessage } from '../lib/types';
import {
  chatReducer,
  initialChatState,
  itemsFromMessages,
  pendingConfirmation,
  type ChatState,
} from './chat-reducer';

const play = (state: ChatState, ...events: AgentEvent[]) =>
  events.reduce((current, event) => chatReducer(current, { type: 'event', event }), state);

describe('chatReducer', () => {
  it('accumulates streamed text into a single assistant bubble', () => {
    const state = play(
      initialChatState,
      { type: 'text', delta: 'There are ' },
      { type: 'text', delta: '3 unpaid orders.' },
    );
    expect(state.items).toEqual([
      expect.objectContaining({
        kind: 'assistant',
        text: 'There are 3 unpaid orders.',
        streaming: true,
      }),
    ]);
  });

  it('tracks a tool call from running to its result', () => {
    const state = play(
      initialChatState,
      { type: 'text', delta: 'Let me check.' },
      { type: 'tool_call', id: 't1', name: 'search_orders', arguments: { status: 'UNPAID' } },
      {
        type: 'tool_result',
        id: 't1',
        name: 'search_orders',
        status: 'SUCCESS',
        result: { count: 3 },
        latencyMs: 12,
      },
      { type: 'text', delta: 'Found 3.' },
    );

    expect(state.items.map((item) => item.kind)).toEqual(['assistant', 'tool', 'assistant']);
    expect(state.items[0]).toMatchObject({ streaming: false });
    expect(state.items[1]).toMatchObject({
      status: 'SUCCESS',
      result: { count: 3 },
      latencyMs: 12,
    });
  });

  it('marks tools that need confirmation as pending', () => {
    const state = play(
      initialChatState,
      { type: 'tool_call', id: 't1', name: 'create_ticket', arguments: {} },
      { type: 'confirmation_required', id: 't1', name: 'create_ticket', arguments: {} },
    );
    expect(pendingConfirmation(state.items)).toMatchObject({ id: 't1', name: 'create_ticket' });
  });

  it('shows failures as error items and stops streaming', () => {
    const streaming = chatReducer(initialChatState, { type: 'stream_start' });
    const state = chatReducer(streaming, { type: 'failure', message: 'Too many requests' });
    expect(state.streaming).toBe(false);
    expect(state.items.at(-1)).toMatchObject({ kind: 'error', text: 'Too many requests' });
  });
});

describe('itemsFromMessages', () => {
  const base = {
    content: null,
    toolCallId: null,
    toolName: null,
    toolArgs: null,
    toolResult: null,
    toolStatus: null,
    createdAt: '2026-01-20T10:00:00Z',
  };

  it('skips assistant turns without text and keeps tool steps', () => {
    const messages: StoredMessage[] = [
      { ...base, id: 'm1', role: 'USER', content: 'hi' },
      { ...base, id: 'm2', role: 'ASSISTANT', content: '' },
      {
        ...base,
        id: 'm3',
        role: 'TOOL',
        toolCallId: 't1',
        toolName: 'get_order',
        toolArgs: { id: 'A-1' },
        toolStatus: 'PENDING',
      },
    ];

    expect(itemsFromMessages(messages)).toEqual([
      { kind: 'user', id: 'm1', text: 'hi' },
      {
        kind: 'tool',
        id: 't1',
        name: 'get_order',
        args: { id: 'A-1' },
        status: 'PENDING',
        result: undefined,
      },
    ]);
  });
});
