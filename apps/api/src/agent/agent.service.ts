import { Inject, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { ConversationsService } from '../conversations/conversations.service';
import { RunMetadata, RunsService } from '../runs/runs.service';
import { AgentLoop, ToolDecision } from './agent-loop';
import { AgentEvent } from './agent.types';
import { LLM_PROVIDER, LlmProvider } from './providers/llm.types';

@Injectable()
export class AgentService {
  constructor(
    private readonly loop: AgentLoop,
    private readonly conversations: ConversationsService,
    private readonly runs: RunsService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  /**
   * Validates and persists the user message up front, so errors surface as normal
   * HTTP responses before the event stream starts.
   */
  async chat(
    user: AuthUser,
    message: string,
    conversationId: string | undefined,
    signal?: AbortSignal,
  ): Promise<AsyncIterable<AgentEvent>> {
    const conversation = conversationId
      ? await this.conversations.getOwned(conversationId, user.id)
      : await this.conversations.create(user.id, message);

    await this.loop.declinePending(conversation.id);
    await this.conversations.addUserMessage(conversation.id, message);

    const loop = this.loop;
    const events = (async function* (): AsyncGenerator<AgentEvent> {
      yield { type: 'conversation', conversationId: conversation.id, title: conversation.title };
      yield* loop.run(user, conversation.id, signal);
    })();

    return this.runs.track(this.runMetadata(user, conversation.id, 'chat', message), events);
  }

  async confirm(
    user: AuthUser,
    conversationId: string,
    decision: ToolDecision,
    signal?: AbortSignal,
  ): Promise<AsyncIterable<AgentEvent>> {
    await this.conversations.getOwned(conversationId, user.id);
    const input = `${decision.approved ? 'approved' : 'declined'} ${decision.toolCallId}`;
    return this.runs.track(
      this.runMetadata(user, conversationId, 'confirm', input),
      this.loop.resume(user, conversationId, decision, signal),
    );
  }

  private runMetadata(
    user: AuthUser,
    conversationId: string,
    trigger: RunMetadata['trigger'],
    input: string,
  ): RunMetadata {
    return {
      userId: user.id,
      conversationId,
      trigger,
      input,
      provider: this.llm.name,
      model: this.llm.model,
    };
  }
}
