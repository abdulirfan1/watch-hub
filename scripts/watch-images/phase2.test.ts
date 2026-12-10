import assert from "node:assert/strict";
import test from "node:test";
import type { PublishedWatchImage } from "../../src/types";
import { assignmentIssues, candidateRightsReady, familyTargets, picturedWatch } from "./assignments";
import { byId, searchDue, priorityWatches } from "./discovery";
import { collectCoverage, duplicateKey } from "./coverage";
import type { Candidate, Queue } from "./model";
import { manifestIssues } from "./publish";
import { alternateQueries, isPhotoLead, referenceForms } from "./ranking";
import { cc0 } from "./rights";

const anchor = byId.get("rolex-submariner-116610ln")!;
const actual = byId.get("rolex-submariner-114060")!;
const sameFamily = byId.get("rolex-submariner-16610lv")!;
const outsideFamily = byId.get("rolex-gmt-master-ii-116710blnr")!;
const pictured = { reference: actual.reference, watchId: actual.id };
const id = "1".repeat(24);
const originalUrl = "https://upload.wikimedia.org/example.jpg";
const sourcePage = "https://commons.wikimedia.org/wiki/File:Example.jpg";
const path = `watch-images/shared/${"2".repeat(64)}-allowed/detail.webp`;
const photo: PublishedWatchImage = {
  id, path, thumbnailPath: path, width: 100, height: 100, thumbnailWidth: 100,
  originalUrl, sourcePage, creator: "Fixture author", title: "Fixture watch", license: cc0,
  notices: [], licenseEvidenceUrl: sourcePage, licenseCheckedAt: "2026-11-27T12:00:00.000Z",
  modifications: [], primary: true, approval: "approved", match: "model-family", pictured,
  verification: { source: "commons", key: "42" },
};

test("representative approval targets explicit same-family references", () => {
  assert.deepEqual(picturedWatch(anchor, "", "114060"), pictured);
  assert.deepEqual(familyTargets(anchor, [anchor.id, anchor.id, sameFamily.id], pictured), [anchor.id, sameFamily.id]);
  assert.match(assignmentIssues(anchor, pictured, [outsideFamily.id]) ?? "", /model family/);
  assert.match(assignmentIssues(anchor, pictured, [actual.id]) ?? "", /different reference/);
  assert.throws(() => picturedWatch(anchor, outsideFamily.id, ""), /model family/);
});

test("shared renditions pass the audit and exact photos outrank representatives", () => {
  const exact = { ...photo, pictured: undefined, match: "exact-reference" as const, id: "3".repeat(24) };
  const staged = new Map([[path, Buffer.from("fixture")], [path.replace("detail", "thumbnail"), Buffer.from("fixture")]]);
  assert.deepEqual(manifestIssues({ [anchor.id]: [photo], [sameFamily.id]: [photo] }, staged), []);
  assert.match(manifestIssues({ [anchor.id]: [photo, { ...exact, primary: false }] }, staged).join(" "), /prioritize an exact/);
  assert.match(manifestIssues({ [actual.id]: [photo] }, staged).join(" "), /invalid representative/);
  assert.deepEqual(manifestIssues({ [anchor.id]: [{ ...photo, primary: false }, exact] }, staged), []);
});

test("manufacturer editorial terms need an independent grant", () => {
  const row: Candidate = {
    id, watchId: anchor.id, title: "Editorial image", source: "certina", sourceKey: "42", originalUrl, sourcePage,
    description: "", keywords: "", discoveredThrough: [], match: "model-family", approval: "pending", score: 0, signals: [], rights: photo,
  };
  assert.equal(candidateRightsReady(row), false);
  assert.equal(candidateRightsReady({ ...row, source: "manual" }), true);
  assert.equal(candidateRightsReady({ ...row, source: "commons", requiresManualFile: true }), false);
});

test("search checkpoints resume blocked work and skip completed scopes", () => {
  const checkpoint = { at: "2026-11-27T12:00:00Z", status: "complete" as const };
  assert.equal(searchDue(checkpoint, "commons-family", anchor, false), false);
  assert.equal(searchDue(checkpoint, "commons-family", anchor, true), true);
  assert.equal(searchDue({ ...checkpoint, status: "blocked" }, "commons-family", anchor, false), true);
  assert.equal(searchDue(undefined, "commons-family", anchor, false), true);
  assert.equal(searchDue(undefined, "certina", anchor, false), false);
  assert.equal(priorityWatches([sameFamily, anchor])[0].id, anchor.id);
});

test("matching handles punctuation and uses aliases only as supporting evidence", () => {
  assert.deepEqual(referenceForms("311.30.42.30.01.005"), [
    "311.30.42.30.01.005", "31130423001005", "311 30 42 30 01 005", "311-30-42-30-01-005",
  ]);
  const tudor = byId.get("tudor-black-bay-58-79030n")!;
  assert.ok(alternateQueries(tudor).includes("Tudor Black Bay Fifty-Eight"));
  const daytona = byId.get("rolex-daytona-116500ln")!;
  assert.equal(isPhotoLead({ source: "commons", sourceKey: "1", sourcePage, originalUrl,
    title: "Rolex 24 Hours at Daytona", description: "Sports cars passing the grandstand", keywords: "Daytona Raceway" }, daytona), false);
});

test("coverage separates exact, representative, and unresolved entries and tracks duplicates", () => {
  const row: Candidate = {
    id, watchId: anchor.id, title: "Lead", source: "commons", sourceKey: "42", sourceHash: "a".repeat(40),
    originalUrl, sourcePage, description: "", keywords: "", discoveredThrough: ["commons-family"],
    match: "model-family", approval: "pending", score: 0, signals: [], rights: photo,
  };
  assert.equal(duplicateKey(row), duplicateKey({ ...row, watchId: sameFamily.id, id: "4".repeat(24) }));
  const queue: Queue = {
    candidates: { [row.id]: row },
    searches: { [`${anchor.id}:commons-family`]: { status: "complete", at: "2026-11-27T12:00:00Z" } },
  };
  const { brands, entries } = collectCoverage(queue, { [sameFamily.id]: [photo] });
  assert.equal(entries.get(anchor.id)?.licensedRepresentative, 1);
  assert.equal(entries.get(anchor.id)?.licensedExact, 0);
  assert.equal(brands.get("rolex")?.representative, 1);
  assert.equal(brands.get("rolex")?.searched, 1);
  assert.equal(entries.get(anchor.id)?.targeted, false);
});
