import type { Urgency } from '../domain/model/common.ts';
import type { DocumentId, DocumentStatus } from '../domain/model/document.ts';
import type { ActionItemId } from '../domain/model/action-item.ts';
import type { CategoryId } from '../domain/model/category.ts';
import type { AnalysisJobId, AnalysisJobStatus } from '../domain/model/analysis-job.ts';
import type { ChatMessageId, ChatRole } from '../domain/model/chat-message.ts';
import type { PendingDeletionId } from '../domain/model/pending-deletion.ts';
import type { AppSettingsRecordId } from '../domain/model/app-settings.ts';

export interface DocumentRow {
  id: DocumentId;
  originalName: string;
  originalPath: string;
  storedPath: string | null;
  fileType: string;
  fileSize: number;
  fileHash: string;
  extractedText: string;
  markdown: string | null;
  summary: string;
  audience: string;
  urgency: Urgency;
  taxRelevant: boolean;
  category: string;
  year: number | null;
  month: number | null;
  dateFrom: string | null;
  dateTo: string | null;
  suggestedFilename: string | null;
  tags: string[];
  confidence: number;
  status: DocumentStatus;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  syncedAt: string | null;
  dropboxContentHash?: string;
}

export interface ActionItemRow {
  id: ActionItemId;
  documentId: DocumentId;
  text: string;
  urgency: Urgency;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dueDate: string | null;
}

export interface CategoryRow {
  id: CategoryId;
  name: string;
  icon: string;
  color: string;
  isBuiltIn: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface AnalysisJobRow {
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
}

export interface ChatMessageRow {
  id: ChatMessageId;
  documentId: DocumentId;
  role: ChatRole;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface PendingDeletionRow {
  id: PendingDeletionId;
  tableName: string;
  recordId: string;
  createdAt: string;
}

export interface AppSettingsRow {
  id: AppSettingsRecordId;
  analysisPrompt: string;
  searchPrompt: string;
  chatPrompt: string;
  improvePrompt: string;
  updatedAt: string;
}
