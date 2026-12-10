import type { WatchSummary } from "../types";

type IndexEntry = WatchSummary & { releaseYear: number | null };

export const summaryFields = [
  "id", "brand", "brandSlug", "model", "modelSlug", "reference", "referenceSlug",
  "variant", "variantSlug", "nickname", "productionYears", "discontinued",
  "caseSize", "dialColor", "tags", "imageUrl", "isVariant", "parentReferenceSlug", "releaseYear", "photo",
] as const satisfies readonly (keyof IndexEntry)[];

export type IndexRow = (IndexEntry[keyof IndexEntry] | null)[];

export function unpackIndex(row: IndexRow): IndexEntry {
  const entry = Object.fromEntries(summaryFields.map((field, index) => [field, row[index]])) as IndexEntry;
  return { ...entry, photo: entry.photo ?? undefined };
}
