import { describe, it, expect } from 'vitest';
import { mapAnalysisObject } from '../../../src/domain/ai/analyzer.ts';

describe('mapAnalysisObject', () => {
  it('maps a complete object into an AnalysisResult', () => {
    const result = mapAnalysisObject({
      summary: 'A tax form',
      audience: 'a client',
      urgency: 'high',
      actionItems: ['Submit by May'],
      taxRelevant: true,
      category: 'Home',
      year: 2026,
      month: 4,
      suggestedFilename: 'tax-2026.pdf',
      dateFrom: '2026-04-01',
      dateTo: '2026-04-30',
      tags: ['tax'],
      confidence: 0.95,
    });
    expect(result.summary).toBe('A tax form');
    expect(result.audience).toBe('a client');
    expect(result.urgency).toBe('high');
    expect(result.taxRelevant).toBe(true);
    expect(result.year).toBe(2026);
    expect(result.month).toBe(4);
    expect(result.confidence).toBe(0.95);
    expect(result.dateFrom?.toString()).toBe('2026-04-01');
    expect(result.dateTo?.toString()).toBe('2026-04-30');
  });

  it('applies sane defaults for missing fields', () => {
    const result = mapAnalysisObject({} as any);
    expect(result.summary).toBe('');
    expect(result.audience).toBe('');
    expect(result.urgency).toBe('medium');
    expect(result.actionItems).toEqual([]);
    expect(result.category).toBe('Misc');
    expect(result.tags).toEqual([]);
    expect(result.month).toBeNull();
    expect(result.dateFrom).toBeNull();
    expect(result.dateTo).toBeNull();
  });

  it('falls back to medium for an invalid urgency', () => {
    const result = mapAnalysisObject({ urgency: 'urgent' } as any);
    expect(result.urgency).toBe('medium');
  });
});