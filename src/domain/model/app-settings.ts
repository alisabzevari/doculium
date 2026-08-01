import type { BrandedId } from './id.ts';

export type AppSettingsRowId = BrandedId<'AppSettingsRow'>;

export interface AppSettingsRow {
  id: AppSettingsRowId;
  analysisPrompt: string;
  searchPrompt: string;
  chatPrompt: string;
  improvePrompt: string;
  updatedAt: string;
}
