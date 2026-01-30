import { Role } from '@prisma/client';
import { z } from 'zod';
import { AuthUser } from '../auth/auth.types';
import { ToolContextFactory } from '../tools/tool-context.factory';
import { ToolRegistry } from '../tools/tool-registry';
import { defineTool, ToolContext } from '../tools/tool.types';
import { AgentLoop, DECLINED_RESULT, STEP_LIMIT_MESSAGE } from './agent-loop';
import { AgentEvent } from './agent.types';
import { ScriptedLlmProvider } from './providers/scripted.provider';
import { InMemoryConversations } from './testing/in-memory-conversations';

const user: AuthUser = { id: 'u1', email: 'demo@agentdesk.dev', role: Role.USER };
const CONVERSATION = 'c1';

const lookupOrder = defineTool({
  name: 'get_order',
  description: 'Fetch an order',
  schema: z.object({ id: z.string() }),
  handler: async ({ id }) => ({ id, total: 2340 }),
});

const createTicket = defineTool({
  name: 'create_ticket',
  description: 'Open a ticket',
  schema: z.object({ subject: z.string() }),
  requiresConfirmation: true,
  handler: jest.fn(async ({ subject }: { subject: string }) => ({ id: 87, subject })),
});

async function collect(events: AsyncIterable<AgentEvent>): Promise<AgentEvent[]> {
  const result: AgentEvent[] = [];
  for await (const event of events) result.push(event);
  return result;
}

const call = (id: string, name: string, args: unknown) => ({ id, name, arguments: args });

describe('AgentLoop', () => {
  let llm: ScriptedLlmProvider;
  let conversations: InMemoryConversations;
  let loop: AgentLoop;

  beforeEach(() => {
    jest.clearAllMocks();
    llm = new ScriptedLlmProvider();
    conversations = new InMemoryConversations();
    const contexts = { create: (u: AuthUser) => ({ user: u }) as ToolContext };
    loop = new AgentLoop(
      llm,
      { maxSteps: 3 },
      new ToolRegistry([lookupOrder, createTicket]),
      contexts as ToolContextFactory,
      conversations.asService(),
    );
    void conversations.addUserMessage(CONVERSATION, 'How much was order A-1042?');
  });

  it('answers directly when the model needs no tools', async () => {
    llm.script({ text: 'Hello there!' });

    const events = await collect(loop.run(user, CONVERSATION));

    expect(
      events.filter((e) => e.type === 'text').map((e) => e.type === 'text' && e.delta),
    ).toEqual(['Hello ', 'there!']);
    expect(events.at(-1)).toMatchObject({ type: 'done', status: 'completed' });
  });

  it('runs a tool, feeds the result back and returns the final answer', async () => {
    llm.script(
      { toolCalls: [call('t1', 'get_order', { id: 'A-1042' })] },
      { text: 'Order A-1042 was €2,340.00.' },
    );

    const events = await collect(loop.run(user, CONVERSATION));

    expect(events.map((e) => e.type)).toEqual([
      'tool_call',
      'tool_result',
      ...Array(4).fill('text'),
      'done',
    ]);
    expect(events[1]).toMatchObject({ status: 'SUCCESS', result: { id: 'A-1042', total: 2340 } });

    // the second model call sees the tool result
    const secondRequest = llm.requests[1].messages;
    expect(secondRequest.at(-1)).toEqual({
      role: 'tool',
      toolCallId: 't1',
      name: 'get_order',
      content: '{"id":"A-1042","total":2340}',
    });
    expect(events.at(-1)).toMatchObject({ usage: { inputTokens: 200, outputTokens: 40 } });
  });

  it('reports invalid arguments to the model instead of failing', async () => {
    llm.script(
      { toolCalls: [call('t1', 'get_order', { id: 42 })] },
      { toolCalls: [call('t2', 'get_order', { id: 'A-42' })] },
      { text: 'Done.' },
    );

    const events = await collect(loop.run(user, CONVERSATION));
    const results = events.filter((e) => e.type === 'tool_result');

    expect(results[0]).toMatchObject({
      status: 'ERROR',
      result: { error: expect.stringMatching(/id/) },
    });
    expect(results[1]).toMatchObject({ status: 'SUCCESS' });
  });

  it('treats unknown tools as errors', async () => {
    llm.script({ toolCalls: [call('t1', 'drop_database', {})] }, { text: 'Sorry.' });

    const events = await collect(loop.run(user, CONVERSATION));

    expect(events.find((e) => e.type === 'tool_result')).toMatchObject({
      status: 'ERROR',
      result: { error: 'Unknown tool "drop_database"' },
    });
  });

  describe('confirmation', () => {
    beforeEach(() => {
      llm.script({
        text: 'Opening a ticket.',
        toolCalls: [call('t1', 'create_ticket', { subject: 'Unpaid order A-1042' })],
      });
    });

    it('pauses before running a tool that needs confirmation', async () => {
      const events = await collect(loop.run(user, CONVERSATION));

      expect(events.slice(-2)).toEqual([
        {
          type: 'confirmation_required',
          id: 't1',
          name: 'create_ticket',
          arguments: { subject: 'Unpaid order A-1042' },
        },
        expect.objectContaining({ type: 'done', status: 'awaiting_confirmation' }),
      ]);
      expect(createTicket.handler).not.toHaveBeenCalled();
      expect(await conversations.pendingToolCalls(CONVERSATION)).toHaveLength(1);
    });

    it('runs the tool once approved and continues the conversation', async () => {
      await collect(loop.run(user, CONVERSATION));
      llm.script({ text: 'Ticket #87 is open.' });

      const events = await collect(
        loop.resume(user, CONVERSATION, { toolCallId: 't1', approved: true }),
      );

      expect(events[0]).toMatchObject({
        type: 'tool_result',
        status: 'SUCCESS',
        result: { id: 87 },
      });
      expect(events.at(-1)).toMatchObject({ type: 'done', status: 'completed' });
      expect(createTicket.handler).toHaveBeenCalledTimes(1);
    });

    it('tells the model when the user declines', async () => {
      await collect(loop.run(user, CONVERSATION));
      llm.script({ text: 'Okay, I will not open it.' });

      const events = await collect(
        loop.resume(user, CONVERSATION, { toolCallId: 't1', approved: false }),
      );

      expect(events[0]).toMatchObject({ status: 'DECLINED', result: DECLINED_RESULT });
      expect(createTicket.handler).not.toHaveBeenCalled();
      expect(llm.requests[0].messages.at(-1)).toMatchObject({
        role: 'tool',
        content: JSON.stringify(DECLINED_RESULT),
      });
    });

    it('declines pending calls when the user moves on', async () => {
      await collect(loop.run(user, CONVERSATION));

      await loop.declinePending(CONVERSATION);

      expect(await conversations.pendingToolCalls(CONVERSATION)).toHaveLength(0);
    });

    it('rejects a decision for an unknown tool call', async () => {
      await expect(
        collect(loop.resume(user, CONVERSATION, { toolCallId: 'nope', approved: true })),
      ).rejects.toThrow(/No pending tool call/);
    });
  });

  it('stops once the tool call budget is spent', async () => {
    llm.script(
      {
        toolCalls: [call('t1', 'get_order', { id: 'A-1' }), call('t2', 'get_order', { id: 'A-2' })],
      },
      {
        toolCalls: [call('t3', 'get_order', { id: 'A-3' }), call('t4', 'get_order', { id: 'A-4' })],
      },
    );

    const events = await collect(loop.run(user, CONVERSATION));

    expect(events.filter((e) => e.type === 'tool_result')).toHaveLength(2);
    expect(events.at(-2)).toEqual({ type: 'text', delta: STEP_LIMIT_MESSAGE });
    expect(events.at(-1)).toMatchObject({ type: 'done', status: 'max_steps' });

    // skipped calls still get a result so the stored history stays valid
    const skipped = conversations.rows.filter(
      (row) => row.toolCallId === 't3' || row.toolCallId === 't4',
    );
    expect(skipped.map((row) => row.toolStatus)).toEqual(['ERROR', 'ERROR']);
  });
});
