import { z } from 'zod';
import { toAmount } from '../../common/money';
import { defineTool } from '../tool.types';
import { isoDate } from './schemas';

export const getStats = defineTool({
  name: 'get_stats',
  description:
    'Revenue, order count, average order value and status breakdown for a date range. ' +
    'Revenue only counts paid, shipped and delivered orders.',
  schema: z.object({ from: isoDate, to: isoDate }),
  handler: async (range, ctx) => {
    const { revenueCents, averageOrderValueCents, ...stats } = await ctx.stats.summary(range);
    return {
      ...stats,
      revenue: toAmount(revenueCents),
      averageOrderValue: toAmount(averageOrderValueCents),
      currency: 'EUR',
    };
  },
});
