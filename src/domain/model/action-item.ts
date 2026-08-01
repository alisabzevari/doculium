import type { Urgency } from './common.ts';

export interface ActionItem {
  id: string;
  documentId: string;
  text: string;
  urgency: Urgency;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dueDate: string | null;
}
