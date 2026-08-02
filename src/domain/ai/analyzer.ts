import type { AIProvider } from '../../ai/types.ts';
import type { AnalysisResult } from '../model/analysis-result.ts';
import type { Markdown } from '../model/markdown.ts';
import type { Category } from '../model/category.ts';

export interface AnalyzerConfig {
  provider: AIProvider;
  prompt: string;
}

export class Analyzer {
  constructor(private config: AnalyzerConfig) {}

  async analyze(markdown: Markdown, categories: Category[]): Promise<AnalysisResult> {
    throw new Error('Not implemented');
  }
}
