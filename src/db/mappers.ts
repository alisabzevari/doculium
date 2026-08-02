import { brandMarkdown } from '../domain/model/markdown.ts';
import type { Markdown } from '../domain/model/markdown.ts';
import type { Document, DocumentId } from '../domain/model/document.ts';
import type { AnalysisResult } from '../domain/model/analysis-result.ts';
import type { AnalysisError } from '../domain/model/analysis-error.ts';
import type { ActionItem } from '../domain/model/action-item.ts';
import type { Category } from '../domain/model/category.ts';
import type { AnalysisJob } from '../domain/model/analysis-job.ts';
import type { ChatMessage } from '../domain/model/chat-message.ts';
import type { PendingDeletion } from '../domain/model/pending-deletion.ts';
import type { AppSettingsRecord } from '../domain/model/app-settings.ts';
import type {
  DocumentRow,
  ActionItemRow,
  CategoryRow,
  AnalysisJobRow,
  ChatMessageRow,
  PendingDeletionRow,
  AppSettingsRow,
} from './rows.ts';

function instantFrom(value: string): Temporal.Instant {
  return Temporal.Instant.from(value);
}

function instantTo(instant: Temporal.Instant): string {
  return instant.toString();
}

function optionalInstantFrom(value: string | null): Temporal.Instant | null {
  if (value === null || value === '') return null;
  return Temporal.Instant.from(value);
}

function optionalInstantTo(instant: Temporal.Instant | null): string | null {
  return instant === null ? null : instant.toString();
}

function plainDateFrom(value: string | null): Temporal.PlainDate | null {
  if (value === null || value === '') return null;
  return Temporal.PlainDate.from(value);
}

function plainDateTo(date: Temporal.PlainDate | null): string | null {
  return date === null ? null : date.toString();
}

function analysisErrorToRow(error: AnalysisError): string {
  return JSON.stringify(error);
}

function analysisErrorFromRow(value: string | null): AnalysisError {
  if (!value) return { message: 'Analysis failed', phase: 'analyzed' };
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed.message === 'string') {
      const phase = parsed.phase === 'converted' ? 'converted' : 'analyzed';
      return { message: parsed.message, phase };
    }
  } catch { /* legacy plain-string error */ }
  return { message: value, phase: 'analyzed' };
}

function resultFromRow(row: DocumentRow): AnalysisResult {
  return {
    summary: row.summary,
    audience: row.audience,
    urgency: row.urgency,
    actionItems: [],
    taxRelevant: row.taxRelevant,
    category: row.category,
    year: row.year ?? new Date().getFullYear(),
    month: row.month,
    suggestedFilename: row.suggestedFilename ?? '',
    dateFrom: plainDateFrom(row.dateFrom),
    dateTo: plainDateFrom(row.dateTo),
    tags: row.tags,
    confidence: row.confidence,
  };
}

export function documentFromRow(row: DocumentRow): Document {
  const base = {
    id: row.id,
    originalName: row.originalName,
    originalPath: row.originalPath,
    storedPath: row.storedPath,
    fileType: row.fileType,
    fileSize: row.fileSize,
    fileHash: row.fileHash,
    createdAt: instantFrom(row.createdAt),
    updatedAt: instantFrom(row.updatedAt),
    syncedAt: optionalInstantFrom(row.syncedAt),
    ...(row.dropboxContentHash !== undefined ? { dropboxContentHash: row.dropboxContentHash } : {}),
  };
  const markdown: Markdown | null = row.markdown ? brandMarkdown(row.markdown) : null;
  const extractedText = row.extractedText;

  switch (row.status) {
    case 'imported':
      return { ...base, status: 'imported', extractedText };
    case 'converted':
      return { ...base, status: 'converted', extractedText, markdown: markdown ?? brandMarkdown(extractedText) };
    case 'analyzed':
      return {
        ...base,
        status: 'analyzed',
        extractedText,
        markdown: markdown ?? brandMarkdown(extractedText),
        result: resultFromRow(row),
      };
    case 'error':
      return { ...base, status: 'error', extractedText, markdown, error: analysisErrorFromRow(row.error) };
    case 'pending':
    default:
      return { ...base, status: 'pending' };
  }
}

export function documentToRow(document: Document): DocumentRow {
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
  const extractedText = 'extractedText' in document ? document.extractedText : '';
  const markdown = 'markdown' in document && document.markdown ? document.markdown : null;
  const result = document.status === 'analyzed' ? document.result : null;
  const error = document.status === 'error' ? analysisErrorToRow(document.error) : null;
  return {
    ...base,
    extractedText,
    markdown,
    summary: result?.summary ?? '',
    audience: result?.audience ?? '',
    urgency: result?.urgency ?? 'medium',
    taxRelevant: result?.taxRelevant ?? false,
    category: result?.category ?? '',
    year: result?.year ?? null,
    month: result?.month ?? null,
    dateFrom: plainDateTo(result?.dateFrom ?? null),
    dateTo: plainDateTo(result?.dateTo ?? null),
    suggestedFilename: result?.suggestedFilename ?? null,
    tags: result?.tags ?? [],
    confidence: result?.confidence ?? 0,
    status: document.status,
    error,
    ...(document.dropboxContentHash !== undefined ? { dropboxContentHash: document.dropboxContentHash } : {}),
  };
}

export function actionItemFromRow(row: ActionItemRow): ActionItem {
  return {
    ...row,
    completedAt: optionalInstantFrom(row.completedAt),
    createdAt: instantFrom(row.createdAt),
    updatedAt: instantFrom(row.updatedAt),
    dueDate: plainDateFrom(row.dueDate),
  };
}

export function actionItemToRow(item: ActionItem): ActionItemRow {
  return {
    ...item,
    completedAt: optionalInstantTo(item.completedAt),
    createdAt: instantTo(item.createdAt),
    updatedAt: instantTo(item.updatedAt),
    dueDate: plainDateTo(item.dueDate),
  };
}

export function categoryFromRow(row: CategoryRow): Category {
  return {
    ...row,
    createdAt: instantFrom(row.createdAt),
    updatedAt: instantFrom(row.updatedAt),
  };
}

export function categoryToRow(category: Category): CategoryRow {
  return {
    ...category,
    createdAt: instantTo(category.createdAt),
    updatedAt: instantTo(category.updatedAt),
  };
}

export function analysisJobFromRow(row: AnalysisJobRow): AnalysisJob {
  return {
    ...row,
    startedAt: optionalInstantFrom(row.startedAt),
    completedAt: optionalInstantFrom(row.completedAt),
    createdAt: instantFrom(row.createdAt),
    updatedAt: instantFrom(row.updatedAt),
  };
}

export function analysisJobToRow(job: AnalysisJob): AnalysisJobRow {
  return {
    ...job,
    startedAt: optionalInstantTo(job.startedAt),
    completedAt: optionalInstantTo(job.completedAt),
    createdAt: instantTo(job.createdAt),
    updatedAt: instantTo(job.updatedAt),
  };
}

export function chatMessageFromRow(row: ChatMessageRow): ChatMessage {
  return {
    ...row,
    createdAt: instantFrom(row.createdAt),
    updatedAt: instantFrom(row.updatedAt),
  };
}

export function chatMessageToRow(message: ChatMessage): ChatMessageRow {
  return {
    ...message,
    createdAt: instantTo(message.createdAt),
    updatedAt: instantTo(message.updatedAt),
  };
}

export function pendingDeletionFromRow(row: PendingDeletionRow): PendingDeletion {
  return {
    ...row,
    createdAt: instantFrom(row.createdAt),
  };
}

export function pendingDeletionToRow(deletion: PendingDeletion): PendingDeletionRow {
  return {
    ...deletion,
    createdAt: instantTo(deletion.createdAt),
  };
}

export function appSettingsFromRow(row: AppSettingsRow): AppSettingsRecord {
  return {
    ...row,
    updatedAt: instantFrom(row.updatedAt),
  };
}

export function appSettingsToRow(settings: AppSettingsRecord): AppSettingsRow {
  return {
    ...settings,
    updatedAt: instantTo(settings.updatedAt),
  };
}
