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
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dueDate: string | null;
}
