import { Message, MessageRole, ToolCallStatus } from '@prisma/client';
import { StoredToolCall } from '../conversations/conversation.types';
import { ChatMessage } from './providers/llm.types';

/** Tool output is fed back to the model; cap it so one large result can't blow the context. */
export const MAX_TOOL_RESULT_CHARS = 12_000;

export function serializeToolResult(result: unknown): string {
  const json = JSON.stringify(result ?? null);
  return json.length > MAX_TOOL_RESULT_CHARS
    ? `${json.slice(0, MAX_TOOL_RESULT_CHARS)}… [truncated ${json.length - MAX_TOOL_RESULT_CHARS} chars]`
    : json;
}

/** Rebuilds the provider-neutral history from stored messages. */
export function toChatHistory(messages: Message[]): ChatMessage[] {
  const history: ChatMessage[] = [];
  for (const message of messages) {
    switch (message.role) {
      case MessageRole.USER:
        history.push({ role: 'user', content: message.content ?? '' });
        break;
      case MessageRole.ASSISTANT:
        history.push({
          role: 'assistant',
          content: message.content ?? '',
          toolCalls: (message.toolCalls as StoredToolCall[] | null) ?? undefined,
        });
        break;
      case MessageRole.TOOL:
        // Pending calls have no result yet; they are resolved before the model runs again.
        if (message.toolStatus === ToolCallStatus.PENDING) break;
        history.push({
          role: 'tool',
          toolCallId: message.toolCallId!,
          name: message.toolName!,
          content: serializeToolResult(message.toolResult),
        });
        break;
    }
  }
  return history;
}
