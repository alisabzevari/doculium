import { brandId } from "../domain/model/id.ts";
import { brandMarkdown } from "../domain/model/markdown.ts";
import type { Markdown } from "../domain/model/markdown.ts";
import type { Urgency } from "../domain/model/common.ts";
import type {
  Document,
  DocumentId,
  DocumentStatus,
} from "../domain/model/document.ts";
import type { AnalysisError } from "../domain/model/analysis-error.ts";
import type { DocumentRow } from "./rows.ts";
import {
  int,
  text,
  nullableText,
  parseJSONArray,
  instantFrom,
  optionalInstantFrom,
  plainDateFrom,
  instantTo,
  optionalInstantTo,
  plainDateTo,
  type TursoClient,
} from "./turso.ts";

const DOC_META_COLS =
  "id, originalName, originalPath, storedPath, fileType, fileSize, fileHash, extractedText, markdown, summary, audience, urgency, taxRelevant, category, year, month, dateFrom, dateTo, suggestedFilename, tags, confidence, status, error, createdAt, updatedAt, syncedAt, dropboxContentHash";
const DOC_META_PLACEHOLDERS = DOC_META_COLS.split(", ")
  .map(() => "?")
  .join(", ");

export class DocumentRepository {
  constructor(private client: TursoClient) {}

  async addDocument(doc: Document): Promise<DocumentId> {
    const row = toDocumentRow(doc);
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO documents (${DOC_META_COLS}) VALUES (${DOC_META_PLACEHOLDERS})`,
      args: documentRowValues(row),
    });
    return doc.id;
  }

  async updateDocument(
    id: DocumentId,
    changes: Partial<DocumentRow>,
  ): Promise<void> {
    const existing = await this.getRow(id);
    if (!existing) return;
    const merged: DocumentRow = {
      ...existing,
      ...changes,
      updatedAt: Temporal.Now.instant().toString(),
    };
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO documents (${DOC_META_COLS}) VALUES (${DOC_META_PLACEHOLDERS})`,
      args: documentRowValues(merged),
    });
  }

  private async getRow(id: DocumentId): Promise<DocumentRow | undefined> {
    const result = await this.client.execute({
      sql: "SELECT * FROM documents WHERE id = ?",
      args: [id],
    });
    const r = result.rows[0] as Record<string, unknown> | undefined;
    if (!r) return undefined;
    return {
      id: brandId<DocumentId>(text(r.id)),
      originalName: text(r.originalName),
      originalPath: text(r.originalPath),
      storedPath: nullableText(r.storedPath),
      fileType: text(r.fileType),
      fileSize: int(r.fileSize),
      fileHash: text(r.fileHash),
      extractedText: text(r.extractedText),
      markdown: nullableText(r.markdown),
      summary: text(r.summary),
      audience: text(r.audience),
      urgency: text(r.urgency, "medium") as Urgency,
      taxRelevant: int(r.taxRelevant) === 1,
      category: text(r.category),
      year: r.year === null || r.year === undefined ? null : int(r.year),
      month: r.month === null || r.month === undefined ? null : int(r.month),
      dateFrom: nullableText(r.dateFrom),
      dateTo: nullableText(r.dateTo),
      suggestedFilename: nullableText(r.suggestedFilename),
      tags: parseJSONArray(r.tags),
      confidence: typeof r.confidence === "number" ? r.confidence : 0,
      status: text(r.status) as DocumentStatus,
      error: nullableText(r.error),
      createdAt: text(r.createdAt),
      updatedAt: text(r.updatedAt),
      syncedAt: nullableText(r.syncedAt),
      ...(r.dropboxContentHash !== undefined && r.dropboxContentHash !== null
        ? { dropboxContentHash: text(r.dropboxContentHash) }
        : {}),
    };
  }

  async getDocument(id: DocumentId): Promise<Document | undefined> {
    const result = await this.client.execute({
      sql: "SELECT * FROM documents WHERE id = ?",
      args: [id],
    });
    const row = result.rows[0];
    return row ? mapToDocument(row as Record<string, unknown>) : undefined;
  }

  async getAllDocuments(): Promise<Document[]> {
    const result = await this.client.execute(
      "SELECT * FROM documents ORDER BY createdAt DESC",
    );
    return result.rows.map((r) => mapToDocument(r as Record<string, unknown>));
  }

  async findDocumentByHash(hash: string): Promise<Document | undefined> {
    const result = await this.client.execute({
      sql: "SELECT * FROM documents WHERE fileHash = ? LIMIT 1",
      args: [hash],
    });
    const row = result.rows[0];
    return row ? mapToDocument(row as Record<string, unknown>) : undefined;
  }

  async findDocumentByDropboxHash(hash: string): Promise<Document | undefined> {
    const result = await this.client.execute({
      sql: "SELECT * FROM documents WHERE dropboxContentHash = ? LIMIT 1",
      args: [hash],
    });
    const row = result.rows[0];
    return row ? mapToDocument(row as Record<string, unknown>) : undefined;
  }

  async getDocumentsByCategory(category: string): Promise<Document[]> {
    const result = await this.client.execute({
      sql: "SELECT * FROM documents WHERE category = ?",
      args: [category],
    });
    return result.rows.map((r) => mapToDocument(r as Record<string, unknown>));
  }

  async getDocumentsByYear(year: number): Promise<Document[]> {
    const result = await this.client.execute({
      sql: "SELECT * FROM documents WHERE year = ?",
      args: [year],
    });
    return result.rows.map((r) => mapToDocument(r as Record<string, unknown>));
  }

  async getRecentDocuments(limit: number = 6): Promise<Document[]> {
    const result = await this.client.execute({
      sql: "SELECT * FROM documents ORDER BY createdAt DESC LIMIT ?",
      args: [limit],
    });
    return result.rows.map((r) => mapToDocument(r as Record<string, unknown>));
  }

  async getAnalyzableDocuments(): Promise<Document[]> {
    const result = await this.client.execute(
      "SELECT * FROM documents WHERE status IN ('pending', 'error')",
    );
    return result.rows.map((r) => mapToDocument(r as Record<string, unknown>));
  }

  async getFailedDocuments(): Promise<Document[]> {
    const result = await this.client.execute(
      "SELECT * FROM documents WHERE status = 'error'",
    );
    return result.rows.map((r) => mapToDocument(r as Record<string, unknown>));
  }

  async getDocumentsByStatus(statuses: DocumentStatus[]): Promise<Document[]> {
    if (statuses.length === 0) return [];
    const placeholders = statuses.map(() => "?").join(", ");
    const result = await this.client.execute({
      sql: `SELECT * FROM documents WHERE status IN (${placeholders})`,
      args: statuses,
    });
    return result.rows.map((r) => mapToDocument(r as Record<string, unknown>));
  }

  async getYearCounts(): Promise<{ year: number | null; count: number }[]> {
    const result = await this.client.execute(
      "SELECT year, COUNT(*) AS count FROM documents GROUP BY year",
    );
    return result.rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        year: row.year === null ? null : int(row.year),
        count: int(row.count),
      };
    });
  }

  async getCategoryNames(): Promise<string[]> {
    const result = await this.client.execute({
      sql: "SELECT DISTINCT category FROM documents WHERE category IS NOT NULL AND category != ?",
      args: [""],
    });
    return [
      ...new Set(
        result.rows.map((r) => text((r as Record<string, unknown>).category)),
      ),
    ];
  }

  async getCategoryCountsForYear(
    year: number | null,
  ): Promise<Record<string, number>> {
    const result =
      year === null
        ? await this.client.execute(
            "SELECT category, COUNT(*) AS count FROM documents WHERE year IS NULL GROUP BY category",
          )
        : await this.client.execute({
            sql: "SELECT category, COUNT(*) AS count FROM documents WHERE year = ? GROUP BY category",
            args: [year],
          });
    const counts: Record<string, number> = {};
    for (const r of result.rows) {
      const row = r as Record<string, unknown>;
      const cat = text(row.category);
      if (cat) counts[cat] = int(row.count);
    }
    return counts;
  }

  async searchDocuments(query: string): Promise<Document[]> {
    const result = await this.client.execute("SELECT * FROM documents");
    const lower = query.toLowerCase();
    return result.rows
      .map((r) => r as Record<string, unknown>)
      .filter(
        (d) =>
          text(d.originalName).toLowerCase().includes(lower) ||
          text(d.summary).toLowerCase().includes(lower) ||
          text(d.audience).toLowerCase().includes(lower) ||
          parseJSONArray(d.tags).some((t) => t.toLowerCase().includes(lower)) ||
          text(d.extractedText).toLowerCase().includes(lower),
      )
      .map((row) => mapToDocument(row));
  }

  async deleteDocument(id: DocumentId): Promise<void> {
    await this.client.batch([
      { sql: "DELETE FROM documents WHERE id = ?", args: [id] },
      { sql: "DELETE FROM action_items WHERE documentId = ?", args: [id] },
      { sql: "DELETE FROM analysis_jobs WHERE documentId = ?", args: [id] },
      { sql: "DELETE FROM chat_messages WHERE documentId = ?", args: [id] },
    ]);
  }

  async deleteAllDocuments(): Promise<number> {
    const result = await this.client.execute(
      "SELECT COUNT(*) AS count FROM documents",
    );
    const count = int(
      result.rows[0] ? (result.rows[0] as Record<string, unknown>).count : 0,
    );
    await this.client.batch([
      { sql: "DELETE FROM documents" },
      { sql: "DELETE FROM action_items" },
      { sql: "DELETE FROM analysis_jobs" },
      { sql: "DELETE FROM chat_messages" },
    ]);
    return count;
  }

  async resetDocumentForAnalysis(id: DocumentId): Promise<void> {
    const existing = await this.getDocument(id);
    if (!existing) return;
    const row = toDocumentRow(existing);
    const now = Temporal.Now.instant().toString();
    const status: DocumentRow["status"] = row.markdown
      ? "converted"
      : row.extractedText
        ? "imported"
        : "pending";
    const merged: DocumentRow = {
      ...row,
      summary: "",
      audience: "",
      urgency: "medium",
      taxRelevant: false,
      category: "",
      year: null,
      month: null,
      dateFrom: null,
      dateTo: null,
      suggestedFilename: null,
      tags: [],
      confidence: 0,
      status,
      error: null,
      updatedAt: now,
    };
    await this.client.batch([
      {
        sql: `INSERT OR REPLACE INTO documents (${DOC_META_COLS}) VALUES (${DOC_META_PLACEHOLDERS})`,
        args: documentRowValues(merged),
      },
      { sql: "DELETE FROM action_items WHERE documentId = ?", args: [id] },
      { sql: "DELETE FROM analysis_jobs WHERE documentId = ?", args: [id] },
    ]);
  }

  async getStats(): Promise<{
    docs: number;
    analyzed: number;
    pending: number;
    urgent: number;
  }> {
    const docs = await this.client.execute(
      "SELECT COUNT(*) AS count FROM documents",
    );
    const analyzed = await this.client.execute(
      "SELECT COUNT(*) AS count FROM documents WHERE status = 'analyzed'",
    );
    const pending = await this.client.execute(
      "SELECT COUNT(*) AS count FROM documents WHERE status IN ('pending', 'error')",
    );
    const urgent = await this.client.execute(
      "SELECT COUNT(*) AS count FROM action_items WHERE completed = 0",
    );
    const count = (rows: unknown[]) =>
      int(rows[0] ? (rows[0] as Record<string, unknown>).count : 0);
    return {
      docs: count(docs.rows),
      analyzed: count(analyzed.rows),
      pending: count(pending.rows),
      urgent: count(urgent.rows),
    };
  }
}

// ── document mappers ──────────────────────────────────────────────────────────

function toDocumentRow(document: Document): DocumentRow {
  const base = {
    id: document.id,
    originalName: document.originalName,
    originalPath: document.originalPath,
    storedPath: document.storedPath,
    fileType: document.fileType,
    fileSize: document.fileSize,
    fileHash: document.fileHash,
    createdAt: instantTo(document.createdAt),
    updatedAt: instantTo(document.updatedAt),
    syncedAt: optionalInstantTo(document.syncedAt),
  };
  const extractedText =
    "extractedText" in document ? document.extractedText : "";
  const markdown =
    "markdown" in document && document.markdown ? document.markdown : null;
  const result = document.status === "analyzed" ? document.result : null;
  const error =
    document.status === "error" ? analysisErrorToRow(document.error) : null;
  return {
    ...base,
    extractedText,
    markdown,
    summary: result?.summary ?? "",
    audience: result?.audience ?? "",
    urgency: result?.urgency ?? "medium",
    taxRelevant: result?.taxRelevant ?? false,
    category: result?.category ?? "",
    year: result?.year ?? null,
    month: result?.month ?? null,
    dateFrom: plainDateTo(result?.dateFrom ?? null),
    dateTo: plainDateTo(result?.dateTo ?? null),
    suggestedFilename: result?.suggestedFilename ?? null,
    tags: result?.tags ?? [],
    confidence: result?.confidence ?? 0,
    status: document.status,
    error,
    ...(document.dropboxContentHash !== undefined
      ? { dropboxContentHash: document.dropboxContentHash }
      : {}),
  };
}

function documentRowValues(row: DocumentRow): unknown[] {
  return [
    row.id,
    row.originalName,
    row.originalPath,
    row.storedPath,
    row.fileType,
    int(row.fileSize),
    row.fileHash,
    row.extractedText,
    row.markdown,
    row.summary,
    row.audience,
    row.urgency,
    row.taxRelevant ? 1 : 0,
    row.category,
    row.year,
    row.month,
    row.dateFrom,
    row.dateTo,
    row.suggestedFilename,
    JSON.stringify(row.tags ?? []),
    row.confidence,
    row.status,
    row.error,
    row.createdAt,
    row.updatedAt,
    row.syncedAt,
    row.dropboxContentHash ?? null,
  ];
}

function analysisErrorToRow(error: AnalysisError): string {
  return JSON.stringify(error);
}

function analysisErrorFrom(value: string | null): AnalysisError {
  if (!value) return { message: "Analysis failed", phase: "analyzed" };
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed.message === "string") {
      return {
        message: parsed.message,
        phase: parsed.phase === "converted" ? "converted" : "analyzed",
      };
    }
  } catch {
    /* legacy plain-string error */
  }
  return { message: value, phase: "analyzed" };
}

function mapToDocument(r: Record<string, unknown>): Document {
  const status = (text(r.status) || "pending") as DocumentStatus;
  const extractedText = text(r.extractedText);
  const markdown: Markdown | null = r.markdown
    ? brandMarkdown(text(r.markdown))
    : null;
  const base = {
    id: brandId<DocumentId>(r.id),
    originalName: text(r.originalName),
    originalPath: text(r.originalPath),
    storedPath: nullableText(r.storedPath),
    fileType: text(r.fileType),
    fileSize: int(r.fileSize),
    fileHash: text(r.fileHash),
    createdAt: instantFrom(text(r.createdAt)),
    updatedAt: instantFrom(text(r.updatedAt)),
    syncedAt: optionalInstantFrom(nullableText(r.syncedAt)),
    ...(r.dropboxContentHash !== null && r.dropboxContentHash !== undefined
      ? { dropboxContentHash: text(r.dropboxContentHash) }
      : {}),
  };

  if (status === "imported") return { ...base, status, extractedText };
  if (status === "converted") {
    return {
      ...base,
      status,
      extractedText,
      markdown: markdown ?? brandMarkdown(extractedText),
    };
  }
  if (status === "analyzed") {
    return {
      ...base,
      status,
      extractedText,
      markdown: markdown ?? brandMarkdown(extractedText),
      result: {
        summary: text(r.summary),
        audience: text(r.audience),
        urgency: text(r.urgency, "medium") as Urgency,
        actionItems: [],
        taxRelevant: int(r.taxRelevant) === 1,
        category: text(r.category),
        year:
          r.year === null || r.year === undefined
            ? new Date().getFullYear()
            : int(r.year),
        month: r.month === null || r.month === undefined ? null : int(r.month),
        suggestedFilename: nullableText(r.suggestedFilename) ?? "",
        dateFrom: plainDateFrom(nullableText(r.dateFrom)),
        dateTo: plainDateFrom(nullableText(r.dateTo)),
        tags: parseJSONArray(r.tags),
        confidence: typeof r.confidence === "number" ? r.confidence : 0,
      },
    };
  }
  if (status === "error") {
    return {
      ...base,
      status,
      extractedText,
      markdown,
      error: analysisErrorFrom(nullableText(r.error)),
    };
  }
  return { ...base, status: "pending" };
}
