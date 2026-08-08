import { brandId } from "../domain/model/id.ts";
import type { Category, CategoryId } from "../domain/model/category.ts";
import { int, instantFrom, text, type TursoClient } from "./turso.ts";

const CATEGORY_COLS =
  'id, name, icon, color, isBuiltIn, "order", createdAt, updatedAt';
const CATEGORY_PLACEHOLDER = CATEGORY_COLS.split(", ")
  .map(() => "?")
  .join(", ");

export class CategoryRepository {
  constructor(private client: TursoClient) {}

  async addCategory(category: Category): Promise<CategoryId> {
    const row = toCategoryRow(category);
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO categories (${CATEGORY_COLS}) VALUES (${CATEGORY_PLACEHOLDER})`,
      args: [
        row.id,
        row.name,
        row.icon,
        row.color,
        row.isBuiltIn ? 1 : 0,
        row.order,
        row.createdAt,
        row.updatedAt,
      ],
    });
    return category.id;
  }

  async getAllCategories(): Promise<Category[]> {
    const result = await this.client.execute(
      'SELECT * FROM categories ORDER BY "order" ASC',
    );
    return result.rows.map((r) => mapToCategory(r as Record<string, unknown>));
  }

  async getCategoryCount(): Promise<number> {
    const result = await this.client.execute(
      "SELECT COUNT(*) AS count FROM categories",
    );
    return int(
      result.rows[0] ? (result.rows[0] as Record<string, unknown>).count : 0,
    );
  }

  async deleteCategory(id: CategoryId): Promise<void> {
    await this.client.execute({
      sql: "DELETE FROM categories WHERE id = ?",
      args: [id],
    });
  }
}

// ── category mappers ──────────────────────────────────────────────────────────

function toCategoryRow(category: Category): {
  id: CategoryId;
  name: string;
  icon: string;
  color: string;
  isBuiltIn: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
} {
  return {
    id: category.id,
    name: category.name,
    icon: category.icon,
    color: category.color,
    isBuiltIn: category.isBuiltIn,
    order: category.order,
    createdAt: category.createdAt.toString(),
    updatedAt: category.updatedAt.toString(),
  };
}

function mapToCategory(r: Record<string, unknown>): Category {
  return {
    id: brandId<CategoryId>(r.id),
    name: text(r.name),
    icon: text(r.icon, "📄"),
    color: text(r.color, "ghost"),
    isBuiltIn: int(r.isBuiltIn) === 1,
    order: int(r.order),
    createdAt: instantFrom(text(r.createdAt)),
    updatedAt: instantFrom(text(r.updatedAt)),
  };
}
