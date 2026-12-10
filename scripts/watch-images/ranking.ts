import type { Watch } from "../../src/types";
import type { SourceImage } from "./model";

const normalized = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const words = (value: string) => normalized(value).match(/[a-z0-9]+/g) ?? [];

function containsPhrase(text: string, phrase: string | null | undefined): boolean {
  if (!phrase || words(phrase).length === 0) return false;
  return ` ${words(text).join(" ")} `.includes(` ${words(phrase).join(" ")} `);
}

export function containsReference(text: string, reference: string): boolean {
  const parts = words(reference);
  if (!parts.length) return false;
  // A reference can appear with or without its internal separators.
  const separated = parts.join("[ ._/-]*");
  const suffix = parts.join("").match(/^([a-z]*\d+)([a-z]+)$/);
  const patterns = suffix ? [separated, `${suffix[1]}[ ._/-]*${suffix[2]}`] : [separated];
  return new RegExp(`(?:^|[^a-z0-9])(?:${patterns.join("|")})(?![a-z0-9])`, "i").test(normalized(text));
}

function features(value: string | null | undefined): string {
  return (value ?? "").replace(/\s*\([^)]*\)/g, "").trim();
}

const familyAliases: Record<string, string[]> = {
  "tudor/black-bay-58": ["Black Bay Fifty-Eight"],
  "omega/speedmaster-professional": ["Moonwatch"],
  "omega/seamaster-diver-300m": ["Seamaster Professional 300M", "SMP 300"],
  "rolex/submariner": ["Oyster Perpetual Submariner"],
  "rolex/gmt-master-ii": ["GMT Master II"],
  "seiko/prospex-turtle": ["Seiko Turtle"],
  "seiko/prospex-samurai": ["Seiko Samurai"],
  "seiko/prospex-monster": ["Seiko Monster"],
  "seiko/skx": ["Seiko SKX diver"],
  "seiko/prospex-spb143": ["SBDC101"],
  "seiko/prospex-spb147": ["SBDC105"],
  "seiko/prospex-spb151": ["SBDC109"],
  "seiko/prospex-spb153": ["SBDC111"],
};

export function referenceForms(reference: string): string[] {
  const parts = reference.trim().split(/[^a-z0-9]+/i).filter(Boolean);
  return [...new Set([reference, parts.join(""), parts.join(" "), parts.join("-")])].filter(Boolean);
}

function movementCode(watch: Watch): string | undefined {
  return watch.movement?.match(/\b(?:[a-z]{0,3}\d[a-z]\d{2}[a-z]?|\d{3,4}[a-z]?)\b/gi)?.at(-1);
}

function dialAndBezel(watch: Watch) {
  const bezel = watch.notes?.match(/\b((?:(?:black|blue|green|red|brown|ceramic|steel|alumin[iu]+m|fluted|smooth|bidirectional|unidirectional|rotating)\s+){1,3}bezel)\b/i)?.[1];
  return [features(watch.dialColor), bezel].filter(Boolean).join(" ");
}

export function alternateQueries(watch: Watch): string[] {
  const aliases = familyAliases[`${watch.brandSlug}/${watch.modelSlug}`] ?? [];
  const movement = movementCode(watch);
  const appearance = dialAndBezel(watch);
  return [...new Set([
    ...referenceForms(watch.reference).map((reference) => `${watch.brand} ${reference}`),
    ...[watch.nickname, watch.variant, ...aliases].filter(Boolean).map((label) => `${watch.brand} ${label}`),
    ...(movement ? [`${watch.brand} ${watch.model} ${movement}`] : []),
    ...(appearance ? [`${watch.brand} ${watch.model} ${appearance}`] : []),
  ])];
}

export function searchQueries(watch: Watch): string[] {
  const model = [watch.brand, watch.model, watch.nickname, watch.variant].filter(Boolean).join(" ");
  return [watch.reference, `${watch.brand} ${watch.reference}`, `${model} ${watch.reference}`, model];
}

export const watchContext = (text: string) => /\b(?:watch(?:es)?|wristwatch(?:es)?|chronograph(?:s)?|timepieces?|horolog\w*|dial|calibre|caliber|bracelet|diver|wrist|montre|armbanduhr)\b/i.test(text);

export function rankCandidate(image: SourceImage, watch: Watch, family: Watch[]) {
  const caption = `${image.title} ${image.description}`;
  const metadata = `${caption} ${image.keywords}`;
  const reference = containsReference(caption, watch.reference);
  const brand = containsPhrase(metadata, watch.brand);
  const model = containsPhrase(metadata, watch.model);
  const nickname = containsPhrase(metadata, watch.nickname);
  const recognizedFamily = (familyAliases[`${watch.brandSlug}/${watch.modelSlug}`] ?? []).some((alias) =>
    !/^\w+\d+$/.test(alias) && containsPhrase(metadata, alias));
  const variant = containsPhrase(caption, watch.variant);
  const compact = (ref: string) => words(ref).join("");
  const explicitReferences = [...normalized(caption).matchAll(
    /\b(?:ref(?:erence)?\.?)(?:\s*(?:no\.?|number))?[\s:#.]*([a-z]*\d[a-z0-9]*(?:[./_-][a-z0-9]+)*(?: [a-z]{1,4}\b)?)/g,
  )].map((match) => match[1]);
  const competingReference = explicitReferences.some((value) =>
    compact(value).length >= 5 && !containsReference(value, watch.reference))
    || family.some((other) => compact(other.reference) !== compact(watch.reference)
      && compact(other.reference).length >= 5 && containsReference(caption, other.reference));
  const variantConflict = family.some((other) =>
    other.id !== watch.id && compact(other.reference) === compact(watch.reference)
    && other.variant !== watch.variant && containsPhrase(caption, other.variant));
  const uncertain = competingReference || variantConflict || (watch.isVariant && !variant);
  const match = reference && (brand || model) && !uncertain && image.metadataOrigin !== "aggregator" ? "exact-reference"
    : brand && (model || nickname || recognizedFamily) ? "model-family" : "unverified";

  const bezel = watch.notes?.match(/\b((?:(?:black|blue|green|red|brown|ceramic|steel|alumin[iu]+m|fluted|smooth|bidirectional|unidirectional|rotating)\s+){1,3}bezel)\b/i)?.[1];
  const matches = [
    ["Reference in original caption", 70, reference],
    ["Reference in source tags", 15, !reference && containsReference(image.keywords, watch.reference)],
    ["Brand", 12, brand], ["Model", 14, model], ["Family alias", 9, recognizedFamily], ["Nickname", 8, nickname], ["Variant", 12, variant],
    ["Movement or caliber", 5, containsPhrase(metadata, movementCode(watch))],
    ["Dial", 5, containsPhrase(metadata, watch.dialColor)],
    ["Bezel", 5, containsPhrase(metadata, bezel)],
    ["Case material", 4, containsPhrase(metadata, features(watch.caseMaterial))],
    ["Bracelet or strap", 4, containsPhrase(metadata, features(watch.bracelet))],
    ["Competing reference in caption", -65, competingReference],
    ["Competing variant in caption", -65, variantConflict],
    ["Variant not identified in caption", -25, watch.isVariant && !variant],
  ] as const;
  return {
    match,
    score: matches.reduce((total, [, weight, yes]) => total + (yes ? weight : 0), 0),
    signals: matches.filter(([, , yes]) => yes).map(([label]) => label),
  } as const;
}

export function isPhotoLead(image: SourceImage, watch: Watch): boolean {
  const metadata = `${image.title} ${image.description} ${image.keywords}`;
  if (/\b(?:AI[- ]generated|generated (?:with|by) (?:AI|Midjourney|DALL.E)|computer[- ]generated render|replica|homage|counterfeit)\b/i.test(metadata)) {
    return false;
  }
  const body = `${image.title} ${image.description}`;
  if (watch.modelSlug === "daytona" && /\b(?:daytona\s*500|24\s*(?:hours?|hrs?|hour)|daytona prototype)\b/i.test(metadata)
      && !watchContext(body)) return false;
  const reference = containsReference(metadata, watch.reference);
  const brand = containsPhrase(metadata, watch.brand);
  const model = containsPhrase(metadata, watch.model);
  const nickname = containsPhrase(metadata, watch.nickname);
  const familyAlias = (familyAliases[`${watch.brandSlug}/${watch.modelSlug}`] ?? []).some((alias) =>
    !/^\w+\d+$/.test(alias) && containsPhrase(metadata, alias));
  const familyCaption = `${image.title} ${image.description}`;
  const context = watchContext(metadata);
  const specificModel = words(watch.model).length > 1;
  const compact = (text: string) => words(text).join("");
  const namedInTitle = compact(image.title).includes(compact(watch.brand + watch.model));
  const familyEvidence = brand && (model || nickname || familyAlias) && (context || namedInTitle || (specificModel
    && (containsPhrase(familyCaption, watch.model) || containsPhrase(familyCaption, watch.nickname))));
  return familyEvidence || (reference && (brand || model || context));
}
