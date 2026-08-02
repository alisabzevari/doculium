import { describe, it, expect } from 'vitest';
import { parseDateValue } from '../../src/utils/parse-date.ts';

describe('parseDateValue', () => {
  it('parses an ISO date string', () => {
    expect(parseDateValue('2026-01-15')?.toString()).toBe('2026-01-15');
  });

  it('returns null for null and undefined', () => {
    expect(parseDateValue(null)).toBeNull();
    expect(parseDateValue(undefined)).toBeNull();
  });

  it('returns null for invalid input', () => {
    expect(parseDateValue('not-a-date')).toBeNull();
    expect(parseDateValue(42)).toBeNull();
  });
});
