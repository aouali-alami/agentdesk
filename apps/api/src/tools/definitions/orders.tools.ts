import { OrderStatus, Role } from '@prisma/client';
import { z } from 'zod';
import { toAmount } from '../../common/money';
import { defineTool } from '../tool.types';
import { isoDate, orderId } from './schemas';

export const searchOrders = defineTool({
  name: 'search_orders',
  description:
    'Search orders by status, date range, customer email or minimum total. ' +
    'Returns the newest orders first. Use this before acting on "which orders..." questions.',
  schema: z.object({
    status: z.nativeEnum(OrderStatus).optional(),
    from: isoDate.optional().describe('Only orders placed on or after this date'),
    to: isoDate.optional().describe('Only orders placed on or before this date'),
    customerEmail: z.string().email().optional(),
    minTotal: z.number().positive().optional().describe('Minimum order total in EUR'),
    limit: z.number().int().min(1).max(50).default(20),
  }),
  handler: async ({ minTotal, ...query }, ctx) => {
    const orders = await ctx.orders.search({
      ...query,
      minTotalCents: minTotal ? Math.round(minTotal * 100) : undefined,
    });
    return {
      count: orders.length,
      orders: orders.map((order) => ({
        id: order.id,
        status: order.status,
        total: toAmount(order.totalCents),
        currency: order.currency,
        placedAt: order.placedAt.toISOString(),
        customer: order.customer,
      })),
    };
  },
});

export const getOrder = defineTool({
  name: 'get_order',
  description: 'Fetch a single order with its line items, customer and linked tickets.',
  schema: z.object({ id: orderId }),
  handler: async ({ id }, ctx) => {
    const order = await ctx.orders.findOne(id);
    return {
      id: order.id,
      status: order.status,
      total: toAmount(order.totalCents),
      currency: order.currency,
      placedAt: order.placedAt.toISOString(),
      customer: order.customer,
      items: order.items.map((item) => ({
        sku: item.sku,
        name: item.name,
        quantity: item.quantity,
        unitPrice: toAmount(item.unitPriceCents),
      })),
      tickets: order.tickets,
    };
  },
});

export const refundOrder = defineTool({
  name: 'refund_order',
  description: 'Refund a paid, shipped or delivered order. Admins only.',
  schema: z.object({
    id: orderId,
    reason: z.string().min(3).max(500).describe('Short justification, stored for audit'),
  }),
  requiresConfirmation: true,
  roles: [Role.ADMIN],
  handler: async ({ id, reason }, ctx) => {
    const order = await ctx.orders.refund(id);
    return { id: order.id, status: order.status, refunded: toAmount(order.totalCents), reason };
  },
});
