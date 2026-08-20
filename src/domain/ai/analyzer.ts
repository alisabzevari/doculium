import { generateObject, zodSchema } from 'ai';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import type { AnalysisResult } from '../model/analysis-result.ts';
import type { Markdown } from '../model/markdown.ts';
import type { Category } from '../model/category.ts';
import type { Urgency } from '../model/common.ts';
import { parseDateValue } from '../../utils/parse-date.ts';

export interface AnalyzerConfig {
  model: LanguageModel;
  prompt?: string;
}

const analysisSchema = z.object({
  summary: z.string(),
  audience: z.string(),
  urgency: z.enum(['low', 'medium', 'high', 'critical']),
  actionItems: z.array(z.string()),
  taxRelevant: z.boolean(),
  category: z.string(),
  year: z.number().int().optional(),
  month: z.number().int().min(1).max(12).nullish(),
  suggestedFilename: z.string().optional(),
  dateFrom: z.string().nullish(),
  dateTo: z.string().nullish(),
  tags: z.array(z.string()).optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export class Analyzer {
  private readonly model: LanguageModel;
  private readonly prompt: string;

  constructor(config: AnalyzerConfig) {
    this.model = config.model;
    this.prompt = config.prompt?.trim() || '';
  }

  async analyze(markdown: Markdown, categories: Category[]): Promise<AnalysisResult> {
    const names = categories.map(c => c.name);
    const lines = [
      this.prompt,
      '',
      'Rules:',
      '- urgency must be one of: "low", "medium", "high", "critical"',
      '- category must be one of the valid categories listed below. Never invent a new category.',
      '- year is the 4-digit year this document relates to',
      '- month is 1-12 or null',
      '- dateFrom and dateTo are ISO date strings (e.g. "2026-01-15") or null',
      '- suggestedFilename should be a clean descriptive filename with extension',
      '- taxRelevant is boolean',
      '- actionItems and tags are arrays of strings',
      '',
      `Valid categories: ${names.join(', ')}`,
    ];
    const system = lines.filter(Boolean).join('\n').trim();

    const { object } = await generateObject({
      model: this.model,
      schemaName: 'document_analysis',
      schema: zodSchema(analysisSchema),
      system,
      prompt: `Document text:\n\n${markdown}`,
    });

    return mapAnalysisObject(object);
  }
}

export type AnalysisObject = z.output<typeof analysisSchema>;

export function mapAnalysisObject(o: AnalysisObject): AnalysisResult {
  return {
    summary: o.summary ?? '',
    audience: o.audience ?? '',
    urgency: validateUrgency(o.urgency),
    actionItems: Array.isArray(o.actionItems) ? o.actionItems : [],
    taxRelevant: Boolean(o.taxRelevant),
    category: o.category ?? 'Misc',
    year: o.year ?? new Date().getFullYear(),
    month: o.month != null ? o.month : null,
    suggestedFilename: o.suggestedFilename ?? '',
    dateFrom: parseDateValue(o.dateFrom),
    dateTo: parseDateValue(o.dateTo),
    tags: Array.isArray(o.tags) ? o.tags : [],
    confidence: typeof o.confidence === 'number' ? o.confidence : 1,
  };
}

function validateUrgency(v: string | undefined): Urgency {
  return v === 'low' || v === 'medium' || v === 'high' || v === 'critical' ? v : 'medium';
}