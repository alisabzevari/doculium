import { describe, it, expect } from 'vitest';
import { sanitizeFilename, generateFilename } from '../../src/utils/file-naming.ts';

describe('sanitizeFilename', () => {
  it('replaces illegal filename characters with underscores', () => {
    expect(sanitizeFilename('a/b:c*d')).toBe('a_b_c_d');
  });

  it('collapses whitespace and trims', () => {
    expect(sanitizeFilename('  hello    world  ')).toBe('hello world');
  });
});

describe('generateFilename', () => {
  it('prepends the ISO date when provided', () => {
    const name = generateFilename('My Doc', Temporal.PlainDate.from('2026-06-01'), 'home', '.pdf');
    expect(name).toBe('2026-06-01-my_doc-home.pdf');
  });

  it('omits the date when null', () => {
    expect(generateFilename('My Doc', null, 'home', '.pdf')).toBe('my_doc-home.pdf');
  });

  it('lowercases and truncates long titles', () => {
    const longTitle = 'A VERY long title that definitely exceeds the sixty character limit by quite a lot';
    const name = generateFilename(longTitle, null, 'Misc', '.png');
    expect(name.startsWith('a_very_long_title_')).toBe(true);
    expect(name.endsWith('-misc.png')).toBe(true);
    expect(name.length).toBeLessThanOrEqual(60 + '-misc.png'.length);
  });
});
