import { AnyToolDefinition } from '../tool.types';
import { getCustomer } from './customers.tools';
import { getOrder, refundOrder, searchOrders } from './orders.tools';
import { getStats } from './stats.tools';
import { createTicket, updateTicket } from './tickets.tools';

export const ALL_TOOLS: AnyToolDefinition[] = [
  searchOrders,
  getOrder,
  getCustomer,
  createTicket,
  updateTicket,
  getStats,
  refundOrder,
];
