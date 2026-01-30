import { randomUUID } from 'node:crypto';
import {
  Content,
  FunctionDeclaration,
  FunctionDeclarationSchema,
  GoogleGenerativeAI,
  Part,
} from '@google/generative-ai';
import { JsonSchema, ToolSpec } from '../../tools/tool.types';
import { ChatMessage, LlmProvider, LlmRequest, LlmStreamEvent, TokenUsage } from './llm.types';

type GeminiClient = Pick<GoogleGenerativeAI, 'getGenerativeModel'>;

const SUPPORTED_KEYS = new Set(['type', 'description', 'nullable', 'enum', 'required']);

/**
 * Gemini accepts only an OpenAPI subset: no additionalProperties, defaults, bounds,
 * or string formats other than date-time. Strip everything else recursively.
 */
export function toGeminiSchema(schema: JsonSchema): JsonSchema {
  const result: JsonSchema = {};
  for (const [key, value] of Object.entries(schema)) {
    if (SUPPORTED_KEYS.has(key)) result[key] = value;
    if (key === 'format' && value === 'date-time') result.format = value;
    if (key === 'items') result.items = toGeminiSchema(value as JsonSchema);
    if (key === 'properties') {
      result.properties = Object.fromEntries(
        Object.entries(value as Record<string, JsonSchema>).map(([name, property]) => [
          name,
          toGeminiSchema(property),
        ]),
      );
    }
  }
  return result;
}

function toFunctionDeclaration(tool: ToolSpec): FunctionDeclaration {
  const parameters = toGeminiSchema(tool.parameters);
  const hasParameters = Object.keys((parameters.properties as object | undefined) ?? {}).length;
  return {
    name: tool.name,
    description: tool.description,
    parameters: hasParameters ? (parameters as unknown as FunctionDeclarationSchema) : undefined,
  };
}

function parseToolContent(content: string): object {
  try {
    const parsed: unknown = JSON.parse(content);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? parsed
      : { result: parsed };
  } catch {
    return { result: content };
  }
}

/** Gemini has no tool call ids and wants consecutive tool results grouped into one turn. */
export function toGeminiContents(messages: ChatMessage[]): Content[] {
  const contents: Content[] = [];
  for (const message of messages) {
    if (message.role === 'user') {
      contents.push({ role: 'user', parts: [{ text: message.content }] });
    } else if (message.role === 'assistant') {
      const parts: Part[] = [];
      if (message.content) parts.push({ text: message.content });
      for (const call of message.toolCalls ?? []) {
        parts.push({ functionCall: { name: call.name, args: call.arguments as object } });
      }
      if (parts.length) contents.push({ role: 'model', parts });
    } else {
      const part: Part = {
        functionResponse: { name: message.name, response: parseToolContent(message.content) },
      };
      const previous = contents.at(-1);
      if (previous?.role === 'function') previous.parts.push(part);
      else contents.push({ role: 'function', parts: [part] });
    }
  }
  return contents;
}

export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';

  constructor(
    private readonly client: GeminiClient,
    readonly model: string,
  ) {}

  async *stream({ system, messages, tools, signal }: LlmRequest): AsyncIterable<LlmStreamEvent> {
    const model = this.client.getGenerativeModel({
      model: this.model,
      systemInstruction: system,
      tools: tools.length
        ? [{ functionDeclarations: tools.map(toFunctionDeclaration) }]
        : undefined,
    });

    const { stream } = await model.generateContentStream(
      { contents: toGeminiContents(messages) },
      { signal },
    );

    let usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };
    for await (const chunk of stream) {
      if (chunk.usageMetadata) {
        usage = {
          inputTokens: chunk.usageMetadata.promptTokenCount ?? 0,
          outputTokens: chunk.usageMetadata.candidatesTokenCount ?? 0,
        };
      }
      for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
        if (part.text) yield { type: 'text', delta: part.text };
        if (part.functionCall) {
          yield {
            type: 'tool_call',
            call: {
              id: `call_${randomUUID()}`,
              name: part.functionCall.name,
              arguments: part.functionCall.args ?? {},
            },
          };
        }
      }
    }

    yield { type: 'done', usage };
  }
}
