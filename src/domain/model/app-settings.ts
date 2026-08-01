import type { BrandedId } from './id.ts';

export type AppSettingsRecordId = BrandedId<'AppSettingsRecord'>;

export interface AppSettingsRecord {
  id: AppSettingsRecordId;
  analysisPrompt: string;
  searchPrompt: string;
  chatPrompt: string;
  improvePrompt: string;
  updatedAt: Temporal.Instant;
}
