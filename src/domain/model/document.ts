import type { BrandedId } from './id.ts';
import type { Markdown } from './markdown.ts';
import type { AnalysisResult } from './analysis-result.ts';
import type { AnalysisError } from './analysis-error.ts';

export type DocumentId = BrandedId<'Document'>;

interface DocumentMetadata {
  id: DocumentId;
  originalName: string;
  originalPath: string;
  storedPath: string | null;
  fileType: string;
  fileSize: number;
  fileHash: string;
  createdAt: Temporal.Instant;
  updatedAt: Temporal.Instant;
  syncedAt: Temporal.Instant | null;
  dropboxContentHash?: string;
}

export type Document =
  | (DocumentMetadata & { status: 'pending' })
  | (DocumentMetadata & { status: 'imported'; extractedText: string })
  | (DocumentMetadata & { status: 'converted'; extractedText: string; markdown: Markdown })
  | (DocumentMetadata & {
      status: 'analyzed';
      extractedText: string;
      markdown: Markdown;
      result: AnalysisResult;
    })
  | (DocumentMetadata & {
      status: 'error';
      extractedText: string;
      markdown: Markdown | null;
      error: AnalysisError;
    });

export type DocumentStatus = Document['status'];
