import { createClient } from '@libsql/client/web';
import { DbMigration } from './db-migration.ts';
import type { TursoClient } from './turso.ts';

let client: ReturnType<typeof createClient> | null = null;
let lastError = '';

export function getLastError(): string {
  return lastError;
}

export async function initTurso(url: string, token: string): Promise<boolean> {
  lastError = '';
  if (!url || !token) {
    client = null;
    lastError = 'URL and token are required';
    return false;
  }
  try {
    const c = createClient({ url, authToken: token });
    await c.execute('SELECT 1');
    await new DbMigration(c as unknown as TursoClient).migrate();
    client = c;
    return true;
  } catch (err: any) {
    client = null;
    lastError = err.message || String(err);
    return false;
  }
}

export function getClient() {
  return client;
}

export function isTursoConnected(): boolean {
  return client !== null;
}
