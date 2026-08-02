import { describe, it, expect } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModel } from 'ai';
import { DocumentChat } from '../../../src/domain/ai/document-chat.ts';
import type { Document, DocumentId } from '../../../src/domain/model/document.ts';
import { brandMarkdown } from '../../../src/domain/model/markdown.ts';
import { brandId } from '../../../src/domain/model/id.ts';

function convertedDocument(text: string): Document {
  return {
    id: brandId<DocumentId>('doc-1'),
    originalName: 'a.pdf',
    originalPath: '/a.pdf',
    storedPath: null,
    fileType: 'application/pdf',
    fileSize: 1,
    fileHash: 'x',
    createdAt: Temporal.Now.instant(),
    updatedAt: Temporal.Now.instant(),
    syncedAt: null,
    status: 'converted',
    extractedText: 'raw',
    markdown: brandMarkdown(text),
  };
}

function capturingModel(captured: unknown[]): LanguageModel {
  return new MockLanguageModelV4({
    doGenerate: async (options: any) => {
      captured.push(options);
      return {
        content: [{ type: 'text', text: 'Answer body.' }],
        finishReason: { type: 'stop' },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, id: undefined },
          outputTokens: { total: 1, noCache: 1, cacheRead: 0 }, totalTokens: 2,
        },
      } as any;
    },
  }) as unknown as LanguageModel;
}

describe('DocumentChat', () => {
  it('embeds the document content and chat prompt into the system message', async () => {
    const captured: unknown[] = [];
    const chat = new DocumentChat({ model: capturingModel(captured), prompt: 'Answer from the doc.' });
    const result = await chat.chat(convertedDocument('Hello world body'), [
      { role: 'user', content: 'what?' },
    ]);
    const raw = JSON.stringify(captured[0]);
    expect(raw).toContain('Answer from the doc.');
    expect(raw).toContain('Hello world body');
    expect(result.text).toContain('Answer body.');
  });

  it('passes the tools through the generateText call', async () => {
    const captured: unknown[] = [];
    const chat = new DocumentChat({ model: capturingModel(captured) });
    const result = await chat.chat(convertedDocument('body text'), [{ role: 'user', content: 'hi' }], {
      tools: {
        greet: {
          type: 'function' as const,
          description: 'greet',
          parameters: { type: 'object' as const, properties: {} },
        },
      } as any,
    });
    const raw = JSON.stringify(captured[0]);
    expect(raw).toContain('greet');
    expect(result.text).toContain('Answer body.');
  });
});