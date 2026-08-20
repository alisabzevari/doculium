export type BrandedId<T extends string> = string & { readonly __brand: T };

export function brandId<T extends BrandedId<string>>(value: unknown): T {
  return value as T;
}
