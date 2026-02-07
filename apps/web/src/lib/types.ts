export type Role = 'USER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type ToolStatus = 'PENDING' | 'SUCCESS' | 'ERROR' | 'DECLINED';

export interface StoredMessage {
  id: string;
  role: 'USER' | 'ASSISTANT' | 'TOOL';
  content: string | null;
  toolCallId: string | null;
  toolName: string | null;
  toolArgs: unknown;
  toolResult: unknown;
  toolStatus: ToolStatus | null;
  createdAt: string;
}

export interface Conversation extends ConversationSummary {
  messages: StoredMessage[];
}

export interface ToolInfo {
  name: string;
  description: string;
  requiresConfirmation: boolean;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

/** Mirrors AgentEvent on the API. */
export type AgentEvent =
  | { type: 'conversation'; conversationId: string; title: string }
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; id: string; name: string; arguments: unknown }
  | { type: 'confirmation_required'; id: string; name: string; arguments: unknown }
  | {
      type: 'tool_result';
      id: string;
      name: string;
      status: Exclude<ToolStatus, 'PENDING'>;
      result: unknown;
      latencyMs?: number;
    }
  | { type: 'done'; status: 'completed' | 'awaiting_confirmation' | 'max_steps'; usage: TokenUsage }
  | { type: 'error'; message: string };
