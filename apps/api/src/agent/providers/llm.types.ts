import { ToolSpec } from '../../tools/tool.types';

/** Provider-neutral chat history. Adapters translate it to each vendor's format. */
export type ChatMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: LlmToolCall[] }
  | { role: 'tool'; toolCallId: string; name: string; content: string };

export interface LlmToolCall {
  id: string;
  name: string;
  /** Parsed JSON arguments, or the raw string when the model produced invalid JSON. */
  arguments: unknown;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface LlmRequest {
  system: string;
  messages: ChatMessage[];
  tools: ToolSpec[];
  signal?: AbortSignal;
}

export type LlmStreamEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; call: LlmToolCall }
  | { type: 'done'; usage: TokenUsage };

export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  /** Streams text deltas as they arrive, then complete tool calls, then a final `done`. */
  stream(request: LlmRequest): AsyncIterable<LlmStreamEvent>;
}

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export function parseToolArguments(raw: string): unknown {
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}
