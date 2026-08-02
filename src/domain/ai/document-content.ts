import type { Document } from '../model/document.ts';

export function documentContentText(doc: Document): string {
  switch (doc.status) {
    case 'pending':
      return '';
    case 'imported':
      return doc.extractedText;
    case 'converted':
    case 'analyzed':
      return doc.markdown;
    case 'error':
      return doc.markdown ?? doc.extractedText;
  }
}