import { generateText } from 'ai';
import type { LanguageModel } from 'ai';
import { brandMarkdown, type Markdown } from '../model/markdown.ts';
import { stripCodeFence } from '../../utils/markdown.ts';

export interface ConverterConfig {
  model: LanguageModel;
  prompt?: string;
}

export const DEFAULT_CONVERT_PROMPT = `You are a document text formatting assistant. Your task is to convert raw extracted text from a PDF into clean, well-structured markdown.

Rules:
- Convert headings, paragraphs, lists, and tables into proper markdown syntax.
- Do NOT add any commentary, metadata, or notes outside the markdown content.
- Keep all original text content — do not summarize or omit anything.
- Preserve the reading order and structure of the original document.
- Use ## and ### for section headings based on the document's hierarchy.
- Format lists with - or 1. as appropriate.
- Format tables with | column | syntax.
- Use **bold** where the original has strong emphasis.
- Ignore headers, footers, page numbers, and repetitive watermarks.`;

export class Converter {
  private readonly model: LanguageModel;
  private readonly prompt: string;

  constructor(config: ConverterConfig) {
    this.model = config.model;
    this.prompt = config.prompt?.trim() || DEFAULT_CONVERT_PROMPT;
  }

  async convertToMarkdown(rawText: string): Promise<Markdown> {
    if (!rawText || rawText.trim().length < 20) {
      return brandMarkdown(rawText.trim());
    }

    const { text } = await generateText({
      model: this.model,
      system: this.prompt,
      prompt: `Convert this document text to markdown:\n\n${rawText}`,
    });

    return brandMarkdown(stripCodeFence(text?.trim() || rawText));
  }
}