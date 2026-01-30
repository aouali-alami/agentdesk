import { GoogleGenerativeAI } from '@google/generative-ai';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { Env } from '../../config/env';
import { GeminiProvider } from './gemini.provider';
import { LlmProvider } from './llm.types';
import { OpenAiProvider } from './openai.provider';

export function createLlmProvider(config: ConfigService<Env, true>): LlmProvider {
  const provider = config.get('LLM_PROVIDER', { infer: true });

  if (provider === 'gemini') {
    const client = new GoogleGenerativeAI(config.get('GEMINI_API_KEY', { infer: true })!);
    return new GeminiProvider(client, config.get('GEMINI_MODEL', { infer: true }));
  }

  const client = new OpenAI({ apiKey: config.get('OPENAI_API_KEY', { infer: true }) });
  return new OpenAiProvider(client, config.get('OPENAI_MODEL', { infer: true }));
}
