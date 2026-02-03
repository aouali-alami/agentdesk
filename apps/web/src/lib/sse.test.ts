import { describe, expect, it } from 'vitest';
import { parseSseBlock, readSse } from './sse';

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const messages = [];
  for await (const message of readSse(stream)) messages.push(message);
  return messages;
}

describe('parseSseBlock', () => {
  it('reads the event name and data', () => {
    expect(parseSseBlock('event: text\ndata: {"delta":"hi"}')).toEqual({
      event: 'text',
      data: '{"delta":"hi"}',
    });
  });

  it('joins multi-line data and defaults the event name', () => {
    expect(parseSseBlock('data: a\ndata: b')).toEqual({ event: 'message', data: 'a\nb' });
  });

  it('ignores comments and empty blocks', () => {
    expect(parseSseBlock(': keep-alive')).toBeNull();
    expect(parseSseBlock('')).toBeNull();
  });
});

describe('readSse', () => {
  it('handles events split across chunks', async () => {
    const messages = await collect(
      streamOf('event: text\nda', 'ta: 1\n\nevent: te', 'xt\ndata: 2\n\n', 'event: done\ndata: 3'),
    );
    expect(messages).toEqual([
      { event: 'text', data: '1' },
      { event: 'text', data: '2' },
      { event: 'done', data: '3' },
    ]);
  });

  it('normalises CRLF line endings', async () => {
    const messages = await collect(streamOf('event: text\r\ndata: 1\r\n\r\n'));
    expect(messages).toEqual([{ event: 'text', data: '1' }]);
  });
});
