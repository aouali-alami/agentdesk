import { z } from 'zod';
import { toAmount } from '../../common/money';
import { defineTool } from '../tool.types';

export const getCustomer = defineTool({
  name: 'get_customer',
  description: 'Look up a customer by email or ID, including lifetime value and recent orders.',
  schema: z
    .object({
      email: z.string().email().optional(),
      id: z.string().optional(),
    })
    .refine((args) => args.email || args.id, 'Provide an email or an id'),
  handler: async (args, ctx) => {
    const { lifetimeValueCents, recentOrders, ...customer } = await ctx.customers.find(args);
    return {
      ...customer,
      lifetimeValue: toAmount(lifetimeValueCents),
      recentOrders: recentOrders.map(({ totalCents, ...order }) => ({
        ...order,
        total: toAmount(totalCents),
      })),
    };
  },
});
