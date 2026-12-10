import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { PublishedWatchImage, WatchImageManifest } from "../../src/types";
import { assignmentIssues } from "./assignments";
import { byId } from "./discovery";
import { forbiddenLicense, httpsUrl, rightsFingerprint, standardLicense, validPublishScope } from "./rights";
import { atomicWrite, locked, manifestPath, project, publicImages, readJson, readQueue, writeJson } from "./storage";

export const readManifest = () => readJson<WatchImageManifest>(manifestPath, {});
export const assetPath = (relative: string) => resolve(project, "public", relative);

export async function publish() {
  const { renderImage, reviewedBytes, sha256 } = await import("./files");
  return locked("queue", async () => {
    const queue = readQueue();
    const previous = readManifest();
    const manifest: WatchImageManifest = {};
    for (const [watchId, photos] of Object.entries(previous)) {
      const retained = photos.filter((photo) => !queue.candidates[photo.id]);
      if (retained.length) manifest[watchId] = retained.map((photo) => ({ ...photo }));
    }
    const assets = new Map<string, Buffer>();
    const rendered = new Map<string, Awaited<ReturnType<typeof renderImage>>>();
    for (const candidate of Object.values(queue.candidates)) {
      if (candidate.approval !== "approved") continue;
      const { id, watchId, rights, review } = candidate;
      const watch = byId.get(watchId);
      const bytes = reviewedBytes(candidate);
      if (!watch || !rights || candidate.requiresManualFile || !review?.evidence || !review.digest || !bytes || sha256(bytes) !== review.digest
          || rightsFingerprint(rights) !== review.rightsDigest || candidate.match === "unverified") {
        throw new Error(`Approved candidate ${id} is missing review evidence, or its photo or terms changed`);
      }
      if (forbiddenLicense.test(`${rights.license.name} ${rights.license.url}`)) throw new Error(`Unsupported license for ${id}`);
      const exact = candidate.match === "exact-reference";
      const targets = [...new Set(candidate.representativeFor ?? [])];
      const pictured = exact ? { watchId, reference: watch.reference } : candidate.pictured;
      const issue = pictured ? assignmentIssues(watch, pictured, targets) : "Pictured watch information is missing";
      if (issue || (!exact && !targets.includes(watchId))) throw new Error(issue ?? "Representative approval has no anchor assignment");

      const directory = `watch-images/shared/${review.digest}-${rights.license.modificationPermission}`;
      let image = rendered.get(directory);
      if (!image) {
        image = await renderImage(bytes, rights.license, directory);
        rendered.set(directory, image);
        for (const [path, data] of image.assets) assets.set(path, data);
      }
      const photo = {
        id, ...rights, ...image.files, modifications: image.modifications, primary: candidate.primary ?? false,
        approval: "approved",
        verification: { source: candidate.source, key: candidate.sourceKey, sourceHash: candidate.sourceHash },
      } as const;
      if (exact) (manifest[watchId] ??= []).push({ ...photo, match: "exact-reference" });
      for (const target of targets) {
        (manifest[target] ??= []).push({ ...photo, primary: target === watchId && photo.primary, match: "model-family", pictured });
      }
    }

    for (const photos of Object.values(manifest)) {
      const exact = photos.filter((photo) => photo.match === "exact-reference");
      const eligible = exact.length ? exact : photos;
      const primary = [...eligible].reverse().find((photo) => photo.primary) ?? eligible[0];
      for (const photo of photos) photo.primary = photo === primary;
    }
    const issues = manifestIssues(manifest, assets);
    if (issues.length) throw new Error(issues.join("\n"));
    for (const [path, data] of assets) atomicWrite(assetPath(path), data);
    writeJson(manifestPath, manifest);
    removeUnused(publicImages, new Set(Object.values(manifest).flatMap((photos) => photos.flatMap((photo) => [photo.path, photo.thumbnailPath])).map(assetPath)));
    console.log(`Exported ${Object.values(manifest).flat().length} approved image assignments for ${Object.keys(manifest).length} entries.`);
  });
}

function removeUnused(directory: string, keep: Set<string>) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      removeUnused(path, keep);
      if (readdirSync(path).length === 0) rmSync(path, { recursive: true });
    } else if (!keep.has(path)) rmSync(path);
  }
}

function validCredits(photo: PublishedWatchImage) {
  const license = photo.license;
  if (!license || ![photo.sourcePage, photo.originalUrl, photo.licenseEvidenceUrl, license.url].every(httpsUrl)) return false;
  if ([photo.creatorUrl, photo.originalSourcePage].some((url) => url && !httpsUrl(url))) return false;
  if (!photo.title || !license.name || !Array.isArray(photo.notices) || !photo.notices.every((notice) => typeof notice === "string")
      || !Array.isArray(photo.modifications) || !photo.modifications.every((note) => typeof note === "string")) return false;
  if (license.attributionRequired && !photo.creator) return false;
  if (forbiddenLicense.test(`${license.name} ${license.url}`) || !validPublishScope(photo, photo.match === "model-family")) return false;
  if (photo.representativeUse !== undefined && typeof photo.representativeUse !== "boolean") return false;
  if (!Number.isFinite(Date.parse(photo.licenseCheckedAt)) || typeof license.commercialUse !== "boolean"
      || typeof license.attributionRequired !== "boolean" || typeof license.shareAlike !== "boolean"
      || !["allowed", "resize-only", "none"].includes(license.modificationPermission)) return false;
  const standard = standardLicense(license.url);
  if (standard) return Object.entries(standard).every(([key, value]) => license[key as keyof typeof license] === value);
  return new URL(license.url).hostname !== "creativecommons.org" && photo.notices.length > 0;
}

export function manifestIssues(manifest = readManifest(), staged?: Map<string, Buffer>) {
  const issues: string[] = [];
  const knownAssets = new Set<string>();
  for (const [watchId, photos] of Object.entries(manifest)) {
    const watch = byId.get(watchId);
    if (!watch || !Array.isArray(photos) || !photos.length) {
      issues.push(`${watchId} has no valid entry or photos`);
      continue;
    }
    if (photos.filter((photo) => photo.primary === true).length !== 1) issues.push(`${watchId} must have one primary photo`);
    if (photos.some((photo) => photo.match === "exact-reference") && !photos.some((photo) => photo.match === "exact-reference" && photo.primary)) {
      issues.push(`${watchId} must prioritize an exact-reference image`);
    }
    const ids = new Set<string>();
    for (const photo of photos) {
      const prefix = `watch-images/${watch.brandSlug}/${watch.id}/${photo.id}-`;
      const paths = [photo.path, photo.thumbnailPath];
      if (!/^[a-f0-9]{24}$/.test(photo.id) || ids.has(photo.id) || photo.approval !== "approved" || (photo.match !== "exact-reference" && photo.match !== "model-family")
          || !validCredits(photo) || typeof photo.primary !== "boolean"
          || !photo.verification?.key || !["commons", "flickr", "met", "cleveland", "certina", "manual"].includes(photo.verification.source)
          || ![photo.width, photo.height, photo.thumbnailWidth].every((size) => Number.isInteger(size) && size > 0)
          || photo.thumbnailWidth > photo.width) {
        issues.push(`${watchId}/${photo.id} has incomplete or unsupported approval and rights metadata`);
      }
      if (photo.match === "model-family" && (!photo.pictured || assignmentIssues(watch, photo.pictured, [watch.id]))) {
        issues.push(`${watchId}/${photo.id} has an invalid representative assignment`);
      }
      ids.add(photo.id);
      for (const path of new Set(paths)) {
        const validPath = typeof path === "string" && (
          /^watch-images\/shared\/[a-f0-9]{64}-(?:allowed|resize-only|none)\/(?:detail|thumbnail)\.(?:webp|jpg|png)$/.test(path)
          || (path.startsWith(prefix) && /^[a-f0-9]{12}\/(?:detail|thumbnail)\.(?:webp|jpg|png)$/.test(path.slice(prefix.length)))
        );
        if (!validPath) {
          issues.push(`${watchId}/${photo.id} has an invalid local image path`);
          continue;
        }
        knownAssets.add(path);
        const exists = staged?.has(path) || statSync(assetPath(path), { throwIfNoEntry: false })?.isFile();
        if (!exists) issues.push(`Missing ${path}`);
      }
    }
  }
  if (!staged && existsSync(publicImages)) {
    for (const entry of readdirSync(publicImages, { recursive: true, withFileTypes: true })) {
      if (entry.isDirectory()) continue;
      const path = resolve(entry.parentPath, entry.name);
      const relative = path.slice(resolve(project, "public").length + 1).replaceAll("\\", "/");
      if (!entry.isFile() || !knownAssets.has(relative)) issues.push(`Unexpected publicly deployable file ${relative}. Run images:publish.`);
    }
  }
  return issues;
}
