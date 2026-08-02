import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModel } from 'ai';

const EMPTY_USAGE = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, id: undefined },
  outputTokens: { total: 1, noCache: 1, cacheRead: 0 },
  totalTokens: 2,
};

export function mockTextModel(opts?: { text?: string }): LanguageModel {
  const text = opts?.text;
  return new MockLanguageModelV4({
    doGenerate: async () =>
      ({
        content: text ? [{ type: 'text', text }] : [],
        finishReason: { type: 'stop' },
        usage: EMPTY_USAGE,
      }) as any,
  }) as unknown as LanguageModel;
}