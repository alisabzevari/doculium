import type { Urgency } from './common.ts';
import type { BrandedId } from './id.ts';

export type DocumentId = BrandedId<'Document'>;

export type DocumentStatus = 'pending' | 'analyzing' | 'analyzed' | 'error';

export interface Document {
  id: DocumentId;
  originalName: string;
  originalPath: string;
  storedPath: string | null;
  fileType: string;
  fileSize: number;
  fileHash: string;
  extractedText: string;
  summary: string;
  audience: string;
  urgency: Urgency;
  taxRelevant: boolean;
  category: string;
  year: number | null;
  month: number | null;
  dateFrom: Temporal.PlainDate | null;
  dateTo: Temporal.PlainDate | null;
  suggestedFilename: string | null;
  tags: string[];
  confidence: number;
  status: DocumentStatus;
  error: string | null;
  createdAt: Temporal.Instant;
  updatedAt: Temporal.Instant;
  syncedAt: Temporal.Instant | null;
  dropboxContentHash?: string;
}
