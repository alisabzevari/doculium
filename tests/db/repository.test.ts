import { describe, it, expect, beforeEach } from 'vitest';
import { createClient } from '@libsql/client';
import {
  createRepositories,
  type Repositories,
  type TursoClient,
} from '../../src/db/repository.ts';
import { brandId } from '../../src/domain/model/id.ts';
import { brandMarkdown } from '../../src/domain/model/markdown.ts';
import type { Document, DocumentId } from '../../src/domain/model/document.ts';
import type { ActionItem, ActionItemId } from '../../src/domain/model/action-item.ts';
import type { Category, CategoryId } from '../../src/domain/model/category.ts';
import type { AnalysisJob, AnalysisJobId } from '../../src/domain/model/analysis-job.ts';
import type { ChatMessage, ChatMessageId } from '../../src/domain/model/chat-message.ts';
import type { AppSettingsRecord, AppSettingsRecordId } from '../../src/domain/model/app-settings.ts';
import type { AnalysisResult } from '../../src/domain/model/analysis-result.ts';

const DEFAULT_APP_SETTINGS_ID = brandId<AppSettingsRecordId>('default');

describe('Repositories', () => {
  let repos: Repositories;

  beforeEach(async () => {
    const client = createClient({ url: ':memory:' });
    repos = createRepositories(client as unknown as TursoClient);
    await repos.migration.migrate();
  });

  // ── migration ───────────────────────────────────────────────────────────────
  describe('migration', () => {
    it('idempotently creates all tables', async () => {
      await expect(repos.migration.migrate()).resolves.toBeUndefined();
      await expect(repos.migration.migrate()).resolves.toBeUndefined();
    });
  });

  // ── documents ───────────────────────────────────────────────────────────────
  describe('documents', () => {
    it('adds then reads back a fully-analyzed document', async () => {
      const doc = makeDocument();
      await repos.documents.addDocument(doc);
      const back = await repos.documents.getDocument(doc.id);
      expect(back).toBeDefined();
      if (back?.status !== 'analyzed') throw new Error('unexpected status');
      expect(back.originalName).toBe('bank-statement.pdf');
      expect(back.fileSize).toBe(1234);
      expect(back.fileHash).toBe('abc123');
      expect(back.result.summary).toBe('June bank statement');
      expect(back.result.tags).toEqual(['bank', 'statement']);
      expect(back.result.dateFrom?.toString()).toBe('2026-06-01');
      expect(back.result.dateTo?.toString()).toBe('2026-06-30');
      expect(back.createdAt.toString()).toBe('2026-06-30T12:00:00Z');
    });

    it('reads back a pending document without result fields', async () => {
      await repos.documents.addDocument(makeDocument({ status: 'pending' }));
      const back = await repos.documents.getDocument(brandId<DocumentId>('doc-1'));
      expect(back?.status).toBe('pending');
    });

    it('reads back an imported document with extracted text', async () => {
      await repos.documents.addDocument(makeDocument({ status: 'imported', extractedText: 'hello world' }));
      const back = await repos.documents.getDocument(brandId<DocumentId>('doc-1'));
      expect(back?.status).toBe('imported');
      if (back?.status !== 'imported') throw new Error('unexpected');
      expect(back.extractedText).toBe('hello world');
    });

    it('reads back a converted document with markdown', async () => {
      await repos.documents.addDocument(makeDocument({ status: 'converted', extractedText: 'text', markdown: brandMarkdown('# md') }));
      const back = await repos.documents.getDocument(brandId<DocumentId>('doc-1'));
      expect(back?.status).toBe('converted');
      if (back?.status !== 'converted') throw new Error('unexpected');
      expect(back.markdown).toBe('# md');
    });

    it('reads back an error document with a structured error', async () => {
      await repos.documents.addDocument(
        makeDocument({ status: 'error', error: { message: 'boom', phase: 'analyzed' } }),
      );
      const back = await repos.documents.getDocument(brandId<DocumentId>('doc-1'));
      expect(back?.status).toBe('error');
      if (back?.status !== 'error') throw new Error('unexpected');
      expect(back.error.message).toBe('boom');
      expect(back.error.phase).toBe('analyzed');
    });

    it('preserves dropboxContentHash on round-trip', async () => {
      await repos.documents.addDocument(makeDocument({ dropboxContentHash: 'dbx-1' }));
      const back = await repos.documents.getDocument(brandId<DocumentId>('doc-1'));
      expect(back?.dropboxContentHash).toBe('dbx-1');
    });

    it('returns undefined for a missing document', async () => {
      expect(await repos.documents.getDocument(brandId<DocumentId>('nope'))).toBeUndefined();
    });

    it('returns all documents ordered by createdAt desc', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a'), originalName: 'a', createdAt: Temporal.Instant.from('2026-01-01T00:00:00Z'), status: 'pending' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b'), originalName: 'b', createdAt: Temporal.Instant.from('2026-03-01T00:00:00Z'), status: 'pending' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('c'), originalName: 'c', createdAt: Temporal.Instant.from('2026-02-01T00:00:00Z'), status: 'pending' }));
      const all = await repos.documents.getAllDocuments();
      expect(all.map((d) => d.id)).toEqual(['b', 'c', 'a']);
    });

    it('finds documents by file hash', async () => {
      await repos.documents.addDocument(makeDocument({ fileHash: 'hashA' }));
      expect((await repos.documents.findDocumentByHash('hashA'))?.id).toBe('doc-1');
      expect(await repos.documents.findDocumentByHash('missing')).toBeUndefined();
    });

    it('finds documents by dropbox hash', async () => {
      await repos.documents.addDocument(makeDocument({ dropboxContentHash: 'dbxA' }));
      expect((await repos.documents.findDocumentByDropboxHash('dbxA'))?.id).toBe('doc-1');
      expect(await repos.documents.findDocumentByDropboxHash('missing')).toBeUndefined();
    });

    it('filters documents by category', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a') }, { category: 'Travel' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b') }, { category: 'Home' }));
      const travel = await repos.documents.getDocumentsByCategory('Travel');
      expect(travel.map((d) => d.id)).toEqual(['a']);
    });

    it('filters documents by year', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a') }, { year: 2025 }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b') }, { year: 2026 }));
      const y2025 = await repos.documents.getDocumentsByYear(2025);
      expect(y2025.map((d) => d.id)).toEqual(['a']);
    });

    it('returns recent documents limited to N', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a'), createdAt: Temporal.Instant.from('2026-01-01T00:00:00Z'), status: 'pending' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b'), createdAt: Temporal.Instant.from('2026-03-01T00:00:00Z'), status: 'pending' }));
      const recent = await repos.documents.getRecentDocuments(1);
      expect(recent).toHaveLength(1);
      expect(recent[0].id).toBe('b');
      expect(await repos.documents.getRecentDocuments()).toHaveLength(2);
    });

    it('returns analyzable documents (pending and error)', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a'), status: 'pending' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b'), status: 'error', error: { message: 'x', phase: 'analyzed' } }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('c'), status: 'analyzed' }));
      const analyzable = await repos.documents.getAnalyzableDocuments();
      expect(analyzable.map((d) => d.id).sort()).toEqual(['a', 'b']);
    });

    it('returns only failed (error) documents', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a'), status: 'error', error: { message: 'x', phase: 'converted' } }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b'), status: 'pending' }));
      const failed = await repos.documents.getFailedDocuments();
      expect(failed.map((d) => d.id)).toEqual(['a']);
    });

    it('counts documents grouped by year (nulls included)', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a') }, { year: 2025 }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b') }, { year: 2025 }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('c') }, { year: 2026 }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('d'), status: 'pending' }));
      const counts = await repos.documents.getYearCounts();
      expect(counts).toContainEqual({ year: 2025, count: 2 });
      expect(counts).toContainEqual({ year: 2026, count: 1 });
      expect(counts).toContainEqual({ year: null, count: 1 });
    });

    it('lists distinct non-empty category names', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a') }, { category: 'Home' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b') }, { category: 'Home' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('c') }, { category: 'Travel' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('d'), status: 'pending' }));
      const names = await repos.documents.getCategoryNames();
      expect(names.sort()).toEqual(['Home', 'Travel']);
    });

    it('counts documents per category for a given year', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a') }, { category: 'Home', year: 2025 }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b') }, { category: 'Home', year: 2025 }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('c') }, { category: 'Travel', year: 2026 }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('d') }, { category: 'Travel', year: 2026 }));
      const y2025 = await repos.documents.getCategoryCountsForYear(2025);
      expect(y2025).toEqual({ Home: 2 });
      const y2026 = await repos.documents.getCategoryCountsForYear(2026);
      expect(y2026).toEqual({ Travel: 2 });
    });

    it('counts documents per category for null year (uncategorized)', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('d'), status: 'pending' }));
      const none = await repos.documents.getCategoryCountsForYear(null);
      expect(none).toEqual({});
    });

    it('searches across name, summary, audience, tags, and text', async () => {
      const analyzed = makeDocument() as Extract<Document, { status: 'analyzed' }>;
      await repos.documents.addDocument({
        ...analyzed,
        result: { ...analyzed.result, summary: 'electricity bill', audience: 'landlord', tags: ['rent'] },
      });
      expect((await repos.documents.searchDocuments('electricity')).map((d) => d.id)).toEqual(['doc-1']);
      expect((await repos.documents.searchDocuments('landlord')).length).toBe(1);
      expect((await repos.documents.searchDocuments('rent')).length).toBe(1);
      expect((await repos.documents.searchDocuments('line one')).length).toBe(1);
    });

    it('search is case-insensitive and returns nothing when unmatched', async () => {
      await repos.documents.addDocument(makeDocument());
      expect((await repos.documents.searchDocuments('JUNE')).length).toBe(1);
      expect(await repos.documents.searchDocuments('zzz')).toEqual([]);
    });

    it('updates a document and bumps updatedAt', async () => {
      await repos.documents.addDocument(makeDocument());
      const docId = brandId<DocumentId>('doc-1');
      const before = await repos.documents.getDocument(docId);
      await repos.documents.updateDocument(docId, { originalName: 'renamed.pdf' });
      const after = await repos.documents.getDocument(docId);
      expect(after?.originalName).toBe('renamed.pdf');
      expect(after?.updatedAt.epochMilliseconds).toBeGreaterThanOrEqual(before!.updatedAt.epochMilliseconds);
    });

    it('updateDocument is a no-op for a missing document', async () => {
      await expect(repos.documents.updateDocument(brandId<DocumentId>('nope'), { summary: 'x' })).resolves.toBeUndefined();
    });

    it('updateDocument preserves a null year on legacy rows', async () => {
      const client = createClient({ url: ':memory:' });
      const local = createRepositories(client as unknown as TursoClient);
      await local.migration.migrate();
      await local.documents.addDocument(makeDocument());
      const docId = brandId<DocumentId>('doc-1');
      await client.execute("UPDATE documents SET year = NULL WHERE id = ?", [docId]);
      await local.documents.updateDocument(docId, { summary: 'changed' });
      const raw = await client.execute("SELECT year FROM documents WHERE id = ?", [docId]);
      expect((raw.rows[0] as Record<string, unknown>).year).toBeNull();
    });

    it('cascade-deletes related rows on deleteDocument', async () => {
      await repos.documents.addDocument(makeDocument());
      await repos.actionItems.addActionItem(makeActionItem());
      await repos.analysisJobs.addAnalysisJob(makeAnalysisJob());
      await repos.chatMessages.addChatMessage(makeChatMessage());
      const docId = brandId<DocumentId>('doc-1');
      await repos.documents.deleteDocument(docId);
      expect(await repos.documents.getDocument(docId)).toBeUndefined();
      expect(await repos.actionItems.getActionItemsByDocument(docId)).toHaveLength(0);
      expect(await repos.analysisJobs.getPendingAnalysisJobs()).toHaveLength(0);
      expect(await repos.chatMessages.getChatMessages(docId)).toHaveLength(0);
    });

    it('deleteAllDocuments clears every table and returns the prior count', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a'), status: 'pending' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b'), status: 'pending' }));
      await repos.actionItems.addActionItem(makeActionItem({ documentId: brandId<DocumentId>('a') }));
      const deleted = await repos.documents.deleteAllDocuments();
      expect(deleted).toBe(2);
      expect(await repos.documents.getAllDocuments()).toEqual([]);
      expect(await repos.actionItems.getActionItemsByDocument(brandId<DocumentId>('a'))).toHaveLength(0);
    });

    it('resetDocumentForAnalysis clears analyzed result back to converted', async () => {
      await repos.documents.addDocument(makeDocument());
      const docId = brandId<DocumentId>('doc-1');
      await repos.actionItems.addActionItem(makeActionItem());
      await repos.documents.resetDocumentForAnalysis(docId);
      const back = await repos.documents.getDocument(docId);
      expect(back?.status).toBe('converted');
      if (back?.status !== 'converted') throw new Error('unexpected');
      expect(back.markdown).toContain('June');
      // related rows removed
      expect(await repos.actionItems.getActionItemsByDocument(docId)).toHaveLength(0);
    });

    it('resetDocumentForAnalysis maps pending when no text or markdown', async () => {
      await repos.documents.addDocument(makeDocument({ status: 'pending' }));
      const docId = brandId<DocumentId>('doc-1');
      await repos.documents.resetDocumentForAnalysis(docId);
      expect((await repos.documents.getDocument(docId))?.status).toBe('pending');
    });

    it('resetDocumentForAnalysis is a no-op for a missing document', async () => {
      await expect(repos.documents.resetDocumentForAnalysis(brandId<DocumentId>('nope'))).resolves.toBeUndefined();
    });

    it('computes stats across documents and action items', async () => {
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('a'), status: 'analyzed' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('b'), status: 'pending' }));
      await repos.documents.addDocument(makeDocument({ id: brandId<DocumentId>('c'), status: 'error', error: { message: 'x', phase: 'analyzed' } }));
      await repos.actionItems.addActionItem(makeActionItem({ completed: false }));
      await repos.actionItems.addActionItem(makeActionItem({ id: brandId<ActionItemId>('done'), completed: true }));
      const stats = await repos.documents.getStats();
      expect(stats).toEqual({ docs: 3, analyzed: 1, pending: 2, urgent: 1 });
    });

    it('getStats is all zeros on an empty database', async () => {
      expect(await repos.documents.getStats()).toEqual({ docs: 0, analyzed: 0, pending: 0, urgent: 0 });
    });
  });

  // ── action items ────────────────────────────────────────────────────────────
  describe('action items', () => {
    it('adds then reads back an action item', async () => {
      await repos.actionItems.addActionItem(makeActionItem({
        dueDate: Temporal.PlainDate.from('2026-07-01'),
      }));
      const items = await repos.actionItems.getActionItemsByDocument(brandId<DocumentId>('doc-1'));
      expect(items).toHaveLength(1);
      const item = items[0];
      expect(item.text).toBe('Pay the bill');
      expect(item.urgency).toBe('high');
      expect(item.completed).toBe(false);
      expect(item.completedAt).toBeNull();
      expect(item.dueDate?.toString()).toBe('2026-07-01');
    });

    it('returns pending items sorted by urgency (critical first)', async () => {
      await repos.actionItems.addActionItem(makeActionItem({ id: brandId<ActionItemId>('i1'), urgency: 'low' }));
      await repos.actionItems.addActionItem(makeActionItem({ id: brandId<ActionItemId>('i2'), urgency: 'critical' }));
      await repos.actionItems.addActionItem(makeActionItem({ id: brandId<ActionItemId>('i3'), urgency: 'medium' }));
      const pending = await repos.actionItems.getPendingActionItems();
      expect(pending.map((p) => p.id)).toEqual(['i2', 'i3', 'i1']);
    });

    it('excludes completed items from pending', async () => {
      await repos.actionItems.addActionItem(makeActionItem({ completed: true }));
      expect(await repos.actionItems.getPendingActionItems()).toHaveLength(0);
    });

    it('marks an item done and records completedAt', async () => {
      await repos.actionItems.addActionItem(makeActionItem());
      const id = brandId<ActionItemId>('item-1');
      await repos.actionItems.markActionItemDone(id);
      const items = await repos.actionItems.getActionItemsByDocument(brandId<DocumentId>('doc-1'));
      const done = items.find((i) => i.id === id)!;
      expect(done.completed).toBe(true);
      expect(done.completedAt).not.toBeNull();
      expect(await repos.actionItems.getPendingActionItems()).toHaveLength(0);
    });

    it('markActionItemDone is a no-op for a missing item', async () => {
      await expect(repos.actionItems.markActionItemDone(brandId<ActionItemId>('nope'))).resolves.toBeUndefined();
    });

    it('updates fields and bumps updatedAt', async () => {
      await repos.actionItems.addActionItem(makeActionItem());
      const id = brandId<ActionItemId>('item-1');
      const before = (await repos.actionItems.getActionItemsByDocument(brandId<DocumentId>('doc-1')))[0];
      await repos.actionItems.updateActionItem(id, { text: 'updated text' });
      const after = (await repos.actionItems.getActionItemsByDocument(brandId<DocumentId>('doc-1')))[0];
      expect(after.text).toBe('updated text');
      expect(after.updatedAt.epochMilliseconds).toBeGreaterThanOrEqual(before.updatedAt.epochMilliseconds);
    });

    it('scopes items to the requested document', async () => {
      await repos.actionItems.addActionItem(makeActionItem({ documentId: brandId<DocumentId>('doc-1') }));
      await repos.actionItems.addActionItem(makeActionItem({ id: brandId<ActionItemId>('other'), documentId: brandId<DocumentId>('doc-2') }));
      const doc1 = await repos.actionItems.getActionItemsByDocument(brandId<DocumentId>('doc-1'));
      const doc2 = await repos.actionItems.getActionItemsByDocument(brandId<DocumentId>('doc-2'));
      expect(doc1.map((i) => i.id)).toEqual(['item-1']);
      expect(doc2.map((i) => i.id)).toEqual(['other']);
    });
  });

  // ── categories ──────────────────────────────────────────────────────────────
  describe('categories', () => {
    it('adds then reads back a category', async () => {
      await repos.categories.addCategory(makeCategory({ icon: '', color: '' }));
      const cats = await repos.categories.getAllCategories();
      expect(cats).toHaveLength(1);
      expect(cats[0].name).toBe('Home');
      expect(cats[0].icon).toBe('');
      expect(cats[0].color).toBe('');
      expect(cats[0].isBuiltIn).toBe(true);
    });

    it('round-trips icon, color, and built-in flag', async () => {
      await repos.categories.addCategory(makeCategory({ icon: '🏠', color: 'primary', isBuiltIn: false }));
      const cats = await repos.categories.getAllCategories();
      expect(cats[0].icon).toBe('🏠');
      expect(cats[0].color).toBe('primary');
      expect(cats[0].isBuiltIn).toBe(false);
    });

    it('orders categories by the "order" column ascending', async () => {
      await repos.categories.addCategory(makeCategory({ id: brandId<CategoryId>('b'), order: 1, name: 'B' }));
      await repos.categories.addCategory(makeCategory({ id: brandId<CategoryId>('a'), order: 0, name: 'A' }));
      expect((await repos.categories.getAllCategories()).map((c) => c.name)).toEqual(['A', 'B']);
    });

    it('counts categories', async () => {
      expect(await repos.categories.getCategoryCount()).toBe(0);
      await repos.categories.addCategory(makeCategory());
      await repos.categories.addCategory(makeCategory({ id: brandId<CategoryId>('b'), name: 'B' }));
      expect(await repos.categories.getCategoryCount()).toBe(2);
    });

    it('deletes a category', async () => {
      await repos.categories.addCategory(makeCategory());
      const id = brandId<CategoryId>('cat-home');
      expect(await repos.categories.getCategoryCount()).toBe(1);
      await repos.categories.deleteCategory(id);
      expect(await repos.categories.getCategoryCount()).toBe(0);
    });
  });

  // ── analysis jobs ───────────────────────────────────────────────────────────
  describe('analysis jobs', () => {
    it('adds then reads back a queued job', async () => {
      await repos.analysisJobs.addAnalysisJob(makeAnalysisJob());
      const jobs = await repos.analysisJobs.getPendingAnalysisJobs();
      expect(jobs).toHaveLength(1);
      expect(jobs[0].provider).toBe('openai');
      expect(jobs[0].status).toBe('queued');
      expect(jobs[0].promptTokens).toBe(10);
    });

    it('only returns queued jobs as pending', async () => {
      await repos.analysisJobs.addAnalysisJob(makeAnalysisJob());
      await repos.analysisJobs.addAnalysisJob(makeAnalysisJob({ id: brandId<AnalysisJobId>('j2'), status: 'running' }));
      await repos.analysisJobs.addAnalysisJob(makeAnalysisJob({ id: brandId<AnalysisJobId>('j3'), status: 'completed' }));
      const pending = await repos.analysisJobs.getPendingAnalysisJobs();
      expect(pending.map((j) => j.id)).toEqual(['job-1']);
    });

    it('updates a job and bumps updatedAt', async () => {
      await repos.analysisJobs.addAnalysisJob(makeAnalysisJob());
      const id = brandId<AnalysisJobId>('job-1');
      const before = (await repos.analysisJobs.getPendingAnalysisJobs())[0];
      await repos.analysisJobs.updateAnalysisJob(id, { status: 'running', startedAt: Temporal.Now.instant() });
      const after = (await repos.analysisJobs.getPendingAnalysisJobs());
      expect(after).toHaveLength(0);
      const stored = await repos.analysisJobs.getAnalysisJob(id);
      expect(stored?.status).toBe('running');
      expect(stored?.updatedAt.epochMilliseconds).toBeGreaterThanOrEqual(before.updatedAt.epochMilliseconds);
    });

    it('updateAnalysisJob is a no-op for a missing job', async () => {
      await expect(repos.analysisJobs.updateAnalysisJob(brandId<AnalysisJobId>('nope'), { status: 'completed' })).resolves.toBeUndefined();
    });
  });

  // ── chat messages ───────────────────────────────────────────────────────────
  describe('chat messages', () => {
    it('adds then reads back messages sorted ascending by createdAt', async () => {
      await repos.chatMessages.addChatMessage(makeChatMessage({ id: brandId<ChatMessageId>('m2'), role: 'assistant', createdAt: Temporal.Instant.from('2026-06-01T10:00:00Z'), content: 'hi back' }));
      await repos.chatMessages.addChatMessage(makeChatMessage({ id: brandId<ChatMessageId>('m1'), role: 'user', createdAt: Temporal.Instant.from('2026-06-01T09:00:00Z'), content: 'hello' }));
      const msgs = await repos.chatMessages.getChatMessages(brandId<DocumentId>('doc-1'));
      expect(msgs.map((m) => m.id)).toEqual(['m1', 'm2']);
      expect(msgs[0].content).toBe('hello');
    });

    it('returns empty array when no messages for a document', async () => {
      expect(await repos.chatMessages.getChatMessages(brandId<DocumentId>('doc-1'))).toEqual([]);
    });

    it('scopes messages per document', async () => {
      await repos.chatMessages.addChatMessage(makeChatMessage());
      await repos.chatMessages.addChatMessage(makeChatMessage({ id: brandId<ChatMessageId>('other'), documentId: brandId<DocumentId>('doc-9') }));
      expect((await repos.chatMessages.getChatMessages(brandId<DocumentId>('doc-1'))).map((m) => m.id)).toEqual(['m1']);
      expect((await repos.chatMessages.getChatMessages(brandId<DocumentId>('doc-9'))).map((m) => m.id)).toEqual(['other']);
    });

    it('clears all messages for a document only', async () => {
      await repos.chatMessages.addChatMessage(makeChatMessage());
      await repos.chatMessages.addChatMessage(makeChatMessage({ id: brandId<ChatMessageId>('other'), documentId: brandId<DocumentId>('doc-9') }));
      const docId = brandId<DocumentId>('doc-1');
      await repos.chatMessages.clearChatMessages(docId);
      expect(await repos.chatMessages.getChatMessages(docId)).toHaveLength(0);
      expect(await repos.chatMessages.getChatMessages(brandId<DocumentId>('doc-9'))).toHaveLength(1);
    });
  });

  // ── app settings ────────────────────────────────────────────────────────────
  describe('app settings', () => {
    it('returns undefined when no settings saved', async () => {
      expect(await repos.appSettings.getAppSettings()).toBeUndefined();
    });

    it('round-trips all prompt fields', async () => {
      const settings: AppSettingsRecord = {
        id: DEFAULT_APP_SETTINGS_ID,
        analysisPrompt: 'analyze',
        searchPrompt: 'search',
        chatPrompt: 'chat',
        improvePrompt: 'improve',
        updatedAt: Temporal.Instant.from('2026-01-01T00:00:00Z'),
      };
      await repos.appSettings.saveAppSettings(settings);
      const back = await repos.appSettings.getAppSettings();
      expect(back?.id).toBe(DEFAULT_APP_SETTINGS_ID);
      expect(back?.analysisPrompt).toBe('analyze');
      expect(back?.searchPrompt).toBe('search');
      expect(back?.chatPrompt).toBe('chat');
      expect(back?.improvePrompt).toBe('improve');
      expect(back?.updatedAt.toString()).toBe('2026-01-01T00:00:00Z');
    });

    it('overwrites previous settings on re-save', async () => {
      await repos.appSettings.saveAppSettings(makeSettingsRecord('first'));
      await repos.appSettings.saveAppSettings(makeSettingsRecord('second'));
      expect((await repos.appSettings.getAppSettings())?.analysisPrompt).toBe('second');
    });
  });
});

function makeDocument(
  overrides: Partial<Document> = {},
  resultOverrides?: Partial<AnalysisResult>,
): Document {
  const base = {
    id: brandId<DocumentId>('doc-1'),
    originalName: 'bank-statement.pdf',
    originalPath: 'bank-statement.pdf',
    storedPath: null,
    fileType: 'application/pdf',
    fileSize: 1234,
    fileHash: 'abc123',
    extractedText: 'line one\nline two',
    markdown: brandMarkdown('# June bank statement'),
    status: 'analyzed',
    result: {
      summary: 'June bank statement',
      audience: 'me',
      urgency: 'low',
      actionItems: [],
      taxRelevant: true,
      category: 'Home',
      year: 2026,
      month: 6,
      dateFrom: Temporal.PlainDate.from('2026-06-01'),
      dateTo: Temporal.PlainDate.from('2026-06-30'),
      suggestedFilename: 'bank-statement.pdf',
      tags: ['bank', 'statement'],
      confidence: 0.9,
    },
    createdAt: Temporal.Instant.from('2026-06-30T12:00:00Z'),
    updatedAt: Temporal.Instant.from('2026-06-30T12:00:00Z'),
    syncedAt: null,
    ...overrides,
  } as Document;

  if (resultOverrides && base.status === 'analyzed') {
    const analyzed = base as Extract<Document, { status: 'analyzed' }>;
    analyzed.result = { ...analyzed.result, ...resultOverrides };
  }
  return base;
}

function makeActionItem(overrides: Partial<ActionItem> = {}): ActionItem {
  return {
    id: brandId<ActionItemId>('item-1'),
    documentId: brandId<DocumentId>('doc-1'),
    text: 'Pay the bill',
    urgency: 'high',
    completed: false,
    completedAt: null,
    createdAt: Temporal.Instant.from('2026-06-01T08:00:00Z'),
    updatedAt: Temporal.Instant.from('2026-06-01T08:00:00Z'),
    dueDate: null,
    ...overrides,
  };
}

function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: brandId<CategoryId>('cat-home'),
    name: 'Home',
    icon: '🏠',
    color: 'primary',
    isBuiltIn: true,
    order: 0,
    createdAt: Temporal.Instant.from('2026-01-01T00:00:00Z'),
    updatedAt: Temporal.Instant.from('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function makeAnalysisJob(overrides: Partial<AnalysisJob> = {}): AnalysisJob {
  return {
    id: brandId<AnalysisJobId>('job-1'),
    documentId: brandId<DocumentId>('doc-1'),
    status: 'queued',
    provider: 'openai',
    model: 'gpt-4o',
    promptTokens: 10,
    completionTokens: 5,
    error: null,
    startedAt: null,
    completedAt: null,
    createdAt: Temporal.Instant.from('2026-06-01T08:00:00Z'),
    updatedAt: Temporal.Instant.from('2026-06-01T08:00:00Z'),
    ...overrides,
  };
}

function makeChatMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: brandId<ChatMessageId>('m1'),
    documentId: brandId<DocumentId>('doc-1'),
    role: 'user',
    content: 'hello',
    createdAt: Temporal.Instant.from('2026-06-01T08:00:00Z'),
    updatedAt: Temporal.Instant.from('2026-06-01T08:00:00Z'),
    ...overrides,
  };
}

function makeSettingsRecord(marker: string): AppSettingsRecord {
  return {
    id: DEFAULT_APP_SETTINGS_ID,
    analysisPrompt: marker,
    searchPrompt: 'search',
    chatPrompt: 'chat',
    improvePrompt: 'improve',
    updatedAt: Temporal.Instant.from('2026-01-01T00:00:00Z'),
  };
}