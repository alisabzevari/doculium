import { brandId } from "../domain/model/id.ts";
import type {
  AppSettingsRecord,
  AppSettingsRecordId,
} from "../domain/model/app-settings.ts";
import { text, instantFrom, instantTo, type TursoClient } from "./turso.ts";

const APP_SETTINGS_COLS =
  "id, analysisPrompt, searchPrompt, chatPrompt, improvePrompt, updatedAt";
const APP_SETTINGS_PLACEHOLDER = APP_SETTINGS_COLS.split(", ")
  .map(() => "?")
  .join(", ");

export class AppSettingsRepository {
  constructor(private client: TursoClient) {}

  async getAppSettings(): Promise<AppSettingsRecord | undefined> {
    const result = await this.client.execute({
      sql: "SELECT * FROM app_settings WHERE id = ?",
      args: ["default"],
    });
    const row = result.rows[0];
    return row ? mapToAppSettings(row as Record<string, unknown>) : undefined;
  }

  async saveAppSettings(settings: AppSettingsRecord): Promise<void> {
    const row = toAppSettingsRow(settings);
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO app_settings (${APP_SETTINGS_COLS}) VALUES (${APP_SETTINGS_PLACEHOLDER})`,
      args: [
        row.id,
        row.analysisPrompt,
        row.searchPrompt,
        row.chatPrompt,
        row.improvePrompt,
        row.updatedAt,
      ],
    });
  }
}

// ── app settings mappers ──────────────────────────────────────────────────────

function toAppSettingsRow(settings: AppSettingsRecord): {
  id: AppSettingsRecordId;
  analysisPrompt: string;
  searchPrompt: string;
  chatPrompt: string;
  improvePrompt: string;
  updatedAt: string;
} {
  return {
    id: settings.id,
    analysisPrompt: settings.analysisPrompt,
    searchPrompt: settings.searchPrompt,
    chatPrompt: settings.chatPrompt,
    improvePrompt: settings.improvePrompt,
    updatedAt: instantTo(settings.updatedAt),
  };
}

function mapToAppSettings(r: Record<string, unknown>): AppSettingsRecord {
  return {
    id: brandId<AppSettingsRecordId>(r.id || "default"),
    analysisPrompt: text(r.analysisPrompt),
    searchPrompt: text(r.searchPrompt),
    chatPrompt: text(r.chatPrompt),
    improvePrompt: text(r.improvePrompt),
    updatedAt: instantFrom(text(r.updatedAt)),
  };
}
