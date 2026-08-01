import Dexie, { type Table } from 'dexie';
import { brandId } from '../domain/model/id.ts';

import type { DocumentId, DocumentStatus } from '../domain/model/document.ts';
import type { ActionItemId } from '../domain/model/action-item.ts';
import type { CategoryId } from '../domain/model/category.ts';
import type { AnalysisJobId, AnalysisJobStatus } from '../domain/model/analysis-job.ts';
import type { ChatMessageId, ChatRole } from '../domain/model/chat-message.ts';
import type { PendingDeletionId } from '../domain/model/pending-deletion.ts';
import type { AppSettingsRecord, AppSettingsRecordId } from '../domain/model/app-settings.ts';
import type {
  DocumentRow,
  ActionItemRow,
  CategoryRow,
  AnalysisJobRow,
  ChatMessageRow,
  PendingDeletionRow,
  AppSettingsRow,
} from './rows.ts';

export type {
  DocumentRow,
  DocumentId,
  DocumentStatus,
  ActionItemRow,
  ActionItemId,
  CategoryRow,
  CategoryId,
  AnalysisJobRow,
  AnalysisJobId,
  AnalysisJobStatus,
  ChatMessageRow,
  ChatMessageId,
  ChatRole,
  PendingDeletionRow,
  PendingDeletionId,
  AppSettingsRecord,
  AppSettingsRecordId,
  AppSettingsRow,
};

export class DoculiumDB extends Dexie {
  documents!: Table<DocumentRow, DocumentId>;
  actionItems!: Table<ActionItemRow, ActionItemId>;
  categories!: Table<CategoryRow, CategoryId>;
  analysisJobs!: Table<AnalysisJobRow, AnalysisJobId>;
  chatMessages!: Table<ChatMessageRow, ChatMessageId>;
  pendingDeletions!: Table<PendingDeletionRow, PendingDeletionId>;
  appSettings!: Table<AppSettingsRow, AppSettingsRecordId>;

  constructor() {
    super('doculium');

    this.version(4).stores({
      documents: 'id, fileHash, category, year, urgency, status, createdAt, originalName',
      actionItems: 'id, documentId, urgency, completed, createdAt',
      categories: 'id, name, isBuiltIn, order',
      analysisJobs: 'id, documentId, status, createdAt',
      chatMessages: 'id, documentId, createdAt',
      pendingDeletions: 'id, tableName, createdAt',
    }).upgrade(async tx => {
      const now = new Date().toISOString();
      await tx.table('actionItems').toCollection().modify(item => { item.updatedAt = now; });
      await tx.table('categories').toCollection().modify(item => { item.updatedAt = now; });
      await tx.table('analysisJobs').toCollection().modify(item => { item.updatedAt = now; });
      await tx.table('chatMessages').toCollection().modify(item => { item.updatedAt = now; });
    });

    this.version(5).stores({
      documents: 'id, fileHash, category, year, urgency, status, createdAt, originalName',
      actionItems: 'id, documentId, urgency, completed, createdAt',
      categories: 'id, name, isBuiltIn, order',
      analysisJobs: 'id, documentId, status, createdAt',
      chatMessages: 'id, documentId, createdAt',
      pendingDeletions: 'id, tableName, createdAt',
      appSettings: 'id, updatedAt',
    });
  }
}

export const db = new DoculiumDB();

export async function getDefaultCategories(): Promise<CategoryRow[]> {
  const now = Temporal.Now.instant().toString();
  const id = (s: string) => brandId<CategoryId>(s);
  return [
    { id: id('cat-home'), name: 'Home', icon: '🏠', color: 'primary', isBuiltIn: true, order: 0, createdAt: now, updatedAt: now },
    { id: id('cat-education'), name: 'Education', icon: '🎓', color: 'secondary', isBuiltIn: true, order: 1, createdAt: now, updatedAt: now },
    { id: id('cat-car'), name: 'Car', icon: '🚗', color: 'error', isBuiltIn: true, order: 2, createdAt: now, updatedAt: now },
    { id: id('cat-medical'), name: 'Medical', icon: '🏥', color: 'success', isBuiltIn: true, order: 3, createdAt: now, updatedAt: now },
    { id: id('cat-misc'), name: 'Misc', icon: '📋', color: 'ghost', isBuiltIn: true, order: 4, createdAt: now, updatedAt: now },
    { id: id('cat-work'), name: 'Work', icon: '💼', color: 'warning', isBuiltIn: true, order: 5, createdAt: now, updatedAt: now },
  ];
}
