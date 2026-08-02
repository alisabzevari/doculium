import {
  getPendingAnalysisJobs,
  updateAnalysisJob,
  getDocument,
  updateDocument,
  addActionItem,
} from '../db/document-store.ts';
import { getModel } from '../ai/provider.ts';
import type { AnalysisResult } from '../domain/model/analysis-result.ts';
import type { Document } from '../domain/model/document.ts';
import type { Markdown } from '../domain/model/markdown.ts';
import { documentContentText } from '../domain/ai/document-content.ts';
import { Converter } from '../domain/ai/converter.ts';
import { Analyzer } from '../domain/ai/analyzer.ts';
import { db } from '../db/schema.ts';
import { v4 as uuid } from 'uuid';
import { getSettings } from '../db/config-store.ts';
import { getStorageProvider } from './storage/registry.ts';
import { categoryFromRow } from '../db/mappers.ts';
import { brandId } from '../domain/model/id.ts';
import type { ActionItemId } from '../domain/model/action-item.ts';

function dateFromResult(r: AnalysisResult): string {
  if (r.dateFrom) return r.dateFrom.toString();
  if (r.year && r.month) {
    const m = String(r.month).padStart(2, '0');
    return `${r.year}-${m}-01`;
  }
  if (r.year) return `${r.year}-01-01`;
  return '';
}

export type QueueCallback = (progress: {
  docId: string;
  status: 'analyzing' | 'analyzed' | 'error';
  error?: string;
  done: number;
  total: number;
}) => void;

export async function processQueue(
  docIds?: string[],
  onProgress?: QueueCallback,
): Promise<void> {
  let jobs = await getPendingAnalysisJobs();
  if (docIds) {
    jobs = jobs.filter(j => docIds.includes(j.documentId));
  }
  const total = jobs.length;
  let done = 0;

  for (const job of jobs) {
    const doc = await getDocument(job.documentId);
    if (!doc || doc.status === 'analyzed') {
      await updateAnalysisJob(job.id, { status: 'completed', completedAt: Temporal.Now.instant() });
      done++;
      continue;
    }

    await updateAnalysisJob(job.id, { status: 'running', startedAt: Temporal.Now.instant() });
    onProgress?.({ docId: doc.id, status: 'analyzing', done, total });

    try {
      const settings = await getSettings();
      const model = await getModel();

      let text = documentContentText(doc);
      if (text && text !== '[No extractable text]') {
        try {
          const converter = new Converter({ model, prompt: settings.improvePrompt });
          const improved = await converter.convertToMarkdown(text);
          if (improved) {
            text = improved;
            await updateDocument(doc.id, { markdown: text, status: 'converted' });
          }
        } catch {
          // keep original text
        }
      }

      const allCategories = (await db.categories.toArray()).map(categoryFromRow);
      const validCategoryNames = allCategories.map(c => c.name);
      const analyzer = new Analyzer({ model, prompt: settings.analysisPrompt });
      const result = await analyzer.analyze(text as Markdown, allCategories);

      const category = validCategoryNames.includes(result.category) ? result.category : 'Misc';

      await updateDocument(doc.id, {
        summary: result.summary,
        audience: result.audience,
        urgency: result.urgency,
        taxRelevant: result.taxRelevant,
        category,
        year: result.year,
        month: result.month,
        suggestedFilename: result.suggestedFilename,
        dateFrom: result.dateFrom?.toString() ?? null,
        dateTo: result.dateTo?.toString() ?? null,
        tags: result.tags,
        confidence: result.confidence,
        status: 'analyzed',
        error: null,
      });

      for (const itemText of result.actionItems) {
        const now = Temporal.Now.instant();
        await addActionItem({
          id: brandId<ActionItemId>(uuid()),
          documentId: doc.id,
          text: itemText,
          urgency: result.urgency,
          completed: false,
          completedAt: null,
          createdAt: now,
          updatedAt: now,
          dueDate: null,
        });
      }

      await updateAnalysisJob(job.id, {
        status: 'completed',
        provider: settings.aiProvider.baseUrl,
        model: settings.aiProvider.model,
        completedAt: Temporal.Now.instant(),
      });

      if (result.suggestedFilename && !doc.storedPath) {
        try {
          const provider = await getStorageProvider();
          if (await provider.isReady()) {
            const datePrefix = dateFromResult(result);
            const datedFilename = datePrefix
              ? `${datePrefix}-${result.suggestedFilename}`
              : result.suggestedFilename;

            const sourceFile = await provider.getFile(doc.originalPath);
            const storedPath = await provider.organizeFile(
              sourceFile,
              result.year,
              category,
              datedFilename,
            );

            try {
              await provider.deleteFile(doc.originalPath);
            } catch {
              // original file may not exist anymore
            }

            await updateDocument(doc.id, { storedPath });
          }
        } catch {
          // file organization failed silently — doc is still analyzed
        }
      }

      done++;
      onProgress?.({ docId: doc.id, status: 'analyzed', done, total });
    } catch (err: any) {
      await updateDocument(doc.id, {
        status: 'error',
        error: JSON.stringify({ message: err.message, phase: 'analyzed' }),
      });
      await updateAnalysisJob(job.id, {
        status: 'failed',
        error: err.message,
        completedAt: Temporal.Now.instant(),
      });
      done++;
      onProgress?.({ docId: doc.id, status: 'error', error: err.message, done, total });
    }
  }
}
