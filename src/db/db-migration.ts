import type { TursoClient } from './turso.ts';

// Creates and migrates the full Turso schema (all tables + missing columns).
export class DbMigration {
  constructor(private client: TursoClient) {}

  async migrate(): Promise<void> {
    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY, originalName TEXT, originalPath TEXT,
        storedPath TEXT, fileType TEXT, fileSize INTEGER, fileHash TEXT,
        extractedText TEXT, markdown TEXT, summary TEXT, audience TEXT, urgency TEXT,
        taxRelevant INTEGER, category TEXT, year INTEGER, month INTEGER,
        dateFrom TEXT, dateTo TEXT, suggestedFilename TEXT, tags TEXT,
        confidence REAL, status TEXT, error TEXT, createdAt TEXT,
        updatedAt TEXT, syncedAt TEXT, dropboxContentHash TEXT
      )
    `);
    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS action_items (
        id TEXT PRIMARY KEY, documentId TEXT, text TEXT,
        urgency TEXT, completed INTEGER, completedAt TEXT,
        createdAt TEXT, updatedAt TEXT, dueDate TEXT
      )
    `);
    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY, name TEXT, icon TEXT, color TEXT,
        isBuiltIn INTEGER, "order" INTEGER, createdAt TEXT, updatedAt TEXT
      )
    `);
    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS analysis_jobs (
        id TEXT PRIMARY KEY, documentId TEXT, status TEXT,
        provider TEXT, model TEXT, promptTokens INTEGER,
        completionTokens INTEGER, error TEXT,
        startedAt TEXT, completedAt TEXT, createdAt TEXT, updatedAt TEXT
      )
    `);
    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY, documentId TEXT, role TEXT,
        content TEXT, createdAt TEXT, updatedAt TEXT
      )
    `);
    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS app_settings (
        id TEXT PRIMARY KEY, analysisPrompt TEXT, searchPrompt TEXT,
        chatPrompt TEXT, improvePrompt TEXT, updatedAt TEXT
      )
    `);

    for (const stmt of [
      'ALTER TABLE documents ADD COLUMN markdown TEXT',
      'ALTER TABLE documents ADD COLUMN summary TEXT',
      'ALTER TABLE documents ADD COLUMN year INTEGER',
      'ALTER TABLE documents ADD COLUMN month INTEGER',
      'ALTER TABLE documents ADD COLUMN suggestedFilename TEXT',
      'ALTER TABLE documents ADD COLUMN tags TEXT',
      'ALTER TABLE documents ADD COLUMN confidence REAL',
      'ALTER TABLE documents ADD COLUMN dropboxContentHash TEXT',
      'ALTER TABLE action_items ADD COLUMN updatedAt TEXT',
      'ALTER TABLE categories ADD COLUMN updatedAt TEXT',
      'ALTER TABLE analysis_jobs ADD COLUMN updatedAt TEXT',
      'ALTER TABLE chat_messages ADD COLUMN updatedAt TEXT',
    ]) {
      try {
        await this.client.execute(stmt);
      } catch {
        // column already exists
      }
    }
  }
}