export interface ExecuteInput {
  sql: string;
  args?: unknown[];
}

export interface TursoClient {
  execute(input: string | ExecuteInput): Promise<{ rows: unknown[] }>;
  batch(input: ExecuteInput[]): Promise<void>;
}

// ── scalar coercions ─────────────────────────────────────────────────────────

export function int(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function text(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

export function nullableText(v: unknown): string | null {
  return v === null || v === undefined ? null : text(v);
}

export function parseJSONArray(v: unknown): string[] {
  if (typeof v !== 'string' || v === '') return [];
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

// ── Temporal coercions ────────────────────────────────────────────────────────

export function instantFrom(value: string): Temporal.Instant {
  return Temporal.Instant.from(value);
}

export function instantTo(instant: Temporal.Instant): string {
  return instant.toString();
}

export function optionalInstantFrom(value: string | null): Temporal.Instant | null {
  if (value === null || value === '') return null;
  return Temporal.Instant.from(value);
}

export function optionalInstantTo(instant: Temporal.Instant | null): string | null {
  return instant === null ? null : instant.toString();
}

export function plainDateFrom(value: string | null): Temporal.PlainDate | null {
  if (value === null || value === '') return null;
  return Temporal.PlainDate.from(value);
}

export function plainDateTo(date: Temporal.PlainDate | null): string | null {
  return date === null ? null : date.toString();
}