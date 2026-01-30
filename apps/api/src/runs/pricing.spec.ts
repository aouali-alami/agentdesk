import { estimateCost } from './pricing';

describe('estimateCost', () => {
  it('prices input and output tokens separately', () => {
    expect(estimateCost('gpt-4o-mini', { inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBe(
      0.75,
    );
  });

  it('matches dated model versions by the longest prefix', () => {
    expect(estimateCost('gpt-4o-mini-2024-07-18', { inputTokens: 2000, outputTokens: 0 })).toBe(
      0.0003,
    );
    expect(estimateCost('gpt-4o-2024-08-06', { inputTokens: 2000, outputTokens: 0 })).toBe(0.005);
  });

  it('returns null for unknown models', () => {
    expect(estimateCost('some-local-model', { inputTokens: 10, outputTokens: 10 })).toBeNull();
  });
});
