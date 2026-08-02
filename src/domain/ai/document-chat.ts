import { generateText } from 'ai';
import type { LanguageModel, ModelMessage, ToolSet } from 'ai';
import type { Document } from '../model/document.ts';
import { documentContentText } from './document-content.ts';

export interface DocumentChatConfig {
  model: LanguageModel;
  prompt?: string;
}

export interface ChatOptions {
  tools?: ToolSet;
}

export class DocumentChat {
  private readonly model: LanguageModel;
  private readonly prompt: string;

  constructor(config: DocumentChatConfig) {
    this.model = config.model;
    this.prompt = config.prompt?.trim() || '';
  }

  async chat(document: Document, messages: ModelMessage[], options?: ChatOptions) {
    const content = documentContentText(document);
    const system = `${this.prompt || 'You are a helpful assistant analyzing a document.'}

Document content:
${content || '[No extractable text available]'}`;

    if (options?.tools) {
      return generateText({
        model: this.model,
        system,
        messages,
        tools: options.tools,
      });
    }

    return generateText({
      model: this.model,
      system,
      messages,
    });
  }
}