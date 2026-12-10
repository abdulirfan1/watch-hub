import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import ContributePhotosPage from "../../src/pages/ContributePhotosPage";
import type { Candidate, Queue } from "./model";

const directory = mkdtempSync(join(tmpdir(), "watch-hub-test-"));
process.env.WATCH_IMAGE_WORKSPACE = directory;
const { byId } = await import("./discovery");
const { buildCuration, photoKey } = await import("./curation");
const { cc0, validPublishScope } = await import("./rights");
const { reviewCandidate, submitManual } = await import("./review-actions");
const { commonsReferenceBatchQuery } = await import("./sources");
const { readQueue } = await import("./storage");
const { manifestIssues } = await import("./publish");
after(() => rmSync(directory, { recursive: true, force: true }));

const reference = "rolex-submariner-116610ln";
const other = "rolex-submariner-114060";
const third = "rolex-submariner-16610lv";
const outside = "rolex-gmt-master-ii-116710blnr";
const sourcePage = "https://commons.wikimedia.org/wiki/File:Watch.jpg";
const originalUrl = "https://upload.wikimedia.org/watch.jpg";
const rights = { sourcePage, originalUrl, licenseEvidenceUrl: sourcePage, license: cc0, creator: "Photographer",
  title: "Copyrighted fixture", notices: [], licenseCheckedAt: "2026-11-27T12:00:00Z" };

function row(id: string, watchId: string, sourceHash: string, match: Candidate["match"], score = 100): Candidate {
  return { id, watchId, sourceHash, match, score, source: "commons", sourceKey: sourceHash, sourcePage, originalUrl,
    title: "Rolex Submariner", description: "", keywords: "", discoveredThrough: ["commons"], signals: [], approval: "pending", rights };
}

function queue(...rows: Candidate[]): Queue {
  return { candidates: Object.fromEntries(rows.map((row) => [row.id, row])), searches: {} };
}

test("groups repeat source bytes and recommends one primary with same-family coverage", () => {
  const exact = row("one", reference, "a", "exact-reference");
  const fallback = row("two", reference, "b", "exact-reference", 50);
  const photoRows = [exact, row("three", other, "a", "model-family"), row("four", third, "a", "model-family"),
    row("five", outside, "a", "model-family"), fallback];
  const evidence = { assessment: "exact", watchId: reference, quality: "good", evidence: "Full watch and consistent original source" } as const;
  const before = buildCuration(queue(...photoRows), {});
  assert.equal(before.groups.length, 2);
  assert.equal(before.recommended.length, 0);
  assert.ok(before.followup.has(photoKey(exact)));
  const after = buildCuration(queue(...photoRows), { [photoKey(exact)]: evidence, [photoKey(fallback)]: evidence });
  assert.equal(after.recommended.length, 1);
  assert.equal(after.recommended[0].photo.candidateId, exact.id);
  assert.deepEqual(new Set(after.recommended[0].representative), new Set([other, third]));
  assert.ok(!after.covered.has(outside));
  assert.equal(exact.approval, "pending");
});

test("consolidates an observed crop and selects a useful detail only with a primary", () => {
  const first = row("one", reference, "a", "exact-reference");
  const crop = row("two", reference, "b", "exact-reference");
  const detail = row("three", reference, "c", "exact-reference");
  const evidence = { assessment: "exact", watchId: reference, quality: "good", evidence: "Reference and dial supported" } as const;
  const observed = { [photoKey(first)]: evidence, [photoKey(crop)]: { ...evidence, duplicateOf: photoKey(first) },
    [photoKey(detail)]: { ...evidence, quality: "detail-only" as const, usefulGallery: true } };
  const result = buildCuration(queue(first, crop, detail), observed);
  assert.equal(result.groups.find((group) => group.key === photoKey(crop))?.classification, "Duplicate");
  assert.equal(result.gallery[0].key, photoKey(detail));
  const dismissed = queue(first, crop, detail);
  dismissed.photoTriage = { [photoKey(first)]: [{ disposition: "deprioritized", at: "now" }] };
  assert.equal(buildCuration(dismissed, observed).recommended.length, 0);
  dismissed.photoTriage[photoKey(first)].push({ disposition: "restore", at: "later" });
  assert.equal(buildCuration(dismissed, observed).recommended.length, 1);
});

test("outside-catalog references exclude matching references and other families", () => {
  const anchor = row("one", reference, "a", "model-family");
  const related = row("two", other, "a", "model-family");
  const result = buildCuration(queue(anchor, related, row("three", outside, "a", "model-family")), {
    [photoKey(anchor)]: { assessment: "family", watchId: reference, picturedReference: "116610 LN", quality: "good", evidence: "Caption and dial" },
  });
  assert.deepEqual(result.recommended[0].representative, [other]);
  assert.equal(result.recommended[0].photo.candidateId, related.id);
});

test("an identified edition without a precise reference only suggests documented distinct targets", () => {
  const anchor = row("one", reference, "a", "model-family");
  const related = row("two", other, "a", "model-family");
  const crossFamily = row("three", outside, "a", "model-family");
  const result = buildCuration(queue(anchor, related, crossFamily), {
    [photoKey(anchor)]: { assessment: "family", watchId: reference, distinctFrom: [other, outside], quality: "good",
      evidence: "Original description names the limited edition. Its reference remains unconfirmed." },
  });
  assert.deepEqual(result.recommended[0].representative, [other]);
});

test("contribution intake records permission and cannot self-approve", async () => {
  const file = (await sharp({ create: { width: 32, height: 32, channels: 3, background: "white" } }).png().toBuffer()).toString("base64");
  const terms = { watchId: reference, title: "My photo", creator: "Test photographer", file,
    sourcePage: "https://github.com/example/catalog/issues/1", originalUrl: "https://example.org/photo.png",
    licenseEvidenceUrl: "https://github.com/example/catalog/issues/1#issue-1",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" };
  await assert.rejects(submitManual(terms), /Confirm/);
  await assert.rejects(submitManual({ ...terms, confirmRights: true, licenseUrl: "https://creativecommons.org/licenses/by-nd/4.0/" }), /NoDerivatives/);
  const submitted = await submitManual({ ...terms, confirmRights: true, approval: "approved" });
  assert.equal(submitted.approval, "pending");
  assert.ok(submitted.rights?.license.shareAlike);
  await assert.rejects(reviewCandidate(submitted.id, { action: "approve", classification: "exact", confirmRights: true }), /Confirm/);
  await assert.rejects(reviewCandidate(submitted.id, { action: "approve", classification: "exact",
    confirmRights: true, confirmExact: true }), /evidence/);
  await reviewCandidate(submitted.id, { action: "approve", classification: "exact", confirmRights: true, confirmExact: true, evidence: "Reviewed original with source reference." });
  await assert.rejects(reviewCandidate(submitted.id, { action: "assign", confirmFamily: true, targets: [outside] }), /model family/);
  await reviewCandidate(submitted.id, { action: "assign", confirmFamily: true, targets: [other] });
  assert.deepEqual(readQueue().candidates[submitted.id].representativeFor, [other]);
  await reviewCandidate(submitted.id, { action: "rejected", evidence: "Requires a different image." });
  await reviewCandidate(submitted.id, { action: "pending" });
  assert.ok(readQueue().candidates[submitted.id].reviewHistory?.some((entry) => entry.approval === "rejected"));
  await assert.rejects(submitManual({ ...terms, confirmRights: true }), /already have a review record/);
});

test("custom grants keep representative display and expiration explicit", async () => {
  const custom = { ...rights, license: { ...cc0, url: "https://example.org/grant", name: "Written permission" } };
  assert.ok(!validPublishScope(custom, true));
  assert.ok(validPublishScope({ ...custom, representativeUse: true }, true));
  assert.ok(!validPublishScope({ ...custom, expiresOn: "2026-02-31" }, false, "2026-01-01"));
  assert.ok(!validPublishScope({ ...custom, expiresOn: "2026-11-26" }, false, "2026-11-27"));
  const path = `watch-images/shared/${"1".repeat(64)}-allowed/detail.webp`;
  const assets = new Map([[path, Buffer.from("fixture")]]);
  const published = { ...custom, path, thumbnailPath: path, width: 32, height: 32, thumbnailWidth: 32,
    match: "model-family", pictured: { watchId: other, reference: "114060" }, approval: "approved",
    id: "2".repeat(24), notices: ["Written grant"], modifications: [], primary: true,
    verification: { source: "manual", key: "fixture" } } as const;
  const photo = { ...published, notices: [...published.notices], modifications: [] };
  assert.match(manifestIssues({ [reference]: [photo] }, assets).join(" "), /unsupported approval and rights metadata/);
  assert.deepEqual(manifestIssues({ [reference]: [{ ...photo, representativeUse: true }] }, assets), []);
});

test("the static contribution route targets a real issue template and supported licenses", () => {
  const page = renderToStaticMarkup(createElement(ContributePhotosPage));
  assert.match(page, /github\.com\/abdulirfan1\/watch-hub\/issues\/new\?template=photo-contribution\.md/);
  assert.match(page, /serial numbers/);
  assert.match(page, /creativecommons\.org\/licenses\/by-sa\/4\.0/);
  const issue = readFileSync(new URL("../../.github/ISSUE_TEMPLATE/photo-contribution.md", import.meta.url), "utf8");
  assert.match(issue, /hold the rights to license/);
});

test("Commons exact batches repeat the brand in each search clause", () => {
  const watch = byId.get(reference)!;
  const query = commonsReferenceBatchQuery([watch, byId.get(other)!]);
  assert.equal(query, '"Rolex" "116610LN" OR "Rolex" "114060" filetype:bitmap');
});
