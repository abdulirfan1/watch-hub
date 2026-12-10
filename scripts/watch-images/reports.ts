import { existsSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { watches } from "../../src/data/watches";
import { candidateRightsReady } from "./assignments";
import { collectCoverage, duplicateKey } from "./coverage";
import { featured } from "./discovery";
import { assetPath, manifestIssues, readManifest } from "./publish";
import { rightsFingerprint } from "./rights";
import { verifyOriginal } from "./sources";
import { readQueue, workspace } from "./storage";

function distribution(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Object.fromEntries([...counts].sort(([a], [b]) => a.localeCompare(b)));
}

function diskBytes(directory: string) {
  if (!existsSync(directory)) return 0;
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .reduce((bytes, entry) => bytes + (statSync(resolve(entry.parentPath, entry.name), { throwIfNoEntry: false })?.size ?? 0), 0);
}

const percent = (part: number, whole: number) => Number((100 * part / whole).toFixed(2));

export function report({ missing = false, noncommercial = false, brands = false, failures = false } = {}) {
  const manifest = readManifest();
  const queue = readQueue();
  const { candidates, searches } = queue;
  const coverage = collectCoverage(queue, manifest);
  const entries = [...coverage.entries.values()];
  const rows = Object.values(candidates);
  const pending = rows.filter((row) => row.approval === "pending");
  const licensed = pending.filter(candidateRightsReady);
  const photos = Object.values(manifest).flat();
  const brandRows = [...coverage.brands.values()].sort((a, b) => b.placeholders - a.placeholders
    || (b.total - b.licensedExactEntries) - (a.total - a.licensedExactEntries) || a.brand.localeCompare(b.brand))
    .map((row) => ({ ...row, searchPercent: percent(row.searched, row.total),
      coveragePercent: percent(row.exact + row.representative, row.total), exactPercent: percent(row.exact, row.total) }));
  if (missing) {
    const pinned = new Set(featured.map(({ id }) => id));
    const gaps = entries.filter((entry) => !entry.publishedExact && !entry.publishedRepresentative);
    gaps.sort((a, b) => Number(pinned.has(b.watch.id)) - Number(pinned.has(a.watch.id))
      || coverage.brands.get(b.watch.brandSlug)!.placeholders - coverage.brands.get(a.watch.brandSlug)!.placeholders
      || Number(!b.licensedExact && !b.licensedRepresentative) - Number(!a.licensedExact && !a.licensedRepresentative)
      || Number(a.targeted) - Number(b.targeted));
    console.log("brand\treference\twatch_id\tstatus\tlicensed_exact\tlicensed_representative\tpending\tfailed_provider_checkpoints");
    for (const entry of gaps) {
      const { brand, reference, id } = entry.watch;
      const label = entry.approvedExact || entry.approvedRepresentative ? "approved, awaiting export"
        : entry.licensedExact ? "exact-reference lead awaiting review" : entry.licensedRepresentative ? "representative lead awaiting review"
        : !entry.searched ? "awaiting initial search" : entry.uncertain ? "needs rights or identity verification"
        : "no licensed photo lead in completed searches";
      console.log([brand, reference, id, label, entry.licensedExact, entry.licensedRepresentative, entry.pending, entry.failures].join("\t"));
    }
    return;
  }
  if (noncommercial) {
    console.log("stage\twatch_id\tclassification\ttitle\tlicense_url\timage_id\tasset");
    for (const [watch, images] of Object.entries(manifest)) {
      for (const photo of images.filter((image) => !image.license.commercialUse)) {
        console.log(["published", watch, photo.match, photo.title, photo.license.url, photo.id, photo.path].join("\t"));
      }
    }
    for (const row of rows.filter((candidate) => candidate.rights && !candidate.rights.license.commercialUse
      && !manifest[candidate.watchId]?.some((photo) => photo.id === candidate.id))) {
      console.log([candidateRightsReady(row) ? row.approval : "permission-review", row.watchId, row.match,
        row.title, row.rights!.license.url, row.id, ""].join("\t"));
    }
    return;
  }
  if (brands) {
    console.log(Object.keys(brandRows[0] ?? {}).join("\t"));
    for (const row of brandRows) console.log(Object.values(row).join("\t"));
    return;
  }
  if (failures) {
    console.log("watch_id\tprovider\tlast_attempt\tdetail");
    for (const [key, status] of Object.entries(searches)) {
      if (status.status === "blocked") console.log([...key.split(":"), status.at, status.detail ?? ""].join("\t"));
    }
    return;
  }
  const localPaths = new Set(photos.flatMap((photo) => [photo.path, photo.thumbnailPath]));
  const totalBytes = [...localPaths].reduce((total, path) => total + (statSync(assetPath(path), { throwIfNoEntry: false })?.size ?? 0), 0);
  const exact = licensed.filter((row) => row.match === "exact-reference");
  const representative = licensed.filter((row) => row.match === "model-family");
  const searchedEntries = entries.filter((entry) => entry.searched).length;
  console.log(JSON.stringify({
    catalog: { entries: watches.length, references: watches.length - watches.filter((watch) => watch.isVariant).length,
      variants: watches.filter((watch) => watch.isVariant).length, brands: coverage.brands.size },
    discovery: {
      searchedEntries, searchPercent: percent(searchedEntries, watches.length), unresolvedEntries: watches.length - searchedEntries,
      completedFamilyPass: entries.filter((entry) => entry.familySearched).length, targetedEntries: entries.filter((entry) => entry.targeted).length,
      blockedCheckpoints: Object.values(searches).filter((entry) => entry.status === "blocked").length,
      providerSearches: distribution(Object.entries(searches).map(([key, row]) => `${key.split(":")[1]} ${row.status}`)),
    },
    featured: featured.map(({ id, reference }) => {
      const { pending, licensedExact, licensedRepresentative } = coverage.entries.get(id)!;
      return { reference, pending, licensedExact, licensedRepresentative };
    }),
    candidates: {
      total: rows.length, pending: pending.length, distinctPendingSources: new Set(pending.map(duplicateKey)).size,
      pendingWithVerifiedLicense: licensed.length, pendingWithoutVerifiedLicense: pending.length - licensed.length,
      licensedExact: exact.length, licensedRepresentative: representative.length,
      entriesWithLicensedExact: new Set(exact.map((row) => row.watchId)).size,
      entriesWithLicensedRepresentative: new Set(representative.map((row) => row.watchId)).size,
      licensedBySource: distribution(licensed.map((row) => row.source)),
      licenseDistribution: distribution(licensed.map((row) => [row.rights!.license.name, row.rights!.license.version].filter(Boolean).join(" "))),
    },
    approved: {
      localExact: entries.reduce((total, row) => total + row.approvedExact, 0),
      localRepresentative: entries.reduce((total, row) => total + row.approvedRepresentative, 0),
      publishedExact: photos.filter((photo) => photo.match === "exact-reference").length,
      publishedRepresentative: photos.filter((photo) => photo.match === "model-family").length,
      publishedEntries: Object.keys(manifest).length, placeholders: watches.length - Object.keys(manifest).length,
      licenseDistribution: distribution(photos.map((photo) => [photo.license.name, photo.license.version].filter(Boolean).join(" "))),
    },
    storage: { publishedBytes: totalBytes, publishedRenditions: localPaths.size, workspaceBytes: diskBytes(workspace) },
    manufacturerPermissions: {
      leadsRequiringExplicitPermission: pending.filter((row) => row.source === "certina").length,
      research: "docs/manufacturer-images.md",
    },
    brands: brandRows,
  }, null, 2));
}

export async function audit(online: boolean) {
  const manifest = readManifest();
  const issues = manifestIssues(manifest);
  const photos = Object.values(manifest).flat();
  if (online) {
    const checked = new Set<string>();
    for (const photo of photos) {
      const key = `${photo.verification.source}:${photo.verification.key}:${rightsFingerprint(photo)}`;
      if (checked.has(key)) continue;
      checked.add(key);
      if (photo.verification.source === "manual") {
        console.log(`Manual permission needs human recheck: ${photo.licenseEvidenceUrl}`);
        continue;
      }
      try {
        const current = await verifyOriginal({
          ...photo, source: photo.verification.source, sourceKey: photo.verification.key, sourceHash: photo.verification.sourceHash,
          description: "", keywords: "", rights: photo,
        });
        if (!current?.rights || current.sourceHash !== photo.verification.sourceHash
          || rightsFingerprint(current.rights) !== rightsFingerprint(photo)) {
          issues.push(`${photo.id} has changed source or rights evidence at ${photo.sourcePage}`);
        }
      } catch (error) {
        issues.push(`${photo.id}: ${error instanceof Error ? error.message : "Recheck failed"}`);
      }
    }
  }
  if (issues.length) throw new Error(issues.join("\n"));
  console.log(`License audit passed for ${photos.length} published assignments.`);
}
