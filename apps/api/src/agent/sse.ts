import { HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { AgentEvent } from './agent.types';

const logger = new Logger('SSE');

/** Aborts when the client goes away, so we stop paying for tokens nobody will read. */
export function abortOnDisconnect(res: Response): AbortController {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  return controller;
}

export async function streamEvents(
  res: Response,
  events: AsyncIterable<AgentEvent>,
  signal: AbortSignal,
): Promise<void> {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // disable proxy buffering (nginx)
  res.flushHeaders();

  const send = (event: AgentEvent) =>
    res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);

  try {
    for await (const event of events) send(event);
  } catch (error) {
    if (!signal.aborted) {
      logger.error('Agent run failed', error instanceof Error ? error.stack : error);
      send({
        type: 'error',
        message:
          error instanceof HttpException
            ? error.message
            : 'The assistant ran into a problem. Please try again.',
      });
    }
  } finally {
    res.end();
  }
}
