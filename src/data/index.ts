import Fuse from "fuse.js";
import type { WatchSummary, BrandIndexEntry } from "../types";
import rows from "virtual:watch-index";
import { unpackIndex } from "./catalog-index";
import { normalizeQuery } from "../utils/searchUtils";

const summaries = rows.map(unpackIndex);
export const watchSummaries = summaries;
const releaseYears = new Map(summaries.map(({ id, releaseYear }) => [id, releaseYear]));

const fuseIndex = new Fuse(watchSummaries, {
  keys: [
    "brand", "model", "reference", "nickname", "tags",
    {
      name: "identity",
      weight: 0.5,
      getFn: ({ brand, model, reference }) => [
        `${brand} ${model}`,
        `${brand} ${reference}`,
        `${model} ${reference}`,
        `${brand} ${model} ${reference}`,
      ],
    },
  ],
  threshold: 0.35,
  includeScore: true,
});

function referenceKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const exactReferences = new Map<string, WatchSummary[]>();
for (const watch of watchSummaries) {
  const key = referenceKey(watch.reference);
  const matches = exactReferences.get(key) ?? [];
  matches.push(watch);
  exactReferences.set(key, matches);
}

/**
 * Returns a deduplicated brand list with reference counts, sorted alphabetically.
 */
export function getBrands(): BrandIndexEntry[] {
  const map = new Map<string, BrandIndexEntry>();

  for (const w of watchSummaries) {
    const existing = map.get(w.brandSlug);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(w.brandSlug, {
        brand: w.brand,
        brandSlug: w.brandSlug,
        count: 1,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.brand.localeCompare(b.brand)
  );
}

/**
 * All WatchSummary entries for a brand, sorted by model then reference.
 */
export function getByBrandSlug(slug: string): WatchSummary[] {
  return watchSummaries
    .filter((w) => w.brandSlug === slug)
    .sort((a, b) => {
      const modelCmp = a.model.localeCompare(b.model);
      if (modelCmp !== 0) return modelCmp;
      return a.reference.localeCompare(b.reference);
    });
}

/**
 * All WatchSummary entries for a model family.
 * Base references first (isVariant: false), then variants.
 * Within each group: sort by extracted release year ascending, then by reference string.
 */
export function getByModelSlug(
  brandSlug: string,
  modelSlug: string
): WatchSummary[] {
  const entries = watchSummaries.filter(
    (w) => w.brandSlug === brandSlug && w.modelSlug === modelSlug
  );

  const bases = entries.filter((w) => !w.isVariant);
  const variants = entries.filter((w) => w.isVariant);

  const sortGroup = (group: WatchSummary[]): WatchSummary[] => {
    return group.sort((a, b) => {
      const yearA = releaseYears.get(a.id) ?? null;
      const yearB = releaseYears.get(b.id) ?? null;

      if (yearA !== null && yearB !== null) return yearA - yearB;
      if (yearA !== null) return -1;
      if (yearB !== null) return 1;
      return a.reference.localeCompare(b.reference);
    });
  };

  return [...sortGroup(bases), ...sortGroup(variants)];
}

/**
 * Returns variants for a given base reference slug.
 */
export function getVariants(
  brandSlug: string,
  modelSlug: string,
  refSlug: string
): WatchSummary[] {
  return watchSummaries
    .filter(
      (w) =>
        w.brandSlug === brandSlug &&
        w.modelSlug === modelSlug &&
        w.isVariant &&
        w.parentReferenceSlug === refSlug
    )
    .sort((a, b) => (a.variant ?? "").localeCompare(b.variant ?? ""));
}

/**
 * Searches watches using Fuse.js. Normalizes query before searching.
 */
export function searchWatches(query: string): WatchSummary[] {
  const normalized = normalizeQuery(query);
  if (!normalized) return [];
  const exact = [...(exactReferences.get(referenceKey(normalized)) ?? [])]
    .sort((a, b) => Number(a.isVariant) - Number(b.isVariant));
  const exactIds = new Set(exact.map((watch) => watch.id));
  const fuzzy = fuseIndex.search(normalized)
    .map((result) => result.item)
    .filter((watch) => !exactIds.has(watch.id));

  return [...exact, ...fuzzy];
}

/** Returns only entries explicitly classified with the given tag. */
export function getByTag(tag: string): WatchSummary[] {
  return watchSummaries.filter((watch) => watch.tags.includes(tag));
}
