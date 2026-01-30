import { LlmProvider, LlmRequest, LlmStreamEvent, LlmToolCall } from './llm.types';

export type ScriptedTurn = { text?: string; toolCalls?: LlmToolCall[] };

/**
 * Deterministic stand-in for a real model: each call to stream() plays the next
 * scripted turn. Used by unit and e2e tests so the agent loop runs for free.
 */
export class ScriptedLlmProvider implements LlmProvider {
  readonly name = 'scripted';
  readonly model = 'scripted-model';
  readonly requests: LlmRequest[] = [];
  private turns: ScriptedTurn[] = [];

  script(...turns: ScriptedTurn[]): this {
    this.turns = turns;
    this.requests.length = 0;
    return this;
  }

  async *stream(request: LlmRequest): AsyncIterable<LlmStreamEvent> {
    // Snapshot the history: the loop keeps appending to the same array.
    this.requests.push({ ...request, messages: [...request.messages] });
    const turn = this.turns.shift();
    if (!turn) throw new Error('ScriptedLlmProvider ran out of turns');

    for (const word of turn.text?.match(/\S+\s*/g) ?? []) {
      yield { type: 'text', delta: word };
    }
    for (const call of turn.toolCalls ?? []) yield { type: 'tool_call', call };
    yield { type: 'done', usage: { inputTokens: 100, outputTokens: 20 } };
  }
}
