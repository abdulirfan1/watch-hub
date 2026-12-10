import type { WatchImageManifest } from "../../src/types";
import { candidateRightsReady } from "./assignments";
import { byId } from "./discovery";
import type { Candidate, Queue } from "./model";

export function duplicateKey(row: Candidate) {
  const link = row.referencedSource ?? row.sourcePage;
  return row.sourceHash || row.review?.digest || (row.manualFile ?? link.replace(/\/$/, ""));
}

export function collectCoverage(queue: Queue, manifest: WatchImageManifest) {
  const searched = new Set<string>();
  const familySearched = new Set<string>();
  const targeted = new Set<string>();
  const failures = new Map<string, number>();
  for (const [key, checkpoint] of Object.entries(queue.searches)) {
    const [watchId, provider] = key.split(":");
    if (checkpoint.status === "complete") {
      searched.add(watchId);
      (provider === "commons-family" ? familySearched : targeted).add(watchId);
    } else if (checkpoint.status === "blocked") {
      failures.set(watchId, (failures.get(watchId) ?? 0) + 1);
    }
  }
  const entries = new Map([...byId.values()].map((watch) => {
    const photos = manifest[watch.id] ?? [];
    return [watch.id, {
      watch, searched: searched.has(watch.id), familySearched: familySearched.has(watch.id), targeted: targeted.has(watch.id),
      pending: 0, licensedExact: 0, licensedRepresentative: 0, uncertain: 0, approvedExact: 0, approvedRepresentative: 0,
      publishedExact: photos.filter((photo) => photo.match === "exact-reference").length,
      publishedRepresentative: photos.filter((photo) => photo.match === "model-family").length,
      failures: failures.get(watch.id) ?? 0,
    }];
  }));
  for (const row of Object.values(queue.candidates)) {
    const entry = entries.get(row.watchId);
    if (!entry) continue;
    if (row.approval === "pending") {
      entry.pending++;
      if (!candidateRightsReady(row)) entry.uncertain++;
      else if (row.match === "exact-reference") entry.licensedExact++;
      else if (row.match === "model-family") entry.licensedRepresentative++;
    }
    if (row.approval === "approved") {
      if (row.match === "exact-reference") entry.approvedExact++;
      for (const target of row.representativeFor ?? []) {
        const recipient = entries.get(target);
        if (recipient) recipient.approvedRepresentative++;
      }
    }
  }
  const brands = new Map<string, {
    brand: string; slug: string; total: number; searched: number; familySearched: number; targeted: number;
    pending: number; licensedExactEntries: number; licensedRepresentativeEntries: number;
    approvedExact: number; approvedRepresentative: number; exact: number; representative: number; placeholders: number; failures: number;
  }>();
  for (const entry of entries.values()) {
    const { brand, brandSlug: slug } = entry.watch;
    const row = brands.get(slug) ?? {
      brand, slug, total: 0, searched: 0, familySearched: 0, targeted: 0, pending: 0, licensedExactEntries: 0,
      licensedRepresentativeEntries: 0, approvedExact: 0, approvedRepresentative: 0,
      exact: 0, representative: 0, placeholders: 0, failures: 0,
    };
    row.total++;
    row.searched += Number(entry.searched);
    row.familySearched += Number(entry.familySearched);
    row.targeted += Number(entry.targeted);
    row.pending += entry.pending;
    row.licensedExactEntries += Number(entry.licensedExact > 0);
    row.licensedRepresentativeEntries += Number(entry.licensedRepresentative > 0);
    row.approvedExact += entry.approvedExact;
    row.approvedRepresentative += entry.approvedRepresentative;
    if (entry.publishedExact) row.exact++;
    else if (entry.publishedRepresentative) row.representative++;
    else row.placeholders++;
    row.failures += entry.failures;
    brands.set(slug, row);
  }
  return { entries, brands };
}
