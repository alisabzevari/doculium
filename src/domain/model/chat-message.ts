export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  documentId: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  updatedAt: string;
}
