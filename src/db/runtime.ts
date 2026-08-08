import { getClient } from './turso-sync.ts';
import { createRepositories, type Repositories } from './repository.ts';
import type { TursoClient } from './turso.ts';

// Builds the per-table repositories from the live Turso client.
// Throws when no client is connected so callers surface a clear error.
export function getRepositories(): Repositories {
  const client = getClient();
  if (!client) {
    throw new Error('Not connected to the cloud database. Connect in Settings first.');
  }
  return createRepositories(client as unknown as TursoClient);
}
