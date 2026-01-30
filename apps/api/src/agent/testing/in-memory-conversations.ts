import { NotFoundException } from '@nestjs/common';
import { Message, MessageRole, ToolCallStatus } from '@prisma/client';
import { StoredToolCall } from '../../conversations/conversation.types';
import { ConversationsService, NewToolMessage } from '../../conversations/conversations.service';

/** Just enough of ConversationsService for the agent loop, backed by an array. */
export class InMemoryConversations {
  readonly rows: Message[] = [];

  asService(): ConversationsService {
    return this as unknown as ConversationsService;
  }

  async messages(conversationId: string) {
    return this.rows.filter((row) => row.conversationId === conversationId);
  }

  async addUserMessage(conversationId: string, content: string) {
    return this.push(conversationId, { role: MessageRole.USER, content });
  }

  async addAssistantMessage(
    conversationId: string,
    content: string,
    toolCalls: StoredToolCall[] = [],
  ) {
    return this.push(conversationId, {
      role: MessageRole.ASSISTANT,
      content,
      toolCalls: toolCalls.length ? (toolCalls as never) : null,
    });
  }

  async addToolMessage(conversationId: string, message: NewToolMessage) {
    return this.push(conversationId, {
      role: MessageRole.TOOL,
      ...message,
      toolArgs: message.toolArgs as never,
      toolResult: (message.toolResult ?? null) as never,
    });
  }

  async pendingToolCalls(conversationId: string) {
    return (await this.messages(conversationId)).filter(
      (row) => row.toolStatus === ToolCallStatus.PENDING,
    );
  }

  async resolveToolCall(
    conversationId: string,
    toolCallId: string,
    toolStatus: ToolCallStatus,
    toolResult: unknown,
  ) {
    const row = (await this.pendingToolCalls(conversationId)).find(
      (candidate) => candidate.toolCallId === toolCallId,
    );
    if (!row) throw new NotFoundException(`No pending tool call ${toolCallId}`);
    Object.assign(row, { toolStatus, toolResult });
  }

  private push(conversationId: string, data: Partial<Message>) {
    const row: Message = {
      id: `m${this.rows.length + 1}`,
      seq: this.rows.length + 1,
      conversationId,
      role: MessageRole.USER,
      content: null,
      toolCalls: null,
      toolCallId: null,
      toolName: null,
      toolArgs: null,
      toolResult: null,
      toolStatus: null,
      createdAt: new Date(),
      ...data,
    };
    this.rows.push(row);
    return row;
  }
}
