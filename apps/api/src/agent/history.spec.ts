import { InMemoryConversations } from './testing/in-memory-conversations';
import { MAX_TOOL_RESULT_CHARS, serializeToolResult, toChatHistory } from './history';

describe('toChatHistory', () => {
  it('rebuilds the conversation and skips pending tool calls', async () => {
    const store = new InMemoryConversations();
    await store.addUserMessage('c', 'hi');
    await store.addAssistantMessage('c', '', [{ id: 't1', name: 'get_order', arguments: {} }]);
    await store.addToolMessage('c', {
      toolCallId: 't1',
      toolName: 'get_order',
      toolArgs: {},
      toolStatus: 'SUCCESS',
      toolResult: { id: 'A-1' },
    });
    await store.addToolMessage('c', {
      toolCallId: 't2',
      toolName: 'create_ticket',
      toolArgs: {},
      toolStatus: 'PENDING',
    });

    expect(toChatHistory(await store.messages('c'))).toEqual([
      { role: 'user', content: 'hi' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 't1', name: 'get_order', arguments: {} }],
      },
      { role: 'tool', toolCallId: 't1', name: 'get_order', content: '{"id":"A-1"}' },
    ]);
  });
});

describe('serializeToolResult', () => {
  it('truncates very large results', () => {
    const result = serializeToolResult({ blob: 'x'.repeat(MAX_TOOL_RESULT_CHARS * 2) });
    expect(result.length).toBeLessThan(MAX_TOOL_RESULT_CHARS + 50);
    expect(result).toMatch(/\[truncated \d+ chars]$/);
  });
});
