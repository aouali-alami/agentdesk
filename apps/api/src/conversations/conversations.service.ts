import { Injectable, NotFoundException } from '@nestjs/common';
import { MessageRole, Prisma, ToolCallStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StoredToolCall } from './conversation.types';

const TITLE_MAX_LENGTH = 60;

export interface NewToolMessage {
  toolCallId: string;
  toolName: string;
  toolArgs: unknown;
  toolStatus: ToolCallStatus;
  toolResult?: unknown;
}

const asJson = (value: unknown) =>
  value === undefined ? Prisma.JsonNull : (value as Prisma.InputJsonValue);

export function titleFrom(text: string): string {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  return singleLine.length > TITLE_MAX_LENGTH
    ? `${singleLine.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…`
    : singleLine || 'New conversation';
}

@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.conversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    });
  }

  create(userId: string, firstMessage: string) {
    return this.prisma.conversation.create({ data: { userId, title: titleFrom(firstMessage) } });
  }

  /** Throws 404 rather than 403 so conversation ids of other users can't be probed. */
  async getOwned(id: string, userId: string) {
    const conversation = await this.prisma.conversation.findFirst({ where: { id, userId } });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  async getWithMessages(id: string, userId: string) {
    const conversation = await this.getOwned(id, userId);
    return { ...conversation, messages: await this.messages(id) };
  }

  async rename(id: string, userId: string, title: string) {
    await this.getOwned(id, userId);
    return this.prisma.conversation.update({ where: { id }, data: { title } });
  }

  async remove(id: string, userId: string): Promise<void> {
    await this.getOwned(id, userId);
    await this.prisma.conversation.delete({ where: { id } });
  }

  messages(conversationId: string) {
    return this.prisma.message.findMany({ where: { conversationId }, orderBy: { seq: 'asc' } });
  }

  addUserMessage(conversationId: string, content: string) {
    return this.addMessage(conversationId, { role: MessageRole.USER, content });
  }

  addAssistantMessage(conversationId: string, content: string, toolCalls: StoredToolCall[] = []) {
    return this.addMessage(conversationId, {
      role: MessageRole.ASSISTANT,
      content,
      toolCalls: toolCalls.length ? asJson(toolCalls) : undefined,
    });
  }

  addToolMessage(conversationId: string, message: NewToolMessage) {
    return this.addMessage(conversationId, {
      role: MessageRole.TOOL,
      ...message,
      toolArgs: asJson(message.toolArgs),
      toolResult: asJson(message.toolResult),
    });
  }

  /** Tool calls that are paused, waiting for the user to approve or decline them. */
  pendingToolCalls(conversationId: string) {
    return this.prisma.message.findMany({
      where: { conversationId, role: MessageRole.TOOL, toolStatus: ToolCallStatus.PENDING },
      orderBy: { seq: 'asc' },
    });
  }

  async resolveToolCall(
    conversationId: string,
    toolCallId: string,
    toolStatus: ToolCallStatus,
    toolResult: unknown,
  ) {
    const { count } = await this.prisma.message.updateMany({
      where: { conversationId, toolCallId, toolStatus: ToolCallStatus.PENDING },
      data: { toolStatus, toolResult: asJson(toolResult) },
    });
    if (!count) throw new NotFoundException(`No pending tool call ${toolCallId}`);
  }

  private async addMessage(
    conversationId: string,
    data: Omit<Prisma.MessageUncheckedCreateInput, 'conversationId'>,
  ) {
    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({ data: { ...data, conversationId } }),
      this.prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);
    return message;
  }
}
