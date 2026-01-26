import { Role } from '@prisma/client';
import { z } from 'zod';
import { AuthUser } from '../auth/auth.types';
import { CustomersService } from '../customers/customers.service';
import { OrdersService } from '../orders/orders.service';
import { StatsService } from '../stats/stats.service';
import { TicketsService } from '../tickets/tickets.service';

/** Everything a tool handler may touch. Handlers never reach for Prisma directly. */
export interface ToolContext {
  user: AuthUser;
  orders: OrdersService;
  customers: CustomersService;
  tickets: TicketsService;
  stats: StatsService;
}

export interface ToolDefinition<TSchema extends z.ZodTypeAny = z.ZodTypeAny, TResult = unknown> {
  /** snake_case name the model calls the tool by */
  name: string;
  /** Read by the model — describe *when* to use the tool, not just what it does. */
  description: string;
  schema: TSchema;
  /** Writes that the user has to approve in the UI before they run. */
  requiresConfirmation?: boolean;
  /** Restrict the tool to some roles. Tools a user can't run are never shown to the model. */
  roles?: Role[];
  handler: (args: z.infer<TSchema>, ctx: ToolContext) => Promise<TResult>;
}

/**
 * A tool of any shape, for collections. Generic parameters are erased on purpose:
 * each handler was already type-checked against its own schema by defineTool().
 */
export type AnyToolDefinition = Omit<ToolDefinition, 'handler'> & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (args: any, ctx: ToolContext) => Promise<unknown>;
};

export type JsonSchema = Record<string, unknown>;

/** Provider-neutral description of a tool, as sent to the LLM. */
export interface ToolSpec {
  name: string;
  description: string;
  parameters: JsonSchema;
}

export type ToolOutcome =
  { ok: true; data: unknown; latencyMs: number } | { ok: false; error: string; latencyMs: number };

/** Identity helper that gives handlers fully typed args inferred from the schema. */
export function defineTool<TSchema extends z.ZodTypeAny, TResult>(
  definition: ToolDefinition<TSchema, TResult>,
): ToolDefinition<TSchema, TResult> {
  return definition;
}
