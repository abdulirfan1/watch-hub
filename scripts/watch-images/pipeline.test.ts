import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { byId, mergeCandidates } from "./discovery";
import { renderImage } from "./files";
import type { Queue, SourceImage } from "./model";
import { manifestIssues } from "./publish";
import { containsReference, isPhotoLead, rankCandidate } from "./ranking";
import { cc0, standardLicense } from "./rights";

const submariner = byId.get("rolex-submariner-116610ln")!;
const pictured: SourceImage = {
  source: "commons", sourceKey: "1", sourcePage: "https://commons.wikimedia.org/wiki/File:Watch.jpg",
  originalUrl: "https://upload.wikimedia.org/wikipedia/commons/a/aa/Watch.jpg",
  title: "Rolex Submariner Date", description: "Ref.: 116610 LN", keywords: "black bezel stainless steel",
};

test("licenses retain commercial, attribution, and ShareAlike conditions", () => {
  const license = standardLicense("http://creativecommons.org/licenses/by-nc-sa/4.0/deed.en")!;
  assert.equal(license.name, "CC BY-NC-SA");
  assert.equal(license.commercialUse, false);
  assert.equal(license.shareAlike, true);
  assert.equal(license.attributionRequired, true);
  assert.equal(license.modificationPermission, "allowed");
  assert.equal(standardLicense("https://creativecommons.org/licenses/by/2.0")?.version, "2.0");
  assert.equal(standardLicense("https://creativecommons.org/licenses/by-sa/3.0/de/")?.version, "3.0 DE");
  assert.equal(standardLicense("https://creativecommons.org/licenses/by-nd/4.0/"), undefined);
  assert.equal(standardLicense("https://creativecommons.org/licenses/by-nc-nd/4.0/"), undefined);
  assert.equal(standardLicense("https://creativecommons.org.invalid/licenses/by/4.0/"), undefined);
  assert.equal(standardLicense("https://creativecommons.org/licenses/by/4.0deed"), undefined);
});

test("recognizes formatted references while requiring caption and variant evidence", () => {
  assert.ok(containsReference("Reference 31130423001005", "311.30.42.30.01.005"));
  assert.equal(containsReference("116610LNG", "116610LN"), false);
  assert.equal(containsReference("1116610LN", "116610LN"), false);
  assert.equal(rankCandidate(pictured, submariner, []).match, "exact-reference");
  const conflicted = { ...pictured, description: "Ref. 1116610LN. Model 116610LN was produced from 2010." };
  assert.equal(rankCandidate(conflicted, submariner, []).match, "model-family");
  assert.equal(rankCandidate({ ...pictured, description: "", keywords: "116610LN" }, submariner, []).match, "model-family");

  const black = byId.get("rolex-daytona-116500ln-black-dial")!;
  const white = byId.get("rolex-daytona-116500ln-white-dial")!;
  const variant = { ...pictured, title: "Rolex Daytona 116500LN", description: "White dial" };
  assert.equal(rankCandidate(variant, white, [white, black]).match, "exact-reference");
  assert.equal(rankCandidate(variant, black, [white, black]).match, "model-family");
});

test("filters unrelated numeric hits, replicas and AI and deduplicates sources", () => {
  const watch = byId.get("rolex-submariner-114060")!;
  assert.equal(isPhotoLead({ ...pictured, title: "Parish church 114060", description: "", keywords: "" }, watch), false);
  assert.equal(isPhotoLead({ ...pictured, description: "Replica Ref 116610LN" }, submariner), false);
  assert.equal(isPhotoLead({ ...pictured, description: "AI generated 116610LN" }, submariner), false);
  const state: Queue = { candidates: {}, searches: {} };
  mergeCandidates(state, submariner, "commons", [pictured, pictured]);
  mergeCandidates(state, submariner, "openverse", [{ ...pictured, originalUrl: pictured.originalUrl + "?tracking=1" }]);
  const [candidate] = Object.values(state.candidates);
  assert.equal(Object.keys(state.candidates).length, 1);
  assert.deepEqual(candidate.discoveredThrough, ["commons", "openverse"]);
  mergeCandidates(state, submariner, "openverse", []);
  assert.deepEqual(candidate.discoveredThrough, ["commons"]);
  mergeCandidates(state, submariner, "commons", []);
  assert.equal(Object.keys(state.candidates).length, 0);
});

test("renders WebP sizes without upscale and preserves same-format permission limits", async () => {
  const photo = await sharp({ create: { width: 1800, height: 900, channels: 3, background: "#284035" } }).jpeg().toBuffer();
  const webp = await renderImage(photo, cc0, "watch-images/example");
  assert.equal(webp.files.width, 1600);
  assert.equal(webp.files.height, 800);
  assert.equal(webp.files.thumbnailWidth, 640);
  assert.equal((await sharp(webp.assets.get(webp.files.thumbnailPath)).metadata()).format, "webp");

  const resizeOnly = await renderImage(photo, { ...cc0, modificationPermission: "resize-only" }, "watch-images/example");
  assert.match(resizeOnly.files.path, /\.jpg$/);
  assert.equal(resizeOnly.files.thumbnailWidth, 640);
  assert.ok(resizeOnly.modifications.every((note) => note.startsWith("Resized")));

  const unchanged = await renderImage(photo, { ...cc0, modificationPermission: "none" }, "watch-images/example");
  assert.equal(unchanged.files.path, unchanged.files.thumbnailPath);
  assert.deepEqual(unchanged.assets.get(unchanged.files.path), photo);

  const small = await sharp(photo).resize(200).toBuffer();
  const smallResult = await renderImage(small, cc0, "watch-images/example");
  assert.equal(smallResult.files.width, 200);
  assert.equal(smallResult.files.path, smallResult.files.thumbnailPath);
});

test("manifest validation rejects photos without recorded approval", () => {
  const id = "1".repeat(24);
  const detail = `watch-images/rolex/${submariner.id}/${id}-${"0".repeat(12)}/detail.webp`;
  const photo = {
    id, path: detail, thumbnailPath: detail, width: 100, height: 100, thumbnailWidth: 100,
    originalUrl: pictured.originalUrl, sourcePage: pictured.sourcePage, creator: "Example photographer",
    title: pictured.title, license: cc0, notices: [], licenseEvidenceUrl: pictured.sourcePage,
    licenseCheckedAt: "2026-11-27T12:00:00.000Z", modifications: [], primary: true,
    approval: "approved", match: "exact-reference", verification: { source: "commons", key: "1" },
  } as const;
  const staged = new Map([[detail, Buffer.from("fixture")]]);
  assert.deepEqual(manifestIssues({ [submariner.id]: [{ ...photo, notices: [], modifications: [] }] }, staged), []);
  const invalid = { ...photo, notices: [], modifications: [], approval: "pending" } as unknown as typeof photo;
  assert.match(manifestIssues({ [submariner.id]: [{ ...invalid, notices: [], modifications: [] }] }, staged).join(" "), /approval and rights/);
});
