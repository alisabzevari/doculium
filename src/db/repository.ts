import type { TursoClient } from './turso.ts';
export type { TursoClient } from './turso.ts';
import { DbMigration } from './db-migration.ts';
import { DocumentRepository } from './document-repository.ts';
import { ActionItemRepository } from './action-item-repository.ts';
import { CategoryRepository } from './category-repository.ts';
import { AnalysisJobRepository } from './analysis-job-repository.ts';
import { ChatMessageRepository } from './chat-message-repository.ts';
import { AppSettingsRepository } from './app-settings-repository.ts';

export interface Repositories {
  documents: DocumentRepository;
  actionItems: ActionItemRepository;
  categories: CategoryRepository;
  analysisJobs: AnalysisJobRepository;
  chatMessages: ChatMessageRepository;
  appSettings: AppSettingsRepository;
  migration: DbMigration;
}

export function createRepositories(client: TursoClient): Repositories {
  return {
    documents: new DocumentRepository(client),
    actionItems: new ActionItemRepository(client),
    categories: new CategoryRepository(client),
    analysisJobs: new AnalysisJobRepository(client),
    chatMessages: new ChatMessageRepository(client),
    appSettings: new AppSettingsRepository(client),
    migration: new DbMigration(client),
  };
}