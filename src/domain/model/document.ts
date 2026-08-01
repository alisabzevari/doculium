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
