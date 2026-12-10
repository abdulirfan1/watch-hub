import { createHash } from "node:crypto";
import { FEATURED_IDS } from "../../src/data/featured";
import type { WatchImageManifest } from "../../src/types";
import { candidateRightsReady } from "./assignments";
import { byId, familyKey } from "./discovery";
import type { Candidate, Queue } from "./model";
import { validPublishScope } from "./rights";
import { brandTier } from "./priorities";

export interface VisualObservation {
  assessment: "exact" | "family" | "incorrect" | "uncertain" | "poor-quality";
  watchId?: string;
  picturedReference?: string;
  distinctFrom?: string[];
  evidenceUrl?: string;
  evidence: string;
  quality?: "good" | "usable" | "detail-only" | "poor";
  duplicateOf?: string;
  usefulGallery?: boolean;
  possibleExact?: boolean;
}

const refKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

const featured = new Map(FEATURED_IDS.map((id, index) => [id, index]));
const brandSize = new Map<string, number>();
for (const { brandSlug } of byId.values()) brandSize.set(brandSlug, (brandSize.get(brandSlug) ?? 0) + 1);

export const priorityCompare = (a: string, b: string) => {
  const one = byId.get(a)!;
  const two = byId.get(b)!;
  return brandTier(one.brandSlug) - brandTier(two.brandSlug)
    || (featured.get(a) ?? featured.size) - (featured.get(b) ?? featured.size)
    || (brandSize.get(two.brandSlug) ?? 0) - (brandSize.get(one.brandSlug) ?? 0);
};

export const photoKey = (row: Candidate) => createHash("sha256")
  .update(row.sourceHash ? `bytes:${row.sourceHash.toLowerCase()}`
    : row.source === "manual" ? `bytes:${row.sourceKey}` : `${row.source}:${row.sourceKey}\n${row.originalUrl}`)
  .digest("hex").slice(0, 24);

export function groupPhotographs(queue: Queue) {
  const groups = new Map<string, Candidate[]>();
  for (const row of Object.values(queue.candidates)) {
    if (!byId.has(row.watchId)) continue;
    const key = photoKey(row);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return groups;
}

function evidenceScore(a: Candidate, b: Candidate) {
  return Number(candidateRightsReady(b)) - Number(candidateRightsReady(a)) || b.score - a.score || a.id.localeCompare(b.id);
}

function unrelated(row: Candidate) {
  return /\b(?:replica|counterfeit|AI[- ]generated|computer[- ]generated render|official logo|company logo)\b/i.test(row.title)
    || /^(?:(?:Rolex|TAG Heuer)\s+)?(?:24 hours (?:of|at) (?:Daytona|Le Mans)|Daytona 500)\b/i.test(row.title);
}

export function buildCuration(queue: Queue, visual: Record<string, VisualObservation>, manifest: WatchImageManifest = {}) {
  const pictures = groupPhotographs(queue);
  const slots = new Map<string, { exact: boolean; any: boolean }>();
  function record(id: string, exact: boolean) {
    slots.set(id, { exact: exact || Boolean(slots.get(id)?.exact), any: true });
  }
  for (const [id, photos] of Object.entries(manifest)) {
    for (const photo of photos) record(id, photo.match === "exact-reference");
  }
  for (const row of Object.values(queue.candidates)) {
    if (row.approval !== "approved") continue;
    if (row.match === "exact-reference") record(row.watchId, true);
    for (const id of row.representativeFor ?? []) record(id, false);
  }

  const groups = [...pictures].map(([key, rows]) => {
    const pending = rows.filter((row) => row.approval === "pending").sort(evidenceScore);
    const licensed = pending.filter(candidateRightsReady);
    const photo = pending[0] ?? [...rows].sort(evidenceScore)[0];
    const observation = visual[key];
    const pictured = observation?.watchId ? byId.get(observation.watchId) : undefined;
    const exact = licensed.filter((row) => !slots.get(row.watchId)?.exact && (row.match === "exact-reference"
      || observation?.possibleExact === true && row.watchId === pictured?.id));
    const family = licensed.filter((row) => row.match !== "unverified" && !slots.get(row.watchId)?.any && validPublishScope(row.rights!, true));
    const originalExact = licensed.filter((row) => row.match === "exact-reference");
    const explicit = pictured && originalExact.find((row) => row.watchId === pictured.id);
    const good = observation?.quality === "good" || observation?.quality === "usable";
    const picturedReference = observation?.picturedReference ?? (observation?.distinctFrom ? undefined : pictured?.reference);
    const matchesFamily = (row: Candidate) => {
      const target = byId.get(row.watchId)!;
      if (!pictured || familyKey(target) !== familyKey(pictured)) return false;
      if (picturedReference && refKey(target.reference) === refKey(picturedReference)) return false;
      return observation?.distinctFrom ? observation.distinctFrom.includes(row.watchId) : Boolean(picturedReference);
    };
    const disposition = queue.photoTriage?.[key]?.at(-1)?.disposition;
    const duplicate = observation?.duplicateOf && observation.duplicateOf !== key && pictures.has(observation.duplicateOf);
    const approved = rows.find((row) => row.approval === "approved" && (row.match === "exact-reference" || row.representativeFor?.length));
    const exactRow = good && observation?.assessment === "exact" && pictured
      ? exact.find((row) => row.watchId === pictured.id && row.match === "exact-reference") : undefined;
    const verifiedFamily = good && (observation?.assessment === "family" || observation?.assessment === "exact");
    const targets = (verifiedFamily ? family.filter(matchesFamily) : family.filter((row) => row.match === "model-family"))
      .map((row) => row.watchId).filter((id, index, ids) => ids.indexOf(id) === index).sort(priorityCompare);
    const verifiedAnchor = approved?.watchId ?? exactRow?.watchId ?? explicit?.watchId;
    const representative = verifiedFamily && targets.length > 0;
    const issue = disposition === "deprioritized" ? "Deprioritized"
      : duplicate ? "Duplicate"
      : observation?.assessment === "incorrect" || unrelated(photo) ? "Incorrect or unrelated"
      : observation?.assessment === "poor-quality" || observation?.quality === "poor" ? "Poor image quality"
      : !licensed.length ? "Insufficient licensing evidence" : undefined;
    const classification = !pending.length ? "Reviewed" : issue ?? (exactRow ? "Strong exact-reference recommendation"
      : representative ? "Suitable representative image"
      : exact.length ? "Possible exact-reference match"
      : targets.length && !observation ? "Family lead needing visual evidence" : "Insufficient identification evidence");
    const eligible = pending.length > 0 && !issue;
    const lead = exactRow ?? (verifiedAnchor ? licensed.find((row) => row.watchId === verifiedAnchor) : undefined)
      ?? (verifiedFamily ? licensed.find((row) => row.watchId === targets[0]) : exact[0])
      ?? licensed.find((row) => row.watchId === targets[0]) ?? photo;
    const record = exactRow ?? approved ?? lead;
    const representativeAllowed = record.rights && validPublishScope(record.rights, true);
    return {
      key, candidateId: record.id, watchId: record.watchId, title: photo.title,
      sourcePage: photo.sourcePage, originalUrl: photo.originalUrl, approval: record.approval,
      classification, disposition, observation, count: rows.length, pending: pending.length,
      associated: [...new Set(rows.map((row) => row.watchId))].sort(priorityCompare),
      exact: eligible ? exactRow?.watchId : undefined,
      possibleExact: eligible ? [...new Set(exact.map((row) => row.watchId))].sort(priorityCompare) : [],
      representative: eligible && representative && representativeAllowed ? targets : [],
      provisional: eligible ? targets : [],
      gallery: eligible && observation?.usefulGallery === true && explicit && observation.assessment === "exact"
        ? explicit.watchId : undefined,
      score: lead.score,
    };
  });
  type Group = typeof groups[number];
  const tier = (ids: string[]) => Math.min(...ids.map((id) => brandTier(byId.get(id)!.brandSlug)));
  const compare = (a: Group, b: Group) => tier(a.associated) - tier(b.associated)
    || Number(b.associated.some((id) => featured.has(id))) - Number(a.associated.some((id) => featured.has(id)))
    || Number(b.observation?.quality === "good") - Number(a.observation?.quality === "good")
    || b.score - a.score || priorityCompare(a.associated[0], b.associated[0]) || a.key.localeCompare(b.key);
  groups.sort(compare);
  const covered = new Set<string>();
  const exactPrimary = new Set<string>();
  const recommendation = new Map<string, { photo: Group; exact?: string; representative: string[] }>();
  for (const photo of groups) {
    if (!photo.exact || exactPrimary.has(photo.exact)) continue;
    exactPrimary.add(photo.exact);
    covered.add(photo.exact);
    recommendation.set(photo.key, { photo, exact: photo.exact, representative: [] });
  }
  const representativeGroups = groups.filter((photo) => photo.representative.length > 0);
  while (representativeGroups.length) {
    const remaining = (photo: Group) => photo.representative.filter((id) => !covered.has(id));
    representativeGroups.sort((a, b) => tier(a.representative) - tier(b.representative)
      || Number(remaining(b).some((id) => featured.has(id))) - Number(remaining(a).some((id) => featured.has(id)))
      || remaining(b).length - remaining(a).length
      || Number(recommendation.has(b.key)) - Number(recommendation.has(a.key)) || compare(a, b));
    const photo = representativeGroups.shift()!;
    const targets = remaining(photo);
    if (!targets.length) continue;
    for (const id of targets) covered.add(id);
    const row = recommendation.get(photo.key) ?? { photo, representative: [] };
    row.representative = targets;
    recommendation.set(photo.key, row);
  }
  const galleryReferences = new Set<string>();
  const gallery = groups.filter((photo) => {
    const id = photo.gallery;
    if (!id || recommendation.has(photo.key) || galleryReferences.has(id) || (!exactPrimary.has(id) && !slots.get(id)?.exact)) return false;
    galleryReferences.add(id);
    return true;
  });

  const provisional = new Set(groups.flatMap((photo) => [...photo.possibleExact, ...photo.provisional]));
  const next = new Set<string>();
  const followup = new Set<string>();
  const exactFollowup = new Set<string>();
  for (const photo of groups) {
    const references = photo.possibleExact.filter((id) => !exactPrimary.has(id) && !exactFollowup.has(id));
    if (!references.length || photo.observation?.quality === "detail-only") continue;
    followup.add(photo.key);
    for (const id of references) {
      exactFollowup.add(id);
      next.add(id);
    }
  }
  const unresolved = (photo: Group) => photo.provisional.filter((id) => !covered.has(id) && !next.has(id));
  const tentative = groups.filter((photo) => !recommendation.has(photo.key) && !photo.observation?.assessment && unresolved(photo).length);
  while (tentative.length) {
    tentative.sort((a, b) => tier(a.associated) - tier(b.associated)
      || unresolved(b).length - unresolved(a).length || compare(a, b));
    const photo = tentative.shift()!;
    const ids = unresolved(photo);
    if (!ids.length) continue;
    followup.add(photo.key);
    for (const id of ids) next.add(id);
  }
  return { groups, recommended: [...recommendation.values()].sort((a, b) => compare(a.photo, b.photo)),
    gallery, covered, provisional, followup, next };
}
