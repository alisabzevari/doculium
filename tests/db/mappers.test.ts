import { describe, it, expect } from 'vitest';
import {
  documentToRow,
  documentFromRow,
  actionItemToRow,
  actionItemFromRow,
  categoryToRow,
  categoryFromRow,
} from '../../src/db/mappers.ts';
import type { Document, DocumentId } from '../../src/domain/model/document.ts';
import type { ActionItem } from '../../src/domain/model/action-item.ts';
import type { Category } from '../../src/domain/model/category.ts';
import { brandId } from '../../src/domain/model/id.ts';

function makeDocument(): Document {
  return {
    id: brandId<DocumentId>('doc-1'),
    originalName: 'bank-statement.pdf',
    originalPath: 'bank-statement.pdf',
    storedPath: null,
    fileType: 'application/pdf',
    fileSize: 1234,
    fileHash: 'abc123',
    extractedText: 'line one\nline two',
    summary: 'June bank statement',
    audience: 'me',
    urgency: 'low',
    taxRelevant: true,
    category: 'Home',
    year: 2026,
    month: 6,
    dateFrom: Temporal.PlainDate.from('2026-06-01'),
    dateTo: Temporal.PlainDate.from('2026-06-30'),
    suggestedFilename: 'bank-statement.pdf',
    tags: ['bank', 'statement'],
    confidence: 0.9,
    status: 'analyzed',
    error: null,
    createdAt: Temporal.Instant.from('2026-06-30T12:00:00Z'),
    updatedAt: Temporal.Instant.from('2026-06-30T12:00:00Z'),
    syncedAt: null,
  };
}

describe('document mappers', () => {
  it('round-trips dates between Temporal and ISO strings', () => {
    const doc = makeDocument();
    const row = documentToRow(doc);

    expect(row.dateFrom).toBe('2026-06-01');
    expect(row.dateTo).toBe('2026-06-30');
    expect(row.createdAt).toBe('2026-06-30T12:00:00Z');
    expect(row.updatedAt).toBe('2026-06-30T12:00:00Z');
    expect(row.syncedAt).toBeNull();
    expect(row.urgency).toBe('low');

    const back = documentFromRow(row);
    expect(back.dateFrom?.toString()).toBe('2026-06-01');
    expect(back.dateTo?.toString()).toBe('2026-06-30');
    expect(back.createdAt.toString()).toBe('2026-06-30T12:00:00Z');
    expect(back.syncedAt).toBeNull();
  });

  it('keeps plain fields untouched', () => {
    const row = documentToRow(makeDocument());
    expect(row.tags).toEqual(['bank', 'statement']);
    expect(row.taxRelevant).toBe(true);
    expect(row.year).toBe(2026);
    expect(row.status).toBe('analyzed');
  });

  it('treats empty-string dates from legacy rows as null', () => {
    const row = documentToRow(makeDocument());
    row.dateFrom = '';
    row.dateTo = '';
    row.syncedAt = '';

    const doc = documentFromRow(row);
    expect(doc.dateFrom).toBeNull();
    expect(doc.dateTo).toBeNull();
    expect(doc.syncedAt).toBeNull();
  });
});

describe('action item mappers', () => {
  it('round-trips completedAt and dueDate', () => {
    const item: ActionItem = {
      id: brandId<ActionItem['id']>('item-1'),
      documentId: brandId<DocumentId>('doc-1'),
      text: 'Pay the bill',
      urgency: 'high',
      completed: true,
      completedAt: Temporal.Instant.from('2026-06-30T12:00:00Z'),
      createdAt: Temporal.Instant.from('2026-06-01T08:00:00Z'),
      updatedAt: Temporal.Instant.from('2026-06-30T12:00:00Z'),
      dueDate: Temporal.PlainDate.from('2026-07-15'),
    };

    const row = actionItemToRow(item);
    expect(row.completedAt).toBe('2026-06-30T12:00:00Z');
    expect(row.dueDate).toBe('2026-07-15');

    const back = actionItemFromRow(row);
    expect(back.completedAt?.toString()).toBe('2026-06-30T12:00:00Z');
    expect(back.dueDate?.toString()).toBe('2026-07-15');
  });
});

describe('category mappers', () => {
  it('round-trips timestamps', () => {
    const cat: Category = {
      id: brandId<Category['id']>('cat-home'),
      name: 'Home',
      icon: '🏠',
      color: 'primary',
      isBuiltIn: true,
      order: 0,
      createdAt: Temporal.Instant.from('2026-01-01T00:00:00Z'),
      updatedAt: Temporal.Instant.from('2026-01-01T00:00:00Z'),
    };

    const row = categoryToRow(cat);
    expect(row.createdAt).toBe('2026-01-01T00:00:00Z');

    const back = categoryFromRow(row);
    expect(back.createdAt.toString()).toBe('2026-01-01T00:00:00Z');
    expect(back.isBuiltIn).toBe(true);
  });
});
