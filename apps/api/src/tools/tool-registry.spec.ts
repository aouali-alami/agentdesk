import { NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { AuthUser } from '../auth/auth.types';
import { ToolRegistry } from './tool-registry';
import { defineTool, ToolContext } from './tool.types';

const user: AuthUser = { id: 'u1', email: 'user@example.com', role: Role.USER };
const admin: AuthUser = { ...user, id: 'a1', role: Role.ADMIN };
const ctx = { user } as ToolContext;

const echo = defineTool({
  name: 'echo',
  description: 'Echo a message',
  schema: z.object({ message: z.string().min(1), times: z.number().int().default(1) }),
  handler: async ({ message, times }) => message.repeat(times),
});

const adminOnly = defineTool({
  name: 'admin_only',
  description: 'Admin tool',
  schema: z.object({}),
  roles: [Role.ADMIN],
  handler: async () => 'secret',
});

const failing = defineTool({
  name: 'failing',
  description: 'Always fails',
  schema: z.object({ kind: z.enum(['expected', 'unexpected']) }),
  handler: async ({ kind }) => {
    if (kind === 'expected') throw new NotFoundException('Order A-1 not found');
    throw new Error('connection reset');
  },
});

describe('ToolRegistry', () => {
  const registry = new ToolRegistry([echo, adminOnly, failing]);

  it('rejects duplicate tool names', () => {
    expect(() => new ToolRegistry([echo, echo])).toThrow(/Duplicate tool name/);
  });

  it('hides role-restricted tools from users without the role', () => {
    expect(registry.specsFor(user).map((spec) => spec.name)).toEqual(['echo', 'failing']);
    expect(registry.specsFor(admin).map((spec) => spec.name)).toContain('admin_only');
    expect(registry.find('admin_only', user)).toBeUndefined();
    expect(registry.find('admin_only', admin)).toBe(adminOnly);
  });

  it('parses arguments and applies defaults', () => {
    expect(registry.parseArgs(echo, { message: 'hi' })).toEqual({
      ok: true,
      args: { message: 'hi', times: 1 },
    });
  });

  it('returns a readable validation error the model can act on', () => {
    const parsed = registry.parseArgs(echo, { message: '' });
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.error).toMatch(/Invalid arguments for echo — message:/);
  });

  it('executes a tool and measures latency', async () => {
    const outcome = await registry.execute(echo, { message: 'ab', times: 2 }, ctx);
    expect(outcome).toMatchObject({ ok: true, data: 'abab' });
    expect(outcome.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('passes domain errors through but hides unexpected ones', async () => {
    await expect(registry.execute(failing, { kind: 'expected' }, ctx)).resolves.toMatchObject({
      ok: false,
      error: 'Order A-1 not found',
    });

    jest.spyOn(registry['logger'], 'error').mockImplementation(() => undefined);
    await expect(registry.execute(failing, { kind: 'unexpected' }, ctx)).resolves.toMatchObject({
      ok: false,
      error: 'failing failed unexpectedly',
    });
  });
});
