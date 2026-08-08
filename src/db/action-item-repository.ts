import { brandId } from "../domain/model/id.ts";
import type { Urgency } from "../domain/model/common.ts";
import type { ActionItem, ActionItemId } from "../domain/model/action-item.ts";
import type { DocumentId } from "../domain/model/document.ts";
import {
  optionalInstantFrom,
  instantFrom,
  plainDateFrom,
  optionalInstantTo,
  instantTo,
  plainDateTo,
  int,
  type TursoClient,
} from "./turso.ts";

const ACTION_ITEM_COLS =
  "id, documentId, text, urgency, completed, completedAt, createdAt, updatedAt, dueDate";
const ACTION_ITEM_PLACEHOLDER = ACTION_ITEM_COLS.split(", ")
  .map(() => "?")
  .join(", ");

export class ActionItemRepository {
  constructor(private client: TursoClient) {}

  async addActionItem(item: ActionItem): Promise<ActionItemId> {
    const row = toActionItemRow(item);
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO action_items (${ACTION_ITEM_COLS}) VALUES (${ACTION_ITEM_PLACEHOLDER})`,
      args: [
        row.id,
        row.documentId,
        row.text,
        row.urgency,
        row.completed ? 1 : 0,
        row.completedAt,
        row.createdAt,
        row.updatedAt,
        row.dueDate,
      ],
    });
    return item.id;
  }

  async updateActionItem(
    id: ActionItemId,
    changes: Partial<ActionItem>,
  ): Promise<void> {
    const existing = await this.getActionItem(id);
    if (!existing) return;
    await this.addActionItem({
      ...existing,
      ...changes,
      updatedAt: Temporal.Now.instant(),
    });
  }

  async getActionItemsByDocument(docId: DocumentId): Promise<ActionItem[]> {
    const result = await this.client.execute({
      sql: "SELECT * FROM action_items WHERE documentId = ?",
      args: [docId],
    });
    return result.rows.map((r) =>
      mapToActionItem(r as Record<string, unknown>),
    );
  }

  async getPendingActionItems(): Promise<ActionItem[]> {
    const result = await this.client.execute(
      "SELECT * FROM action_items WHERE completed = 0",
    );
    const order: Record<string, number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
    };
    return result.rows
      .map((r) => mapToActionItem(r as Record<string, unknown>))
      .sort((a, b) => order[a.urgency] - order[b.urgency]);
  }

  async markActionItemDone(id: ActionItemId): Promise<void> {
    const existing = await this.getActionItem(id);
    if (!existing) return;
    const now = Temporal.Now.instant();
    await this.addActionItem({
      ...existing,
      completed: true,
      completedAt: now,
      updatedAt: now,
    });
  }

  private async getActionItem(
    id: ActionItemId,
  ): Promise<ActionItem | undefined> {
    const result = await this.client.execute({
      sql: "SELECT * FROM action_items WHERE id = ?",
      args: [id],
    });
    const row = result.rows[0];
    return row ? mapToActionItem(row as Record<string, unknown>) : undefined;
  }
}

// ── action item mappers ───────────────────────────────────────────────────────

function toActionItemRow(item: ActionItem): {
  id: ActionItemId;
  documentId: DocumentId;
  text: string;
  urgency: Urgency;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dueDate: string | null;
} {
  return {
    id: item.id,
    documentId: item.documentId,
    text: item.text,
    urgency: item.urgency,
    completed: item.completed,
    completedAt: optionalInstantTo(item.completedAt),
    createdAt: instantTo(item.createdAt),
    updatedAt: instantTo(item.updatedAt),
    dueDate: plainDateTo(item.dueDate),
  };
}

function mapToActionItem(r: Record<string, unknown>): ActionItem {
  return {
    id: brandId<ActionItemId>(r.id),
    documentId: brandId<DocumentId>(r.documentId ?? ""),
    text: `${r.text ?? ""}`,
    urgency: (`${r.urgency ?? ""}` || "medium") as Urgency,
    completed: int(r.completed) === 1,
    completedAt: optionalInstantFrom(`${r.completedAt ?? ""}` || null),
    createdAt: instantFrom(`${r.createdAt ?? ""}`),
    updatedAt: instantFrom(`${r.updatedAt ?? ""}`),
    dueDate: plainDateFrom(`${r.dueDate ?? ""}` || null),
  };
}
