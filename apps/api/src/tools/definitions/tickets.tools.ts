import { TicketPriority, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { defineTool } from '../tool.types';
import { orderId } from './schemas';

export const createTicket = defineTool({
  name: 'create_ticket',
  description: 'Open a support ticket, optionally linked to an order.',
  schema: z.object({
    subject: z.string().min(3).max(200),
    description: z.string().max(4000).optional(),
    orderId: orderId.optional(),
    priority: z.nativeEnum(TicketPriority).default(TicketPriority.MEDIUM),
  }),
  requiresConfirmation: true,
  handler: (args, ctx) => ctx.tickets.create(args, ctx.user.id),
});

export const updateTicket = defineTool({
  name: 'update_ticket',
  description: 'Change the status and/or priority of an existing ticket.',
  schema: z
    .object({
      id: z.number().int().positive().describe('Ticket number, e.g. 87'),
      status: z.nativeEnum(TicketStatus).optional(),
      priority: z.nativeEnum(TicketPriority).optional(),
    })
    .refine((args) => args.status || args.priority, 'Nothing to update'),
  requiresConfirmation: true,
  handler: ({ id, ...changes }, ctx) => ctx.tickets.update(id, changes),
});
