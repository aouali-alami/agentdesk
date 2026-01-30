import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ToolCallStatus } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { ConversationsService } from '../conversations/conversations.service';
import { ToolContextFactory } from '../tools/tool-context.factory';
import { ToolRegistry } from '../tools/tool-registry';
import { AnyToolDefinition, ToolContext } from '../tools/tool.types';
import { AGENT_OPTIONS, AgentEvent, AgentOptions, ResolvedToolStatus } from './agent.types';
import { serializeToolResult, toChatHistory } from './history';
import {
  ChatMessage,
  LLM_PROVIDER,
  LlmProvider,
  LlmToolCall,
  TokenUsage,
} from './providers/llm.types';
import { buildSystemPrompt } from './system-prompt';

export const DECLINED_RESULT = {
  declined: true,
  message: 'The user declined this action. Do not retry it unless they ask again.',
};

export const STEP_LIMIT_MESSAGE =
  'I stopped here because this request needed more tool calls than I am allowed to make. ' +
  'Could you narrow it down?';

export interface ToolDecision {
  toolCallId: string;
  approved: boolean;
}

interface Resolution {
  status: ResolvedToolStatus;
  result: unknown;
  latencyMs?: number;
}

/**
 * The agent loop: ask the model, run the tools it picks, feed results back, repeat
 * until it answers in plain text. All state lives in the conversation, which is what
 * makes pausing for a confirmation and resuming in a later request possible.
 */
@Injectable()
export class AgentLoop {
  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    @Inject(AGENT_OPTIONS) private readonly options: AgentOptions,
    private readonly tools: ToolRegistry,
    private readonly contexts: ToolContextFactory,
    private readonly conversations: ConversationsService,
  ) {}

  async *run(
    user: AuthUser,
    conversationId: string,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentEvent> {
    const ctx = this.contexts.create(user);
    const history = toChatHistory(await this.conversations.messages(conversationId));
    const toolSpecs = this.tools.specsFor(user);
    const usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };
    let toolCallsUsed = 0;

    for (;;) {
      let text = '';
      const calls: LlmToolCall[] = [];

      const stream = this.llm.stream({
        system: buildSystemPrompt(user, new Date()),
        messages: history,
        tools: toolSpecs,
        signal,
      });
      for await (const event of stream) {
        if (event.type === 'text') {
          text += event.delta;
          yield event;
        } else if (event.type === 'tool_call') {
          calls.push(event.call);
        } else {
          usage.inputTokens += event.usage.inputTokens;
          usage.outputTokens += event.usage.outputTokens;
        }
      }

      await this.conversations.addAssistantMessage(conversationId, text, calls);
      history.push({ role: 'assistant', content: text, toolCalls: calls });

      if (!calls.length) {
        yield { type: 'done', status: 'completed', usage };
        return;
      }

      if (toolCallsUsed + calls.length > this.options.maxSteps) {
        // Every requested call still needs a result, or the history becomes invalid for the provider.
        for (const call of calls) {
          await this.record(conversationId, call, {
            status: ToolCallStatus.ERROR,
            result: { error: 'Skipped: tool call limit reached' },
          });
        }
        await this.conversations.addAssistantMessage(conversationId, STEP_LIMIT_MESSAGE);
        yield { type: 'text', delta: STEP_LIMIT_MESSAGE };
        yield { type: 'done', status: 'max_steps', usage };
        return;
      }
      toolCallsUsed += calls.length;

      let awaitingConfirmation = false;
      for (const call of calls) {
        const toolMessage = yield* this.handleCall(user, ctx, conversationId, call);
        if (toolMessage) history.push(toolMessage);
        else awaitingConfirmation = true;
      }

      if (awaitingConfirmation) {
        yield { type: 'done', status: 'awaiting_confirmation', usage };
        return;
      }
    }
  }

  /** Applies the user's decision on a paused tool call, then lets the model continue. */
  async *resume(
    user: AuthUser,
    conversationId: string,
    decision: ToolDecision,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentEvent> {
    const pending = await this.conversations.pendingToolCalls(conversationId);
    const target = pending.find((message) => message.toolCallId === decision.toolCallId);
    if (!target) throw new NotFoundException(`No pending tool call ${decision.toolCallId}`);

    const call: LlmToolCall = {
      id: target.toolCallId!,
      name: target.toolName!,
      arguments: target.toolArgs,
    };

    const resolution = decision.approved
      ? await this.execute(user, this.contexts.create(user), call)
      : { status: ToolCallStatus.DECLINED, result: DECLINED_RESULT };

    await this.conversations.resolveToolCall(
      conversationId,
      call.id,
      resolution.status,
      resolution.result,
    );
    yield { type: 'tool_result', id: call.id, name: call.name, ...resolution };

    if (pending.length > 1) {
      yield {
        type: 'done',
        status: 'awaiting_confirmation',
        usage: { inputTokens: 0, outputTokens: 0 },
      };
      return;
    }
    yield* this.run(user, conversationId, signal);
  }

  /** Declines everything still pending, e.g. when the user moves on with a new message. */
  async declinePending(conversationId: string): Promise<void> {
    for (const message of await this.conversations.pendingToolCalls(conversationId)) {
      await this.conversations.resolveToolCall(
        conversationId,
        message.toolCallId!,
        ToolCallStatus.DECLINED,
        DECLINED_RESULT,
      );
    }
  }

  /** Returns the tool message for the history, or null when the call waits for confirmation. */
  private async *handleCall(
    user: AuthUser,
    ctx: ToolContext,
    conversationId: string,
    call: LlmToolCall,
  ): AsyncGenerator<AgentEvent, ChatMessage | null> {
    yield { type: 'tool_call', id: call.id, name: call.name, arguments: call.arguments };

    const tool = this.tools.find(call.name, user);
    const parsed = tool ? this.tools.parseArgs(tool, call.arguments) : undefined;

    if (tool?.requiresConfirmation && parsed?.ok) {
      await this.conversations.addToolMessage(conversationId, {
        toolCallId: call.id,
        toolName: call.name,
        toolArgs: call.arguments,
        toolStatus: ToolCallStatus.PENDING,
      });
      yield {
        type: 'confirmation_required',
        id: call.id,
        name: call.name,
        arguments: call.arguments,
      };
      return null;
    }

    const resolution = await this.execute(user, ctx, call, tool);
    await this.record(conversationId, call, resolution);
    yield { type: 'tool_result', id: call.id, name: call.name, ...resolution };
    return {
      role: 'tool',
      toolCallId: call.id,
      name: call.name,
      content: serializeToolResult(resolution.result),
    };
  }

  private async execute(
    user: AuthUser,
    ctx: ToolContext,
    call: LlmToolCall,
    tool: AnyToolDefinition | undefined = this.tools.find(call.name, user),
  ): Promise<Resolution> {
    if (!tool) {
      return { status: ToolCallStatus.ERROR, result: { error: `Unknown tool "${call.name}"` } };
    }
    const parsed = this.tools.parseArgs(tool, call.arguments);
    if (!parsed.ok) return { status: ToolCallStatus.ERROR, result: { error: parsed.error } };

    const outcome = await this.tools.execute(tool, parsed.args, ctx);
    return outcome.ok
      ? { status: ToolCallStatus.SUCCESS, result: outcome.data, latencyMs: outcome.latencyMs }
      : {
          status: ToolCallStatus.ERROR,
          result: { error: outcome.error },
          latencyMs: outcome.latencyMs,
        };
  }

  private record(conversationId: string, call: LlmToolCall, resolution: Resolution) {
    return this.conversations.addToolMessage(conversationId, {
      toolCallId: call.id,
      toolName: call.name,
      toolArgs: call.arguments,
      toolStatus: resolution.status,
      toolResult: resolution.result,
    });
  }
}
