import { db } from "./schema.ts";
import type { Document, DocumentId } from "../domain/model/document.ts";
import type { ActionItem, ActionItemId } from "../domain/model/action-item.ts";
import type { AnalysisJob, AnalysisJobId } from "../domain/model/analysis-job.ts";
import type { ChatMessage, ChatMessageId } from "../domain/model/chat-message.ts";
import { getClient } from './turso-sync.ts';
import {
  documentToRow,
  documentFromRow,
  actionItemToRow,
  actionItemFromRow,
  analysisJobToRow,
  analysisJobFromRow,
  chatMessageToRow,
  chatMessageFromRow,
} from './mappers.ts';
import type {
  DocumentRow,
  ActionItemRow,
  AnalysisJobRow,
  ChatMessageRow,
} from './rows.ts';

function requireOnline(): void {
  if (!getClient()) {
    throw new Error('Cannot write while offline. Connect to the internet and try again.');
  }
}

async function tursoInsert(sql: string, args: any[]): Promise<void> {
  const client = getClient();
  if (!client) throw new Error('Cannot write while offline.');
  await client.execute({ sql, args });
}

async function tursoDelete(table: string, id: string): Promise<void> {
  const client = getClient();
  if (!client) throw new Error('Cannot write while offline.');
  await client.execute({ sql: `DELETE FROM ${table} WHERE id = ?`, args: [id] });
}

async function upsertDocumentOnTurso(doc: DocumentRow): Promise<void> {
  const tags = JSON.stringify(doc.tags || []);
  await tursoInsert(
    `INSERT OR REPLACE INTO documents (id, originalName, originalPath, storedPath, fileType, fileSize, fileHash, extractedText, markdown, summary, audience, urgency, taxRelevant, category, year, month, dateFrom, dateTo, suggestedFilename, tags, confidence, status, error, createdAt, updatedAt, syncedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [doc.id, doc.originalName, doc.originalPath, doc.storedPath, doc.fileType, doc.fileSize, doc.fileHash, doc.extractedText, doc.markdown, doc.summary, doc.audience, doc.urgency, doc.taxRelevant ? 1 : 0, doc.category, doc.year, doc.month, doc.dateFrom, doc.dateTo, doc.suggestedFilename, tags, doc.confidence, doc.status, doc.error, doc.createdAt, doc.updatedAt, doc.syncedAt],
  );
}

async function upsertActionItemOnTurso(item: ActionItemRow): Promise<void> {
  await tursoInsert(
    `INSERT OR REPLACE INTO action_items (id, documentId, text, urgency, completed, completedAt, createdAt, updatedAt, dueDate) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [item.id, item.documentId, item.text, item.urgency, item.completed ? 1 : 0, item.completedAt, item.createdAt, item.updatedAt, item.dueDate],
  );
}

async function upsertAnalysisJobOnTurso(job: AnalysisJobRow): Promise<void> {
  await tursoInsert(
    `INSERT OR REPLACE INTO analysis_jobs (id, documentId, status, provider, model, promptTokens, completionTokens, error, startedAt, completedAt, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [job.id, job.documentId, job.status, job.provider, job.model, job.promptTokens, job.completionTokens, job.error, job.startedAt, job.completedAt, job.createdAt, job.updatedAt],
  );
}

async function upsertChatMessageOnTurso(msg: ChatMessageRow): Promise<void> {
  await tursoInsert(
    `INSERT OR REPLACE INTO chat_messages (id, documentId, role, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`,
    [msg.id, msg.documentId, msg.role, msg.content, msg.createdAt, msg.updatedAt],
  );
}

export async function addDocument(doc: Document): Promise<DocumentId> {
  requireOnline();
  const row = documentToRow(doc);
  await upsertDocumentOnTurso(row);
  await db.documents.add(row);
  return doc.id;
}

export async function updateDocument(
  id: DocumentId,
  changes: Partial<DocumentRow>,
): Promise<void> {
  requireOnline();
  const existing = await db.documents.get(id);
  if (!existing) return;
  const merged: DocumentRow = {
    ...existing,
    ...changes,
    updatedAt: Temporal.Now.instant().toString(),
  };
  await upsertDocumentOnTurso(merged);
  await db.documents.put(merged);
}

export async function getDocument(id: DocumentId): Promise<Document | undefined> {
  const row = await db.documents.get(id);
  return row ? documentFromRow(row) : undefined;
}

export async function getAllDocuments(): Promise<Document[]> {
  const rows = await db.documents.orderBy("createdAt").reverse().toArray();
  return rows.map(documentFromRow);
}

export async function findDocumentByHash(
  hash: string,
): Promise<Document | undefined> {
  const row = await db.documents.where("fileHash").equals(hash).first();
  return row ? documentFromRow(row) : undefined;
}

export async function findDocumentByDropboxHash(
  hash: string,
): Promise<Document | undefined> {
  const row = await db.documents.filter(d => d.dropboxContentHash === hash).first();
  return row ? documentFromRow(row) : undefined;
}

export async function getDocumentsByCategory(
  category: string,
): Promise<Document[]> {
  const rows = await db.documents.where("category").equals(category).toArray();
  return rows.map(documentFromRow);
}

export async function getDocumentsByYear(year: number): Promise<Document[]> {
  const rows = await db.documents.where("year").equals(year).toArray();
  return rows.map(documentFromRow);
}

export async function getRecentDocuments(limit: number = 6): Promise<Document[]> {
  const rows = await db.documents.orderBy("createdAt").reverse().limit(limit).toArray();
  return rows.map(documentFromRow);
}

export async function getYearCounts(): Promise<{ year: number | null; count: number }[]> {
  const keys = (await db.documents.orderBy('year').keys()) as (number | null)[];
  const map = new Map<number | null, number>();
  for (const key of keys) {
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()].map(([year, count]) => ({ year, count }));
}

export async function getCategoryNames(): Promise<string[]> {
  const keys = (await db.documents.orderBy('category').keys()) as string[];
  return [...new Set(keys.filter(Boolean))];
}

export async function getCategoryCountsForYear(year: number | null): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const collection = year === null
    ? db.documents.filter(d => d.year === null)
    : db.documents.where('year').equals(year);
  await collection.each(d => {
    if (d.category) counts[d.category] = (counts[d.category] || 0) + 1;
  });
  return counts;
}

export async function searchDocuments(query: string): Promise<Document[]> {
  const rows = await db.documents.toArray();
  const lower = query.toLowerCase();
  return rows
    .filter(
      (d) =>
        d.originalName.toLowerCase().includes(lower) ||
        d.summary.toLowerCase().includes(lower) ||
        d.audience.toLowerCase().includes(lower) ||
        d.tags.some((t) => t.toLowerCase().includes(lower)) ||
        d.extractedText.toLowerCase().includes(lower),
    )
    .map(documentFromRow);
}

export async function addActionItem(item: ActionItem): Promise<ActionItemId> {
  requireOnline();
  const row = actionItemToRow(item);
  await upsertActionItemOnTurso(row);
  await db.actionItems.add(row);
  return item.id;
}

export async function updateActionItem(
  id: ActionItemId,
  changes: Partial<ActionItem>,
): Promise<void> {
  requireOnline();
  const existing = await db.actionItems.get(id);
  if (!existing) return;
  const merged: ActionItem = {
    ...actionItemFromRow(existing),
    ...changes,
    updatedAt: Temporal.Now.instant(),
  };
  const row = actionItemToRow(merged);
  await upsertActionItemOnTurso(row);
  await db.actionItems.put(row);
}

export async function getActionItemsByDocument(
  docId: DocumentId,
): Promise<ActionItem[]> {
  const rows = await db.actionItems.where("documentId").equals(docId).toArray();
  return rows.map(actionItemFromRow);
}

export async function getPendingActionItems(): Promise<ActionItem[]> {
  const rows = await db.actionItems.where("completed").equals(0).toArray();
  return rows
    .map(actionItemFromRow)
    .sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, low: 3 };
      return order[a.urgency] - order[b.urgency];
    });
}

export async function markActionItemDone(id: ActionItemId): Promise<void> {
  requireOnline();
  const existing = await db.actionItems.get(id);
  if (!existing) return;
  const now = Temporal.Now.instant();
  const merged: ActionItem = {
    ...actionItemFromRow(existing),
    completed: true,
    completedAt: now,
    updatedAt: now,
  };
  const row = actionItemToRow(merged);
  await upsertActionItemOnTurso(row);
  await db.actionItems.put(row);
}

export async function getAnalyzableDocuments(): Promise<Document[]> {
  const rows = await db.documents.where("status").anyOf("pending", "error").toArray();
  return rows.map(documentFromRow);
}

export async function getFailedDocuments(): Promise<Document[]> {
  const rows = await db.documents.where("status").equals("error").toArray();
  return rows.map(documentFromRow);
}

export async function deleteDocument(id: DocumentId): Promise<void> {
  requireOnline();
  const relatedItems = await db.actionItems.where('documentId').equals(id).toArray();
  const relatedJobs = await db.analysisJobs.where('documentId').equals(id).toArray();
  const relatedChat = await db.chatMessages.where('documentId').equals(id).toArray();

  await tursoDelete('documents', id);
  for (const item of relatedItems) await tursoDelete('action_items', item.id);
  for (const job of relatedJobs) await tursoDelete('analysis_jobs', job.id);
  for (const msg of relatedChat) await tursoDelete('chat_messages', msg.id);

  await db.documents.delete(id);
  await db.actionItems.where('documentId').equals(id).delete();
  await db.analysisJobs.where('documentId').equals(id).delete();
  await db.chatMessages.where('documentId').equals(id).delete();
}

export async function deleteAllDocuments(): Promise<number> {
  requireOnline();
  const all = await db.documents.toArray();
  const ids = all.map(d => d.id);

  for (const doc of all) await tursoDelete('documents', doc.id);
  const allItems = await db.actionItems.toArray();
  for (const item of allItems) await tursoDelete('action_items', item.id);
  const allJobs = await db.analysisJobs.toArray();
  for (const job of allJobs) await tursoDelete('analysis_jobs', job.id);
  const allChat = await db.chatMessages.toArray();
  for (const msg of allChat) await tursoDelete('chat_messages', msg.id);

  await db.documents.clear();
  await db.actionItems.clear();
  await db.analysisJobs.clear();
  await db.chatMessages.clear();
  return ids.length;
}

export async function resetDocumentForAnalysis(id: DocumentId): Promise<void> {
  requireOnline();
  const existing = await db.documents.get(id);
  if (!existing) return;
  const now = Temporal.Now.instant().toString();
  const status: DocumentRow['status'] = existing.markdown
    ? 'converted'
    : existing.extractedText
      ? 'imported'
      : 'pending';
  const merged: DocumentRow = {
    ...existing,
    summary: '', audience: '', urgency: 'medium', taxRelevant: false,
    category: '', year: null, month: null, dateFrom: null, dateTo: null,
    suggestedFilename: null, tags: [], confidence: 0, status,
    error: null, updatedAt: now,
  };
  await upsertDocumentOnTurso(merged);
  const relatedItems = await db.actionItems.where('documentId').equals(id).toArray();
  const relatedJobs = await db.analysisJobs.where('documentId').equals(id).toArray();
  for (const item of relatedItems) await tursoDelete('action_items', item.id);
  for (const job of relatedJobs) await tursoDelete('analysis_jobs', job.id);
  await db.actionItems.where('documentId').equals(id).delete();
  await db.analysisJobs.where('documentId').equals(id).delete();
  await db.documents.put(merged);
}

export async function addAnalysisJob(job: AnalysisJob): Promise<AnalysisJobId> {
  requireOnline();
  const row = analysisJobToRow(job);
  await upsertAnalysisJobOnTurso(row);
  await db.analysisJobs.add(row);
  return job.id;
}

export async function updateAnalysisJob(
  id: AnalysisJobId,
  changes: Partial<AnalysisJob>,
): Promise<void> {
  requireOnline();
  const existing = await db.analysisJobs.get(id);
  if (!existing) return;
  const merged: AnalysisJob = {
    ...analysisJobFromRow(existing),
    ...changes,
    updatedAt: Temporal.Now.instant(),
  };
  const row = analysisJobToRow(merged);
  await upsertAnalysisJobOnTurso(row);
  await db.analysisJobs.put(row);
}

export async function getPendingAnalysisJobs(): Promise<AnalysisJob[]> {
  const rows = await db.analysisJobs.where("status").equals("queued").toArray();
  return rows.map(analysisJobFromRow);
}

export async function getStats() {
  const docs = await db.documents.count();
  const analyzed = await db.documents
    .where("status")
    .equals("analyzed")
    .count();
  const pending = await db.documents
    .where("status")
    .anyOf("pending", "error")
    .count();
  const urgent = await db.actionItems.where("completed").equals(0).count();
  return { docs, analyzed, pending, urgent };
}

export async function getChatMessages(docId: DocumentId): Promise<ChatMessage[]> {
  const rows = await db.chatMessages
    .where('documentId')
    .equals(docId)
    .sortBy('createdAt');
  return rows.map(chatMessageFromRow);
}

export async function addChatMessage(msg: ChatMessage): Promise<ChatMessageId> {
  requireOnline();
  const row = chatMessageToRow(msg);
  await upsertChatMessageOnTurso(row);
  await db.chatMessages.add(row);
  return msg.id;
}

export async function clearChatMessages(docId: DocumentId): Promise<void> {
  requireOnline();
  const messages = await db.chatMessages.where('documentId').equals(docId).toArray();
  for (const msg of messages) await tursoDelete('chat_messages', msg.id);
  await db.chatMessages.where('documentId').equals(docId).delete();
}
