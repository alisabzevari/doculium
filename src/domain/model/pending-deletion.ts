import type { BrandedId } from './id.ts';

export type PendingDeletionId = BrandedId<'PendingDeletion'>;

export interface PendingDeletion {
  id: PendingDeletionId;
  tableName: string;
  recordId: string;
  createdAt: Temporal.Instant;
}
