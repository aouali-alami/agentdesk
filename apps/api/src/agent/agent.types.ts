import { ToolCallStatus } from '@prisma/client';
import { TokenUsage } from './providers/llm.types';

export type ResolvedToolStatus = Exclude<ToolCallStatus, 'PENDING'>;

export type RunStatus = 'completed' | 'awaiting_confirmation' | 'max_steps';

/** Events streamed to the client over SSE, in the order they happen. */
export type AgentEvent =
  | { type: 'conversation'; conversationId: string; title: string }
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; id: string; name: string; arguments: unknown }
  | { type: 'confirmation_required'; id: string; name: string; arguments: unknown }
  | {
      type: 'tool_result';
      id: string;
      name: string;
      status: ResolvedToolStatus;
      result: unknown;
      latencyMs?: number;
    }
  | { type: 'done'; status: RunStatus; usage: TokenUsage }
  | { type: 'error'; message: string };

export interface AgentOptions {
  /** Max tool calls the agent may make while answering one request. */
  maxSteps: number;
}

export const AGENT_OPTIONS = Symbol('AGENT_OPTIONS');
