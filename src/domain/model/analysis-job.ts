import type { BrandedId } from './id.ts';
import type { DocumentId } from './document.ts';

export type AnalysisJobId = BrandedId<'AnalysisJob'>;

export type AnalysisJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface AnalysisJob {
  id: AnalysisJobId;
  documentId: DocumentId;
  status: AnalysisJobStatus;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  error: string | null;
  startedAt: Temporal.Instant | null;
  completedAt: Temporal.Instant | null;
  createdAt: Temporal.Instant;
  updatedAt: Temporal.Instant;
}
