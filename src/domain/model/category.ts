import type { BrandedId } from './id.ts';

export type CategoryId = BrandedId<'Category'>;

export interface Category {
  id: CategoryId;
  name: string;
  icon: string;
  color: string;
  isBuiltIn: boolean;
  order: number;
  createdAt: Temporal.Instant;
  updatedAt: Temporal.Instant;
}
