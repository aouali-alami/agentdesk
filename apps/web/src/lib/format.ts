const TOOL_LABELS: Record<string, string> = {
  search_orders: 'Search orders',
  get_order: 'Get order',
  get_customer: 'Look up customer',
  create_ticket: 'Create ticket',
  update_ticket: 'Update ticket',
  get_stats: 'Get stats',
  refund_order: 'Refund order',
};

export function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/** Compact one-line preview of tool arguments: status: "UNPAID", from: "2026-02-10" */
export function formatArgs(args: unknown, maxLength = 80): string {
  if (!args || typeof args !== 'object') return args === undefined ? '' : JSON.stringify(args);
  const text = Object.entries(args as Record<string, unknown>)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join(', ');
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}
