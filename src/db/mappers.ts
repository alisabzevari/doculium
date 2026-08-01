import type { Document, DocumentId } from '../domain/model/document.ts';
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

export function documentFromRow(row: DocumentRow): Document {
  return {
    ...row,
    dateFrom: plainDateFrom(row.dateFrom),
    dateTo: plainDateFrom(row.dateTo),
    createdAt: instantFrom(row.createdAt),
    updatedAt: instantFrom(row.updatedAt),
    syncedAt: optionalInstantFrom(row.syncedAt),
  };
}

export function documentToRow(document: Document): DocumentRow {
  return {
    ...document,
    dateFrom: plainDateTo(document.dateFrom),
    dateTo: plainDateTo(document.dateTo),
    createdAt: instantTo(document.createdAt),
    updatedAt: instantTo(document.updatedAt),
    syncedAt: optionalInstantTo(document.syncedAt),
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
