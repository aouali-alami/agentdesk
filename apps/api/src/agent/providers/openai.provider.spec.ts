import OpenAI from 'openai';
import { LlmStreamEvent } from './llm.types';
import { OpenAiProvider, toOpenAiMessage } from './openai.provider';

async function collect(events: AsyncIterable<LlmStreamEvent>) {
  const result: LlmStreamEvent[] = [];
  for await (const event of events) result.push(event);
  return result;
}

function clientStreaming(chunks: object[]) {
  const create = jest.fn().mockResolvedValue(
    (async function* () {
      yield* chunks;
    })(),
  );
  return { client: { chat: { completions: { create } } } as unknown as OpenAI, create };
}

describe('OpenAiProvider', () => {
  it('streams text deltas and reports usage', async () => {
    const { client } = clientStreaming([
      { choices: [{ delta: { content: 'Hel' } }] },
      { choices: [{ delta: { content: 'lo' } }] },
      { choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } },
    ]);

    const events = await collect(
      new OpenAiProvider(client, 'gpt-test').stream({ system: 's', messages: [], tools: [] }),
    );

    expect(events).toEqual([
      { type: 'text', delta: 'Hel' },
      { type: 'text', delta: 'lo' },
      { type: 'done', usage: { inputTokens: 12, outputTokens: 3 } },
    ]);
  });

  it('assembles tool calls from streamed fragments', async () => {
    const { client } = clientStreaming([
      {
        choices: [
          {
            delta: {
              tool_calls: [
                { index: 0, id: 'call_1', function: { name: 'search_orders', arguments: '' } },
              ],
            },
          },
        ],
      },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"sta' } }] } }] },
      {
        choices: [
          { delta: { tool_calls: [{ index: 0, function: { arguments: 'tus":"UNPAID"}' } }] } },
        ],
      },
      {
        choices: [
          {
            delta: {
              tool_calls: [
                { index: 1, id: 'call_2', function: { name: 'get_stats', arguments: '{' } },
              ],
            },
          },
        ],
      },
    ]);

    const events = await collect(
      new OpenAiProvider(client, 'gpt-test').stream({ system: 's', messages: [], tools: [] }),
    );

    expect(events.filter((event) => event.type === 'tool_call')).toEqual([
      {
        type: 'tool_call',
        call: { id: 'call_1', name: 'search_orders', arguments: { status: 'UNPAID' } },
      },
      // invalid JSON is passed through raw so validation can report it to the model
      { type: 'tool_call', call: { id: 'call_2', name: 'get_stats', arguments: '{' } },
    ]);
  });

  it('sends the system prompt, history and tool specs', async () => {
    const { client, create } = clientStreaming([]);
    const tools = [{ name: 'get_order', description: 'd', parameters: { type: 'object' } }];

    await collect(
      new OpenAiProvider(client, 'gpt-test').stream({
        system: 'be helpful',
        messages: [{ role: 'user', content: 'hi' }],
        tools,
      }),
    );

    expect(create.mock.calls[0][0]).toMatchObject({
      model: 'gpt-test',
      stream: true,
      messages: [
        { role: 'system', content: 'be helpful' },
        { role: 'user', content: 'hi' },
      ],
      tools: [{ type: 'function', function: tools[0] }],
    });
  });
});

describe('toOpenAiMessage', () => {
  it('serialises assistant tool calls and tool results', () => {
    expect(
      toOpenAiMessage({
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c1', name: 'get_order', arguments: { id: 'A-1' } }],
      }),
    ).toEqual({
      role: 'assistant',
      content: null,
      tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'get_order', arguments: '{"id":"A-1"}' } },
      ],
    });

    expect(
      toOpenAiMessage({ role: 'tool', toolCallId: 'c1', name: 'get_order', content: '{}' }),
    ).toEqual({ role: 'tool', tool_call_id: 'c1', content: '{}' });
  });
});
