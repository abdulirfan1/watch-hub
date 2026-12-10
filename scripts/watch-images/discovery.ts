import { createHash } from "node:crypto";
import { watches } from "../../src/data/watches";
import { FEATURED_IDS } from "../../src/data/featured";
import type { Watch } from "../../src/types";
import type { Candidate, Provider, Queue, SourceImage } from "./model";
import { isPhotoLead, rankCandidate } from "./ranking";
import { rightsFingerprint, validPublishScope } from "./rights";
import { flickrKey, searchCommonsContext, searchCommonsFamily, searchCommonsReferences, searchProvider } from "./sources";
import { brandTier } from "./priorities";
import { locked, readQueue, updateQueue } from "./storage";

export const byId = new Map(watches.map((watch) => [watch.id, watch]));
export const featured = FEATURED_IDS.map((id) => byId.get(id)).filter((watch): watch is Watch => !!watch);
export const families = new Map<string, Watch[]>();
export const familyKey = (watch: Pick<Watch, "brandSlug" | "modelSlug">) => `${watch.brandSlug}/${watch.modelSlug}`;
for (const watch of watches) {
  const key = familyKey(watch);
  const family = families.get(key) ?? [];
  family.push(watch);
  families.set(key, family);
}

export const candidateId = (watchId: string, source: string, sourceKey: string) =>
  createHash("sha256").update(`${watchId}\n${source}\n${sourceKey}`).digest("hex").slice(0, 24);

function canonical(url: string | undefined): string {
  if (!url) return "";
  const parsed = new URL(url);
  for (const key of [...parsed.searchParams.keys()]) {
    if (/^(?:utm_|fbclid$|gclid$)/i.test(key)) parsed.searchParams.delete(key);
  }
  parsed.hash = "";
  return parsed.href.replace(/\/$/, "");
}

function matchingSource(a: SourceImage, b: SourceImage) {
  if (a.source === b.source && a.sourceKey === b.sourceKey) return true;
  if (a.sourceHash && a.sourceHash === b.sourceHash) return true;
  if (canonical(a.originalUrl) === canonical(b.originalUrl)) return true;
  const aPage = canonical(a.sourcePage);
  const bPage = canonical(b.sourcePage);
  return aPage === bPage || (a.referencedSource && canonical(a.referencedSource) === bPage)
    || (b.referencedSource && canonical(b.referencedSource) === aPage);
}

export function mergeCandidates(queue: Queue, watch: Watch, provider: Provider, images: SourceImage[]) {
  const rows = Object.values(queue.candidates).filter((candidate) => candidate.watchId === watch.id);
  const family = families.get(familyKey(watch)) ?? [];
  const seen = new Set<string>();
  for (const image of images) {
    if (!isPhotoLead(image, watch)) continue;
    const ranking = rankCandidate(image, watch, family);
    const duplicate = rows.find((candidate) => matchingSource(candidate, image));
    if (duplicate && (duplicate.approval !== "pending" || duplicate.manualFile)) {
      if (!duplicate.discoveredThrough.includes(provider)) duplicate.discoveredThrough.push(provider);
      continue;
    }
    const sameRecord = duplicate?.source === image.source && duplicate.sourceKey === image.sourceKey;
    const keepDuplicate = duplicate && !sameRecord && duplicate.rights && (!image.rights || duplicate.score >= ranking.score);
    const candidate: Candidate = keepDuplicate ? duplicate : {
      ...image, ...ranking, id: duplicate?.id ?? candidateId(watch.id, image.source, image.sourceKey),
      watchId: watch.id, approval: "pending", review: duplicate?.review, reviewHistory: duplicate?.reviewHistory,
      discoveredThrough: duplicate?.discoveredThrough ?? [],
    };
    if (!candidate.discoveredThrough.includes(provider)) candidate.discoveredThrough.push(provider);
    seen.add(candidate.id);
    queue.candidates[candidate.id] = candidate;
    if (duplicate) rows[rows.indexOf(duplicate)] = candidate;
    else rows.push(candidate);
  }
  for (const row of rows) {
    if (row.approval !== "pending" || row.manualFile || row.review || seen.has(row.id)) continue;
    if (!row.discoveredThrough.includes(provider)) continue;
    row.discoveredThrough = row.discoveredThrough.filter((source) => source !== provider);
    if (!row.discoveredThrough.length) delete queue.candidates[row.id];
  }
}

export function sameReviewRights(left: SourceImage, right: SourceImage) {
  return Boolean(left.rights && right.rights && rightsFingerprint(left.rights) === rightsFingerprint(right.rights)
    && left.sourceHash === right.sourceHash && left.description === right.description && left.keywords === right.keywords);
}

export function searchDue(checkpoint: Queue["searches"][string] | undefined, provider: Provider, watch: Watch, refresh: boolean) {
  if (provider === "certina" && watch.brandSlug !== "certina") return false;
  return refresh || !checkpoint || checkpoint.status !== "complete";
}

export function priorityWatches(selected: Watch[]) {
  const sizes = new Map<string, number>();
  for (const watch of byId.values()) sizes.set(watch.brandSlug, (sizes.get(watch.brandSlug) ?? 0) + 1);
  const pinned = new Map(featured.map(({ id }, index) => [id, index]));
  return [...selected].sort((a, b) => (pinned.get(a.id) ?? featured.length) - (pinned.get(b.id) ?? featured.length)
    || sizes.get(b.brandSlug)! - sizes.get(a.brandSlug)!);
}

export async function discoverFamilies(selected: Watch[], options: { refresh: boolean; batchSize: number }) {
  return locked("discovery", async () => {
    const queue = readQueue();
    const groups = new Map<string, Watch[]>();
    for (const watch of priorityWatches(selected)) {
      if (!searchDue(queue.searches[`${watch.id}:commons-family`], "commons-family", watch, options.refresh)) continue;
      const key = familyKey(watch);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(watch);
    }
    let processed = 0;
    for (const group of [...groups.values()].slice(0, options.batchSize)) {
      const [sample] = group;
      const at = new Date().toISOString();
      try {
        const images = await searchCommonsFamily(sample.brand, sample.model, options.refresh);
        await updateQueue((state) => {
          for (const watch of group) {
            mergeCandidates(state, watch, "commons-family", images);
            state.searches[`${watch.id}:commons-family`] = { at, status: "complete" };
          }
        });
        processed += group.length;
        console.log(`${sample.brand} ${sample.model} · ${group.length} entries, ${images.length} original source records`);
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Provider request failed";
        await updateQueue((state) => {
          for (const watch of group) state.searches[`${watch.id}:commons-family`] = { at, status: "blocked", detail };
        });
        console.warn(`${sample.brand} ${sample.model} · ${detail}`);
        if (/429|cooling down|budget exhausted|network error|maxlag|HTTP 403/i.test(detail)) break;
      }
    }
    console.log(`Completed shared family discovery for ${processed} entries. Re-run to resume unfinished families.`);
  });
}

function licensedExactWatchIds(queue: Queue) {
  return new Set(Object.values(queue.candidates)
    .filter((row) => row.rights && validPublishScope(row.rights, false) && !row.requiresManualFile && row.source !== "certina" && row.source !== "flickr"
      && row.match === "exact-reference" && (row.approval === "pending" || row.approval === "approved"))
    .map((row) => row.watchId));
}

export async function discover(selected: Watch[], providers: Provider[], { refresh, batchSize, strictPriority, contextual }: { refresh: boolean; batchSize: number; strictPriority?: boolean; contextual?: boolean }) {
  return locked("targeted-discovery", async () => {
    const queue = readQueue();
    const searchKey = (watch: Watch, provider: Provider) => `${watch.id}:${contextual ? "commons-context" : provider}`;
    const isDue = (watch: Watch, provider: Provider) => searchDue(queue.searches[searchKey(watch, provider)], provider, watch, refresh);
    const exact = strictPriority ? licensedExactWatchIds(queue) : null;
    const due = selected.filter((watch) => !exact?.has(watch.id) && providers.some((provider) => isDue(watch, provider)));
    const unsearched = (watch: Watch) => providers.some((provider) => !queue.searches[searchKey(watch, provider)]);
    if (!refresh && !strictPriority) due.sort((a, b) => Number(unsearched(b)) - Number(unsearched(a)));
    const batch = due.slice(0, batchSize);
    const paused = new Map<Provider, string>();
    for (const watch of batch) {
      for (const provider of providers) {
        if (!isDue(watch, provider)) continue;
        const key = searchKey(watch, provider);
        const at = new Date().toISOString();
        if (provider === "certina" && watch.brandSlug !== "certina") {
          const detail = "Press library covers Certina only";
          await updateQueue((state) => { state.searches[key] = { at, status: "skipped", detail }; });
          continue;
        }
        const pauseReason = paused.get(provider);
        if (pauseReason) {
          await updateQueue((state) => { state.searches[key] = { at, status: "blocked", detail: pauseReason }; });
          continue;
        }
        try {
          const images = contextual ? await searchCommonsContext(watch, refresh) : await searchProvider(provider, watch, refresh);
          const newExact = await updateQueue((state) => {
            const prior = licensedExactWatchIds(state).has(watch.id);
            mergeCandidates(state, watch, provider, images);
            state.searches[key] = { at, status: "complete" };
            return Number(!prior && licensedExactWatchIds(state).has(watch.id));
          });
          const label = contextual ? "commons context" : provider === "flickr" && !flickrKey ? "flickr via Openverse" : provider;
          console.log(`${watch.reference} ${label} · ${images.length} source results, ${newExact} new licensed exact-lead entries`);
        } catch (error) {
          const detail = error instanceof Error ? error.message : "Provider request failed";
          if (/^HTTP (?:401|403|429|503)|cooling down|budget exhausted|^Network error|Commons API error: maxlag/.test(detail)) paused.set(provider, detail);
          await updateQueue((state) => { state.searches[key] = { at, status: "blocked", detail }; });
          console.warn(`${watch.reference} ${provider} · ${detail}`);
        }
      }
    }
    console.log(`Processed ${batch.length} of ${due.length} due catalog entries. Re-run the same command to resume incomplete searches.`);
  });
}

export async function discoverMajor(selected: Watch[], limit: number) {
  return locked("targeted-discovery", async () => {
    const baseline = readQueue();
    const method = "brand-reference-disjunction-v2";
    const featuredIds = new Set(featured.map(({ id }) => id));
    const before = licensedExactWatchIds(baseline);
    const leadStrength = new Map<string, number>();
    for (const row of Object.values(baseline.candidates)) {
      if (row.rights && row.approval === "pending") leadStrength.set(row.watchId, Math.max(leadStrength.get(row.watchId) ?? 0, row.score));
    }
    const due = priorityWatches(selected).filter((watch) => brandTier(watch.brandSlug) <= 2 && !before.has(watch.id)
      && (baseline.searches[`${watch.id}:commons`]?.status !== "complete"
        || baseline.searches[`${watch.id}:commons`]?.method === "brand-reference-disjunction-v1"
        || featuredIds.has(watch.id) && baseline.searches[`${watch.id}:commons`]?.method !== method));
    const pinned = [...due].filter((watch) => featuredIds.has(watch.id));
    const order = [...due].sort((a, b) => brandTier(a.brandSlug) - brandTier(b.brandSlug)
      || (a.brandSlug === b.brandSlug ? (leadStrength.get(b.id) ?? 0) - (leadStrength.get(a.id) ?? 0) : 0));
    const planned = [...pinned, ...order.filter((watch) => !featuredIds.has(watch.id))].slice(0, limit);
    const byBrand = new Map<string, Watch[]>();
    for (const watch of planned) {
      const key = featuredIds.has(watch.id) ? watch.id : watch.brandSlug;
      const found = byBrand.get(key) ?? [];
      found.push(watch);
      byBrand.set(key, found);
    }
    let complete = 0;
    for (const brand of byBrand.values()) {
      const batches = Array.from({ length: Math.ceil(brand.length / 8) }, (_, index) => brand.slice(index * 8, index * 8 + 8));
      while (batches.length) {
        const group = batches.shift()!;
        const at = new Date().toISOString();
        try {
          const images = await searchCommonsReferences(group);
          const newExact = await updateQueue((state) => {
            const previous = licensedExactWatchIds(state);
            for (const watch of group) {
              mergeCandidates(state, watch, "commons", images);
              state.searches[`${watch.id}:commons`] = { at, status: "complete", method };
            }
            return [...licensedExactWatchIds(state)].filter((id) => !previous.has(id)).length;
          });
          complete += group.length;
          console.log(`${group[0].brand} · ${group.length} references, ${images.length} results, ${newExact} new licensed exact-lead entries`);
        } catch (error) {
          const detail = error instanceof Error ? error.message : "Provider request failed";
          if (group.length > 1 && detail.includes("query-too-long")) {
            const half = Math.ceil(group.length / 2);
            batches.unshift(group.slice(0, half), group.slice(half));
            continue;
          }
          await updateQueue((state) => {
            for (const watch of group) {
              const key = `${watch.id}:commons`;
              if (state.searches[key]?.status !== "complete" || state.searches[key]?.method === "brand-reference-disjunction-v1") state.searches[key] = { at, status: "blocked", method, detail };
            }
          });
          console.warn(`${group[0].brand} · ${detail}`);
          if (/429|cooling down|budget exhausted|network error|maxlag|HTTP 403/i.test(detail)) {
            console.log(`Commons priority pass stopped after ${complete} of ${due.length} due entries.`);
            return;
          }
        }
      }
    }
    console.log(`Commons priority pass completed ${complete} of ${due.length} due entries.`);
  });
}
