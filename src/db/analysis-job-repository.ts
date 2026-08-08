import { brandId } from "../domain/model/id.ts";
import type {
  AnalysisJob,
  AnalysisJobId,
  AnalysisJobStatus,
} from "../domain/model/analysis-job.ts";
import type { DocumentId } from "../domain/model/document.ts";
import {
  int,
  text,
  nullableText,
  instantFrom,
  optionalInstantFrom,
  instantTo,
  optionalInstantTo,
  type TursoClient,
} from "./turso.ts";

const ANALYSIS_JOB_COLS =
  "id, documentId, status, provider, model, promptTokens, completionTokens, error, startedAt, completedAt, createdAt, updatedAt";
const ANALYSIS_JOB_PLACEHOLDER = ANALYSIS_JOB_COLS.split(", ")
  .map(() => "?")
  .join(", ");

export class AnalysisJobRepository {
  constructor(private client: TursoClient) {}

  async addAnalysisJob(job: AnalysisJob): Promise<AnalysisJobId> {
    const row = toAnalysisJobRow(job);
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO analysis_jobs (${ANALYSIS_JOB_COLS}) VALUES (${ANALYSIS_JOB_PLACEHOLDER})`,
      args: [
        row.id,
        row.documentId,
        row.status,
        row.provider,
        row.model,
        row.promptTokens,
        row.completionTokens,
        row.error,
        row.startedAt,
        row.completedAt,
        row.createdAt,
        row.updatedAt,
      ],
    });
    return job.id;
  }

  async updateAnalysisJob(
    id: AnalysisJobId,
    changes: Partial<AnalysisJob>,
  ): Promise<void> {
    const existing = await this.getAnalysisJob(id);
    if (!existing) return;
    await this.addAnalysisJob({
      ...existing,
      ...changes,
      updatedAt: Temporal.Now.instant(),
    });
  }

  async getPendingAnalysisJobs(): Promise<AnalysisJob[]> {
    const result = await this.client.execute(
      "SELECT * FROM analysis_jobs WHERE status = 'queued'",
    );
    return result.rows.map((r) =>
      mapToAnalysisJob(r as Record<string, unknown>),
    );
  }

  async getAnalysisJob(id: AnalysisJobId): Promise<AnalysisJob | undefined> {
    const result = await this.client.execute({
      sql: "SELECT * FROM analysis_jobs WHERE id = ?",
      args: [id],
    });
    const row = result.rows[0];
    return row ? mapToAnalysisJob(row as Record<string, unknown>) : undefined;
  }
}

// ── analysis job mappers ──────────────────────────────────────────────────────

function toAnalysisJobRow(job: AnalysisJob): {
  id: AnalysisJobId;
  documentId: DocumentId;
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
} {
  return {
    id: job.id,
    documentId: job.documentId,
    status: job.status,
    provider: job.provider,
    model: job.model,
    promptTokens: job.promptTokens,
    completionTokens: job.completionTokens,
    error: job.error,
    startedAt: optionalInstantTo(job.startedAt),
    completedAt: optionalInstantTo(job.completedAt),
    createdAt: instantTo(job.createdAt),
    updatedAt: instantTo(job.updatedAt),
  };
}

function mapToAnalysisJob(r: Record<string, unknown>): AnalysisJob {
  return {
    id: brandId<AnalysisJobId>(r.id),
    documentId: brandId<DocumentId>(r.documentId ?? ""),
    status: (text(r.status, "queued") as AnalysisJobStatus) || "queued",
    provider: text(r.provider),
    model: text(r.model),
    promptTokens: int(r.promptTokens),
    completionTokens: int(r.completionTokens),
    error: nullableText(r.error),
    startedAt: optionalInstantFrom(nullableText(r.startedAt)),
    completedAt: optionalInstantFrom(nullableText(r.completedAt)),
    createdAt: instantFrom(text(r.createdAt)),
    updatedAt: instantFrom(text(r.updatedAt)),
  };
}
