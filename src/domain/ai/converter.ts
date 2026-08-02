import type { AIProvider } from '../../ai/types.ts';
import type { Markdown } from '../model/markdown.ts';

export interface ConverterConfig {
  provider: AIProvider;
  prompt: string;
}

export class Converter {
  constructor(private config: ConverterConfig) {}

  async convertToMarkdown(rawText: string): Promise<Markdown> {
    throw new Error('Not implemented');
  }
}
