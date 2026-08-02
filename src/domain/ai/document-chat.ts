import type { AIProvider, ChatMessage, ChatResult, ToolDefinition } from '../../ai/types.ts';
import type { Document } from '../model/document.ts';

export interface DocumentChatConfig {
  provider: AIProvider;
  prompt: string;
}

export class DocumentChat {
  constructor(private config: DocumentChatConfig) {}

  async chat(
    document: Document,
    messages: ChatMessage[],
    tools?: ToolDefinition[],
  ): Promise<ChatResult> {
    throw new Error('Not implemented');
  }
}
