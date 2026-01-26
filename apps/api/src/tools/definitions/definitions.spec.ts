import { Role } from '@prisma/client';
import { ToolRegistry } from '../tool-registry';
import { ALL_TOOLS } from '.';

describe('built-in tools', () => {
  const registry = new ToolRegistry(ALL_TOOLS);
  const admin = { id: 'a1', email: 'admin@example.com', role: Role.ADMIN };

  it.each(ALL_TOOLS.map((tool) => [tool.name, tool]))(
    '%s exposes an object schema with a description',
    (_name, tool) => {
      const spec = registry.specsFor(admin).find((s) => s.name === tool.name)!;
      expect(spec.name).toMatch(/^[a-z][a-z_]+$/);
      expect(spec.description.length).toBeGreaterThan(10);
      expect(spec.parameters.type).toBe('object');
    },
  );

  it('requires confirmation for every tool that writes data', () => {
    const writes = ['create_ticket', 'update_ticket', 'refund_order'];
    for (const name of writes) {
      expect(registry.find(name, admin)?.requiresConfirmation).toBe(true);
    }
  });

  it('turns ISO date strings into Date objects', () => {
    const tool = registry.find('search_orders', admin)!;
    const parsed = registry.parseArgs(tool, { status: 'UNPAID', from: '2026-02-10' });
    expect(parsed).toMatchObject({ ok: true, args: { status: 'UNPAID', limit: 20 } });
    expect(parsed.ok && (parsed.args as { from: Date }).from).toBeInstanceOf(Date);
  });

  it('rejects malformed order ids', () => {
    const tool = registry.find('get_order', admin)!;
    expect(registry.parseArgs(tool, { id: '1042' }).ok).toBe(false);
  });
});
