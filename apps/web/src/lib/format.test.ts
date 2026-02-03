import { describe, expect, it } from 'vitest';
import { formatArgs, timeAgo, toolLabel } from './format';

describe('format', () => {
  it('labels known and unknown tools', () => {
    expect(toolLabel('search_orders')).toBe('Search orders');
    expect(toolLabel('send_email')).toBe('Send email');
  });

  it('summarises arguments on one line', () => {
    expect(formatArgs({ status: 'UNPAID', limit: 5 })).toBe('status: "UNPAID", limit: 5');
    expect(formatArgs({ subject: 'x'.repeat(200) }, 20)).toHaveLength(20);
  });

  it('formats relative times', () => {
    const now = Date.parse('2026-01-20T12:00:00Z');
    expect(timeAgo('2026-01-20T11:59:50Z', now)).toBe('just now');
    expect(timeAgo('2026-01-20T11:00:00Z', now)).toBe('1 hour ago');
    expect(timeAgo('2026-09-28T12:00:00Z', now)).toBe('yesterday');
  });
});
