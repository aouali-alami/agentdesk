import OpenAI from 'openai';
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from 'openai/resources/chat/completions';
import {
  ChatMessage,
  LlmProvider,
  LlmRequest,
  LlmStreamEvent,
  LlmToolCall,
  parseToolArguments,
  TokenUsage,
} from './llm.types';

type OpenAiClient = Pick<OpenAI, 'chat'>;

export function toOpenAiMessage(message: ChatMessage): ChatCompletionMessageParam {
  switch (message.role) {
    case 'user':
      return { role: 'user', content: message.content };
    case 'assistant':
      return {
        role: 'assistant',
        content: message.content || null,
        tool_calls: message.toolCalls?.length
          ? message.toolCalls.map((call) => ({
              id: call.id,
              type: 'function' as const,
              function: { name: call.name, arguments: JSON.stringify(call.arguments) },
            }))
          : undefined,
      };
    case 'tool':
      return { role: 'tool', tool_call_id: message.toolCallId, content: message.content };
  }
}

export class OpenAiProvider implements LlmProvider {
  readonly name = 'openai';

  constructor(
    private readonly client: OpenAiClient,
    readonly model: string,
  ) {}

  async *stream({ system, messages, tools, signal }: LlmRequest): AsyncIterable<LlmStreamEvent> {
    const stream = await this.client.chat.completions.create(
      {
        model: this.model,
        stream: true,
        stream_options: { include_usage: true },
        messages: [{ role: 'system', content: system }, ...messages.map(toOpenAiMessage)],
        tools: tools.length
          ? tools.map((tool): ChatCompletionTool => ({
              type: 'function',
              function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters,
              },
            }))
          : undefined,
      },
      { signal },
    );

    // Tool calls arrive as fragments keyed by index; assemble them before emitting.
    const partialCalls = new Map<number, { id: string; name: string; arguments: string }>();
    let usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };

    for await (const chunk of stream) {
      if (chunk.usage) {
        usage = {
          inputTokens: chunk.usage.prompt_tokens,
          outputTokens: chunk.usage.completion_tokens,
        };
      }

      const delta = chunk.choices[0]?.delta;
      if (!delta) continue;
      if (delta.content) yield { type: 'text', delta: delta.content };

      for (const fragment of delta.tool_calls ?? []) {
        const call = partialCalls.get(fragment.index) ?? { id: '', name: '', arguments: '' };
        if (fragment.id) call.id = fragment.id;
        if (fragment.function?.name) call.name += fragment.function.name;
        if (fragment.function?.arguments) call.arguments += fragment.function.arguments;
        partialCalls.set(fragment.index, call);
      }
    }

    const calls = [...partialCalls.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, call]): LlmToolCall => ({ ...call, arguments: parseToolArguments(call.arguments) }));
    for (const call of calls) yield { type: 'tool_call', call };

    yield { type: 'done', usage };
  }
}
