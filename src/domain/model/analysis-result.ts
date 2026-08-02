import type { Urgency } from './common.ts';

export interface AnalysisResult {
  summary: string;
  audience: string;
  urgency: Urgency;
  actionItems: string[];
  taxRelevant: boolean;
  category: string;
  year: number;
  month: number | null;
  suggestedFilename: string;
  dateFrom: Temporal.PlainDate | null;
  dateTo: Temporal.PlainDate | null;
  tags: string[];
  confidence: number;
}
