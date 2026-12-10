import type { PicturedWatch } from "../../src/types";
import type { Watch } from "../../src/types/watch";
import { byId, families, familyKey } from "./discovery";
import type { Candidate } from "./model";
import { validPublishScope } from "./rights";
import { containsReference, rankCandidate } from "./ranking";

const referenceKey = (reference: string) => reference.toLowerCase().replace(/[^a-z0-9]/g, "");

export function picturedWatch(anchor: Watch, watchId: unknown, reference: unknown): PicturedWatch {
  const family = families.get(familyKey(anchor)) ?? [];
  const chosen = typeof watchId === "string" && watchId ? byId.get(watchId) : undefined;
  if (watchId && (!chosen || familyKey(chosen) !== familyKey(anchor))) throw new Error("Choose a pictured watch from the same model family");
  if (chosen) return { watchId: chosen.id, reference: chosen.reference };
  const label = typeof reference === "string" ? reference.trim() : "";
  if (label.length > 100) throw new Error("Pictured reference must be 100 characters or fewer");
  if (!label) return {};
  const matches = family.filter((watch) => referenceKey(watch.reference) === referenceKey(label));
  const base = matches.find((watch) => !watch.isVariant);
  return { reference: label, watchId: base?.id ?? (matches.length === 1 ? matches[0].id : undefined) };
}

export function assignmentIssues(anchor: Watch, pictured: PicturedWatch, targetIds: string[]): string | undefined {
  if (pictured.watchId) {
    const watch = byId.get(pictured.watchId);
    if (!watch || familyKey(watch) !== familyKey(anchor) || pictured.reference === undefined
        || referenceKey(pictured.reference) !== referenceKey(watch.reference)) return "Pictured reference must belong to the same model family";
  }
  for (const id of targetIds) {
    const target = byId.get(id);
    if (!target || familyKey(target) !== familyKey(anchor)) return "Choose only references from this model family";
    if (pictured.watchId === id || (pictured.reference && referenceKey(pictured.reference) === referenceKey(target.reference))) {
      return "A representative assignment must depict a different reference";
    }
  }
}

export function familyTargets(anchor: Watch, ids: unknown, pictured: PicturedWatch): string[] {
  if (!Array.isArray(ids) || !ids.every((id): id is string => typeof id === "string")) throw new Error("Select catalog references");
  const targets = [...new Set(ids)];
  const issue = assignmentIssues(anchor, pictured, targets);
  if (issue) throw new Error(issue);
  return targets;
}

export function suggestedPictured(candidate: Candidate, watch: Watch): string | undefined {
  const family = families.get(familyKey(watch)) ?? [];
  const caption = `${candidate.title} ${candidate.description}`;
  const matches = family.filter((other) => other.id !== watch.id && !other.isVariant
    && referenceKey(other.reference) !== referenceKey(watch.reference)
    && containsReference(caption, other.reference)
    && rankCandidate(candidate, other, family).match === "exact-reference");
  return matches.length === 1 ? matches[0].id : undefined;
}

export function candidateRightsReady(candidate: Candidate) {
  return Boolean(candidate.rights && validPublishScope(candidate.rights, false) && !candidate.requiresManualFile && candidate.source !== "certina" && candidate.source !== "flickr");
}
