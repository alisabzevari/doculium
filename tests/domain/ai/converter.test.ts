import { describe, it, expect } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModel } from 'ai';
import { Converter } from '../../../src/domain/ai/converter.ts';
import { mockTextModel } from '../../helpers/mock-language-model.ts';

function throwingModel(): LanguageModel {
  return new MockLanguageModelV4({
    doGenerate: async () => {
      throw new Error('model should not be called');
    },
  }) as unknown as LanguageModel;
}

describe('Converter', () => {
  it('returns short text unchanged without calling the model', async () => {
    const c = new Converter({ model: throwingModel() });
    const out = await c.convertToMarkdown('   hello world   ');
    expect(out).toBe('hello world');
  });

  it('strips code fences and trims returned markdown', async () => {
    const c = new Converter({ model: mockTextModel({ text: '```markdown\n# Title\n\nBody text\n```' }) });
    const out = await c.convertToMarkdown('Some sufficiently long raw text that is definitely over twenty characters.');
    expect(out).toContain('# Title');
    expect(out).toContain('Body text');
    expect(out.startsWith('```')).toBe(false);
  });

  it('falls back to raw text when model returns empty', async () => {
    const raw = 'raw text of a decent length to trigger the model path';
    const c = new Converter({ model: mockTextModel({ text: '   ' }) });
    const out = await c.convertToMarkdown(raw);
    expect(out).toBe(raw);
  });
});