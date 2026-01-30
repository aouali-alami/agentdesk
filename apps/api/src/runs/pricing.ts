import { TokenUsage } from '../agent/providers/llm.types';

/**
 * USD per million tokens. Public list prices at the time of writing — check the
 * providers' pricing pages before relying on these numbers for anything serious.
 */
const PRICES: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4.1-nano': { input: 0.1, output: 0.4 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4.1': { input: 2, output: 8 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
  'gemini-2.5-pro': { input: 1.25, output: 10 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
  'gemini-1.5-flash': { input: 0.075, output: 0.3 },
};

// Longest prefix first, so "gpt-4o-mini-2024-07-18" matches gpt-4o-mini and not gpt-4o.
const PREFIXES = Object.keys(PRICES).sort((a, b) => b.length - a.length);

/** Returns the cost in USD, or null when the model has no known price. */
export function estimateCost(model: string, usage: TokenUsage): number | null {
  const key = PREFIXES.find((prefix) => model.startsWith(prefix));
  if (!key) return null;
  const price = PRICES[key];
  const cost = (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
