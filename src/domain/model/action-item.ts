import type { Urgency } from './common.ts';
import type { BrandedId } from './id.ts';
import type { DocumentId } from './document.ts';

export type ActionItemId = BrandedId<'ActionItem'>;

export interface ActionItem {
  id: ActionItemId;
  documentId: DocumentId;
  text: string;
  urgency: Urgency;
  completed: boolean;
  completedAt: Temporal.Instant | null;
  createdAt: Temporal.Instant;
  updatedAt: Temporal.Instant;
  dueDate: Temporal.PlainDate | null;
}
