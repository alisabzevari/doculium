export function parseDateValue(value: unknown): Temporal.PlainDate | null {
  if (value == null) return null;
  try {
    return Temporal.PlainDate.from(String(value));
  } catch {
    return null;
  }
}
