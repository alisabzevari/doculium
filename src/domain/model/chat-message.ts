import type { BrandedId } from './id.ts';
import type { DocumentId } from './document.ts';

export type ChatMessageId = BrandedId<'ChatMessage'>;

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: ChatMessageId;
  documentId: DocumentId;
  role: ChatRole;
  content: string;
  createdAt: Temporal.Instant;
  updatedAt: Temporal.Instant;
}
