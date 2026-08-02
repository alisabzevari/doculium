export type Markdown = string & { readonly __brand: 'Markdown' };

export function brandMarkdown(value: string): Markdown {
  return value as Markdown;
}
