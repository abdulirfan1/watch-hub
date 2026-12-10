import { existsSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { candidateRightsReady } from "./assignments";
import { buildCuration, groupPhotographs, type VisualObservation } from "./curation";
import { byId, featured } from "./discovery";
import { reviewedBytes } from "./files";
import { cached, endpoint, request } from "./http";
import { readManifest } from "./publish";
import { brandTier } from "./priorities";
import { atomicWrite, locked, readJson, readQueue, workspace, writeJson } from "./storage";

export const observationsPath = resolve(workspace, "phase-3-visual-observations.json");
export const readObservations = () => readJson<Record<string, VisualObservation>>(observationsPath, {});
const contactPath = resolve(workspace, "curation");
export const curationPreviewPath = (key: string) => resolve(contactPath, "thumbnails", `${key}.webp`);
const errorPath = resolve(contactPath, "preview-attempts.json");

async function fetchThumbnails(pageIds: string[]) {
  const result = await cached<{ query?: { pages: { pageid: number; imageinfo?: { thumburl?: string; sha1?: string }[] }[] }; error?: { code: string } }>(endpoint(
    "https://commons.wikimedia.org/w/api.php", {
      action: "query", format: "json", formatversion: 2, maxlag: 5, prop: "imageinfo", iiprop: "url|sha1",
      iiurlwidth: 330, pageids: pageIds.join("|"),
    }), "json");
  if (result.error) throw new Error(`Commons API error: ${result.error.code}`);
  return new Map((result.query?.pages ?? []).map((page) => [String(page.pageid), page.imageinfo?.[0]]));
}

async function contactSheets(groups: ReturnType<typeof buildCuration>["groups"], output = contactPath) {
  const withPreviews = groups.filter(({ key }) => existsSync(curationPreviewPath(key)));
  const index = [];
  for (let offset = 0; offset < withPreviews.length; offset += 20) {
    const slots = withPreviews.slice(offset, offset + 20);
    const sheet = Math.floor(offset / 20) + 1;
    const layers = await Promise.all(slots.map(async (photo, cell) => {
      const col = cell % 5;
      const row = Math.floor(cell / 5);
      const label = Buffer.from(`<svg width="225" height="26"><text x="6" y="18" font-size="14" font-family="monospace">${offset + cell + 1} · ${photo.key.slice(0, 10)}</text></svg>`);
      return [
        { input: await sharp(curationPreviewPath(photo.key)).resize(225, 175, { fit: "contain", background: "#f2f1ef" }).png().toBuffer(),
          left: col * 225, top: row * 201 },
        { input: label, left: col * 225, top: row * 201 + 175 },
      ];
    }));
    atomicWrite(resolve(output, `sheet-${sheet}.jpg`), await sharp({
      create: { width: 1125, height: Math.ceil(slots.length / 5) * 201, channels: 3, background: "#f2f1ef" },
    }).composite(layers.flat()).jpeg({ quality: 91 }).toBuffer());
    index.push(...slots.map((photo, cell) => ({ number: offset + cell + 1, sheet, key: photo.key,
      title: photo.title, sourcePage: photo.sourcePage, associated: photo.associated })));
  }
  writeJson(resolve(output, "contact-index.json"), index);
  for (const name of readdirSync(output)) {
    const number = name.match(/^sheet-(\d+)\.jpg$/)?.[1];
    if (number && Number(number) > Math.ceil(withPreviews.length / 20)) rmSync(resolve(output, name));
  }
  return index.length;
}

export async function makeContactSheets() {
  const observations = readObservations();
  const result = buildCuration(readQueue(), observations, readManifest());
  return contactSheets(result.groups.filter(({ key }) => !observations[key]), resolve(contactPath, "uninspected"));
}

export async function runCuration(fetchLimit?: number) {
  if (fetchLimit !== undefined && (!Number.isSafeInteger(fetchLimit) || fetchLimit < 1)) throw new Error("--limit must be a positive integer");
  return locked("curation", async () => {
    const queue = readQueue();
    const observations = readObservations();
    const manifest = readManifest();
    const result = buildCuration(queue, observations, manifest);
    const records = groupPhotographs(queue);
    const errors = readJson<Record<string, string>>(errorPath, {});
    if (fetchLimit) {
      const featuredIds = new Set(featured.map(({ id }) => id));
      const pinned = (photo: (typeof result.groups)[number]) => photo.associated.some((id) => featuredIds.has(id));
      const ordered = [...result.groups].sort((a, b) => Number(pinned(b)) - Number(pinned(a))
        || Number(b.possibleExact.length > 0) - Number(a.possibleExact.length > 0));
      for (const { key } of result.groups) {
        if (existsSync(curationPreviewPath(key))) continue;
        const rows = records.get(key)!;
        for (const row of rows) {
          const bytes = reviewedBytes(row);
          if (!bytes) continue;
          try {
            atomicWrite(curationPreviewPath(key), await sharp(bytes, { limitInputPixels: 45_000_000 }).autoOrient()
              .resize(400, 400, { fit: "inside", withoutEnlargement: true }).webp().toBuffer());
            delete errors[key];
            break;
          } catch (error) {
            errors[key] = error instanceof Error ? error.message : "Unable to decode preview";
          }
        }
      }
      const selected = ordered.filter(({ key }) => !existsSync(curationPreviewPath(key))
        && (!errors[key] || errors[key] === "Unexpected provider or redirect destination"))
        .flatMap(({ key }) => {
          const row = records.get(key)?.find((candidate) => candidate.approval === "pending"
            && candidate.source === "commons" && candidate.sourceHash && candidateRightsReady(candidate));
          return row ? [{ key, row }] : [];
        }).slice(0, fetchLimit);
      for (let offset = 0; offset < selected.length; offset += 25) {
        const batch = selected.slice(offset, offset + 25);
        try {
          const photos = await fetchThumbnails(batch.map(({ row }) => row.sourceKey));
          for (const { key, row } of batch) {
            try {
              const photo = photos.get(row.sourceKey);
              if (!photo?.thumburl || photo.sha1 !== row.sourceHash) throw new Error("Version-matched thumbnail unavailable");
              const bytes = await request(photo.thumburl, { allowedHosts: ["thumb.wikimedia.org", "upload.wikimedia.org"], accept: "image/*", maxBytes: 2_000_000 });
              atomicWrite(curationPreviewPath(key), await sharp(bytes, { limitInputPixels: 4_000_000 }).webp().toBuffer());
              delete errors[key];
            } catch (error) {
              const message = error instanceof Error ? error.message : "Preview unavailable";
              if (/429|cooling down|budget exhausted|maxlag|Network error/i.test(message)) throw error;
              errors[key] = message;
            }
          }
        } catch (error) {
          console.warn(error instanceof Error ? error.message : "Preview provider unavailable");
          break;
        } finally {
          writeJson(errorPath, errors);
        }
      }
    }
    const sheets = fetchLimit ? await contactSheets(result.groups) : result.groups.filter(({ key }) => existsSync(curationPreviewPath(key))).length;
    const featuredRows = featured.map((watch) => {
      const id = watch.id;
      return { id, reference: watch.reference, recommended: result.recommended.find((row) => row.exact === id || row.representative.includes(id)),
        possibleExact: result.groups.filter((photo) => photo.possibleExact.includes(id)).length,
        familyLeads: result.groups.filter((photo) => photo.provisional.includes(id)).length,
        licenseGaps: result.groups.filter((photo) => photo.associated.includes(id) && photo.classification === "Insufficient licensing evidence").length };
    });
    const brands = new Map<string, { brand: string; tier: number; entries: number; exact: number; representative: number; leads: number; targeted: number }>();
    for (const watch of byId.values()) {
      const row = brands.get(watch.brandSlug) ?? { brand: watch.brand, tier: brandTier(watch.brandSlug), entries: 0, exact: 0, representative: 0, leads: 0, targeted: 0 };
      row.entries++;
      row.exact += Number(result.recommended.some((group) => group.exact === watch.id));
      row.representative += Number(result.recommended.some((group) => group.representative.includes(watch.id)));
      row.leads += Number(result.provisional.has(watch.id));
      row.targeted += Number(["commons", "commons-context", "openverse", "flickr", "met", "cleveland", "certina"].some((p) => queue.searches[`${watch.id}:${p}`]?.status === "complete"));
      brands.set(watch.brandSlug, row);
    }
    writeJson(resolve(workspace, "phase-3-curation.json"), {
      screened: result.groups.length, visual: result.groups.filter(({ observation }) => observation).length,
      thumbnails: sheets, previewFailures: Object.keys(errors).length, recommended: result.recommended.length,
      gallery: result.gallery.length, evidenceQueue: result.followup.size, evidenceCoverage: result.next.size, covered: result.covered.size, provisional: result.provisional.size, featured: featuredRows,
      brands: [...brands.values()].sort((a, b) => a.tier - b.tier || b.entries - a.entries),
      groups: result.groups.map((group) => ({ ...group, visualStatus: group.observation ? "inspected"
        : existsSync(curationPreviewPath(group.key)) ? "preview available, uninspected" : errors[group.key] ?? "uninspected" })),
      primaryRecommendations: result.recommended.map(({ photo, ...targets }) => ({ key: photo.key, ...targets })),
    });
    console.log(`Screened metadata for ${result.groups.length} photo groups, ${sheets} private previews available. ${result.recommended.length} recommended photos cover ${result.covered.size} entries. ${result.provisional.size} entries have leads for further review.`);
  });
}
