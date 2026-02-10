import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { LLM_PROVIDER } from '../src/agent/providers/llm.types';
import { ScriptedLlmProvider } from '../src/agent/providers/scripted.provider';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, login, loginAsDemo, parseSse } from './helpers';

type Event = { type: string; [key: string]: unknown };

describe('Agent (e2e)', () => {
  const llm = new ScriptedLlmProvider();
  const startedAt = new Date();
  let app: INestApplication;
  let token: string;

  beforeAll(async () => {
    app = await createTestApp((builder) => builder.overrideProvider(LLM_PROVIDER).useValue(llm));
    token = await loginAsDemo(app);
  });

  afterAll(async () => {
    // Keep the demo account's history clean when the suite runs against a dev database.
    const prisma = app.get(PrismaService);
    const created = { createdAt: { gte: startedAt } };
    await prisma.conversation.deleteMany({ where: created });
    await prisma.agentRun.deleteMany({ where: created });
    await app.close();
  });

  const post = (path: string, body: object) =>
    request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(200)
      .expect('Content-Type', /text\/event-stream/)
      .then((res) => parseSse<Event>(res.text));

  it('streams a tool-backed answer and stores the conversation', async () => {
    llm.script(
      {
        toolCalls: [{ id: 'c1', name: 'search_orders', arguments: { status: 'UNPAID', limit: 3 } }],
      },
      { text: 'There are 3 unpaid orders.' },
    );

    const events = await post('/api/agent/chat', { message: 'Which orders are unpaid?' });

    const [conversation] = events;
    expect(conversation).toMatchObject({ type: 'conversation', title: 'Which orders are unpaid?' });

    const result = events.find((event) => event.type === 'tool_result')!;
    expect(result).toMatchObject({ status: 'SUCCESS', result: { count: 3 } });
    expect(events.at(-1)).toMatchObject({ type: 'done', status: 'completed' });

    const stored = await request(app.getHttpServer())
      .get(`/api/conversations/${conversation.conversationId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(stored.body.messages.map((m: { role: string }) => m.role)).toEqual([
      'USER',
      'ASSISTANT',
      'TOOL',
      'ASSISTANT',
    ]);
  });

  it('waits for confirmation before creating a ticket', async () => {
    const prisma = app.get(PrismaService);
    const ticketsBefore = await prisma.ticket.count();

    llm.script({
      toolCalls: [
        {
          id: 'c2',
          name: 'create_ticket',
          arguments: { subject: 'Follow up on A-1001', orderId: 'A-1001', priority: 'HIGH' },
        },
      ],
    });
    const first = await post('/api/agent/chat', { message: 'Open a ticket for A-1001' });
    const conversationId = first[0].conversationId as string;

    expect(first.at(-2)).toMatchObject({ type: 'confirmation_required', name: 'create_ticket' });
    expect(await prisma.ticket.count()).toBe(ticketsBefore);

    llm.script({ text: 'Ticket opened.' });
    const second = await post('/api/agent/confirm', {
      conversationId,
      toolCallId: 'c2',
      approved: true,
    });

    expect(second[0]).toMatchObject({ type: 'tool_result', status: 'SUCCESS' });
    expect(second.at(-1)).toMatchObject({ type: 'done', status: 'completed' });
    expect(await prisma.ticket.count()).toBe(ticketsBefore + 1);
  });

  it('hides admin-only tools from regular users', async () => {
    llm.script({ text: 'ok' });
    await post('/api/agent/chat', { message: 'hello' });

    const toolNames = llm.requests[0].tools.map((tool) => tool.name);
    expect(toolNames).toContain('search_orders');
    expect(toolNames).not.toContain('refund_order');
  });

  it("returns 404 for someone else's conversation", () => {
    return request(app.getHttpServer())
      .post('/api/agent/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'hi', conversationId: 'does-not-exist' })
      .expect(404);
  });

  it('records runs, tool calls and usage for admins to inspect', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/runs').set('Authorization', `Bearer ${token}`).expect(403);

    const adminToken = await login(app, 'admin');
    const runs = await request(server)
      .get('/api/runs')
      .query({ limit: 10 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const chatRun = runs.body.find(
      (run: { input: string }) => run.input === 'Which orders are unpaid?',
    );
    expect(chatRun).toMatchObject({
      status: 'COMPLETED',
      provider: 'scripted',
      inputTokens: 200,
      outputTokens: 40,
      toolCalls: [{ name: 'search_orders', status: 'SUCCESS' }],
    });

    const stats = await request(server)
      .get('/api/runs/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(stats.body.runs).toBeGreaterThanOrEqual(4);
    expect(stats.body.tools).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'create_ticket' })]),
    );
  });
});
