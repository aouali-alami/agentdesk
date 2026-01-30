import { GoogleGenerativeAI } from '@google/generative-ai';
import { GeminiProvider, toGeminiContents, toGeminiSchema } from './gemini.provider';
import { LlmStreamEvent } from './llm.types';

describe('toGeminiSchema', () => {
  it('keeps the supported subset and drops the rest', () => {
    expect(
      toGeminiSchema({
        type: 'object',
        additionalProperties: false,
        properties: {
          email: { type: 'string', format: 'email' },
          placedAt: { type: 'string', format: 'date-time' },
          limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
          tags: { type: 'array', items: { type: 'string', minLength: 1 } },
        },
        required: ['email'],
      }),
    ).toEqual({
      type: 'object',
      properties: {
        email: { type: 'string' },
        placedAt: { type: 'string', format: 'date-time' },
        limit: { type: 'integer' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['email'],
    });
  });
});

describe('toGeminiContents', () => {
  it('maps roles and groups consecutive tool results into one turn', () => {
    const contents = toGeminiContents([
      { role: 'user', content: 'hi' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          { id: 'c1', name: 'get_order', arguments: { id: 'A-1' } },
          { id: 'c2', name: 'get_order', arguments: { id: 'A-2' } },
        ],
      },
      { role: 'tool', toolCallId: 'c1', name: 'get_order', content: '{"id":"A-1"}' },
      { role: 'tool', toolCallId: 'c2', name: 'get_order', content: '"not found"' },
    ]);

    expect(contents).toEqual([
      { role: 'user', parts: [{ text: 'hi' }] },
      {
        role: 'model',
        parts: [
          { functionCall: { name: 'get_order', args: { id: 'A-1' } } },
          { functionCall: { name: 'get_order', args: { id: 'A-2' } } },
        ],
      },
      {
        role: 'function',
        parts: [
          { functionResponse: { name: 'get_order', response: { id: 'A-1' } } },
          { functionResponse: { name: 'get_order', response: { result: 'not found' } } },
        ],
      },
    ]);
  });
});

describe('GeminiProvider', () => {
  it('emits text, tool calls with generated ids, and usage', async () => {
    const generateContentStream = jest.fn().mockResolvedValue({
      stream: (async function* () {
        yield { candidates: [{ content: { parts: [{ text: 'Checking…' }] } }] };
        yield {
          candidates: [
            { content: { parts: [{ functionCall: { name: 'get_stats', args: { from: 'x' } } }] } },
          ],
          usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 8 },
        };
      })(),
    });
    const client = {
      getGenerativeModel: jest.fn().mockReturnValue({ generateContentStream }),
    } as unknown as GoogleGenerativeAI;

    const events: LlmStreamEvent[] = [];
    for await (const event of new GeminiProvider(client, 'gemini-test').stream({
      system: 's',
      messages: [{ role: 'user', content: 'stats?' }],
      tools: [],
    })) {
      events.push(event);
    }

    expect(events[0]).toEqual({ type: 'text', delta: 'Checking…' });
    expect(events[1]).toMatchObject({
      type: 'tool_call',
      call: { id: expect.stringMatching(/^call_/), name: 'get_stats', arguments: { from: 'x' } },
    });
    expect(events[2]).toEqual({ type: 'done', usage: { inputTokens: 40, outputTokens: 8 } });
  });
});
