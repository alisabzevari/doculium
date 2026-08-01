export type AnalysisJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface AnalysisJob {
  id: string;
  documentId: string;
  status: AnalysisJobStatus;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
