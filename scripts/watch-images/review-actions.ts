import { resolve } from "node:path";
import type { ImageLicense, ImageRights } from "../../src/types";
import { byId, candidateId, sameReviewRights } from "./discovery";
import { downloadOriginal, raster, reviewedBytes, sha256 } from "./files";
import { candidateRightsReady, familyTargets, picturedWatch } from "./assignments";
import type { Candidate } from "./model";
import { forbiddenLicense, httpsUrl, rightsFingerprint, standardLicense, validExpiration, validPublishScope } from "./rights";
import { verifyOriginal } from "./sources";
import { atomicWrite, readQueue, updateQueue, workspace } from "./storage";

export function getCandidate(id: string) {
  const candidate = /^[a-f0-9]{24}$/.test(id) ? readQueue().candidates[id] : undefined;
  if (!candidate) throw new Error("Candidate not found");
  return candidate;
}

function required(payload: Record<string, unknown>, key: string, label: string, max = 4000) {
  const value = typeof payload[key] === "string" ? payload[key].trim() : "";
  if (!value || value.length > max) throw new Error(`Provide ${label} (${max} characters or fewer)`);
  return value;
}

function requiredUrl(payload: Record<string, unknown>, key: string, label: string) {
  const url = httpsUrl(required(payload, key, label, 2000));
  if (!url) throw new Error(`Provide an HTTPS URL for ${label}`);
  return url;
}

export async function submitManual(payload: Record<string, unknown>) {
  const watchId = required(payload, "watchId", "a watch");
  if (!byId.has(watchId)) throw new Error("Unknown watch");
  if (payload.confirmRights !== true) throw new Error("Confirm that the original terms permit publication on Watch Hub");
  const title = required(payload, "title", "the photo title", 300);
  const sourcePage = requiredUrl(payload, "sourcePage", "the original page");
  const originalUrl = requiredUrl(payload, "originalUrl", "the original image");
  const creator = required(payload, "creator", "the photographer or rights holder", 300);
  const licenseEvidenceUrl = requiredUrl(payload, "licenseEvidenceUrl", "the original rights evidence");
  const licenseUrl = requiredUrl(payload, "licenseUrl", "the license terms");
  const notices = typeof payload.notices === "string" ? payload.notices.trim() : "";
  if (notices.length > 4000) throw new Error("Attribution notices must be 4,000 characters or fewer");
  let license = standardLicense(licenseUrl);
  const custom = !license;
  const expiresOn = custom && typeof payload.expiresOn === "string" ? payload.expiresOn.trim() || undefined : undefined;
  if (expiresOn && !validExpiration(expiresOn)) throw new Error("Provide a valid permission expiration date");
  if (forbiddenLicense.test(licenseUrl)) throw new Error("NoDerivatives photos are excluded");
  if (!license) {
    const name = required(payload, "licenseName", "the explicit permission name", 150);
    const version = typeof payload.licenseVersion === "string" ? payload.licenseVersion.trim() : "";
    if (forbiddenLicense.test(name) || /creativecommons\.org$/i.test(new URL(licenseUrl).hostname)) {
      throw new Error("Use a supported Creative Commons license or separately documented permission");
    }
    if (version.length > 80) throw new Error("License version must be 80 characters or fewer");
    const removal = payload.modificationPermission;
    if (removal !== "allowed" && removal !== "resize-only" && removal !== "none") {
      throw new Error("Select what the permission allows Watch Hub to change");
    }
    license = {
      name, version: version || null, url: licenseUrl, attributionRequired: true,
      commercialUse: payload.commercialUse === true, modificationPermission: removal,
      shareAlike: payload.shareAlike === true,
    } satisfies ImageLicense;
    if (!notices) throw new Error("Record the grant and the required credit or notices for custom permission");
  }
  const image = required(payload, "file", "a photograph file", 34_000_000);
  const bytes = Buffer.from(image, "base64");
  await raster(bytes);

  const sourceKey = sha256(bytes);
  const id = candidateId(watchId, "manual", sourceKey);
  const rights: ImageRights = {
    title, creator, sourcePage, originalUrl, license, licenseEvidenceUrl,
    licenseCheckedAt: new Date().toISOString(), representativeUse: custom ? payload.representativeUse === true : undefined, expiresOn, notices: notices.split("\n").map((line) => line.trim()).filter(Boolean),
  };
  if (!validPublishScope(rights, false)) throw new Error("The supplied permission has expired");
  const candidate: Candidate = {
    id, watchId, source: "manual", sourceKey, sourcePage, originalUrl, title, description: "", keywords: "",
    match: "unverified", score: 0, signals: ["Manual submission"], rights, approval: "pending",
    discoveredThrough: [], manualFile: sourceKey,
  };
  await updateQueue((queue) => {
    if (queue.candidates[id]) throw new Error("These image bytes already have a review record for this reference. Open that record to continue.");
    atomicWrite(resolve(workspace, "manual", sourceKey), bytes);
    queue.candidates[id] = candidate;
  });
  return candidate;
}

function preserveReview(candidate: Candidate) {
  const { approval, match, review, primary, pictured, representativeFor } = candidate;
  if (review || approval !== "pending") {
    (candidate.reviewHistory ??= []).push({ approval, match, review, primary, pictured, representativeFor });
  }
}

export async function reviewCandidate(id: string, payload: Record<string, unknown>) {
  const candidate = getCandidate(id);
  const { action } = payload;
  if (action === "approve") {
    if (candidate.approval !== "pending") throw new Error("Return the candidate to pending before approving it");
    const watch = byId.get(candidate.watchId)!;
    if (payload.classification !== "exact" && payload.classification !== "representative") throw new Error("Choose how to classify this photograph");
    const representative = payload.classification === "representative";
    if (payload.confirmRights !== true || (representative ? payload.confirmFamily !== true : payload.confirmExact !== true)) {
      throw new Error("Confirm the pictured watch identity and original reuse terms");
    }
    if (!candidateRightsReady(candidate)) throw new Error("Document independent reuse permission and submit a licensed file for this candidate");
    if (!candidate.rights || !validPublishScope(candidate.rights, representative)) throw new Error("The documented grant must cover this type of use");
    const pictured = representative ? picturedWatch(watch, payload.picturedId, payload.picturedReference) : undefined;
    const targets = pictured ? familyTargets(watch, [watch.id], pictured) : undefined;
    const evidence = required(payload, "evidence", representative ? "same-family identity evidence" : "the exact-reference evidence");
    const bytes = reviewedBytes(candidate);
    if (!bytes || !candidate.rights) throw new Error("Open the licensed image preview before approving it");

    const source = await verifyOriginal(candidate);
    if (!source?.rights || !sameReviewRights(candidate, source)) {
      throw new Error("The original source evidence has changed or become unavailable. Refresh and review it again.");
    }
    const digest = sha256(bytes);
    if (!candidate.sourceHash && candidate.source !== "manual" && sha256(await downloadOriginal(source)) !== digest) {
      throw new Error("The source photo changed since you opened the preview. Refresh and review it again.");
    }
    return updateQueue((queue) => {
      const current = queue.candidates[id];
      if (!current?.rights || current.approval !== "pending" || !sameReviewRights(candidate, current)) {
        throw new Error("Candidate changed during review. Reload and review it again.");
      }
      const existing = Object.values(queue.candidates).filter((row) => (row.watchId === current.watchId || row.representativeFor?.includes(current.watchId)) && row.approval === "approved");
      if (existing.some((row) => row.review?.digest === digest)) throw new Error("An approved photograph already has the same image bytes");
      preserveReview(current);
      current.match = representative ? "model-family" : "exact-reference";
      current.pictured = pictured;
      preserveReview(current);
      current.representativeFor = targets;
      current.approval = "approved";
      current.primary = existing.length === 0;
      current.rights = { ...source.rights!, licenseCheckedAt: new Date().toISOString() };
      current.review = { evidence, at: new Date().toISOString(), digest, rightsDigest: rightsFingerprint(current.rights) };
      return current;
    });
  }

  return updateQueue((queue) => {
    const current = queue.candidates[id];
    if (!current) throw new Error("Candidate not found");
    if (action === "assign") {
      if (current.approval !== "approved" || payload.confirmFamily !== true) {
        throw new Error("Approve the photograph and confirm the selected family assignments");
      }
      const watch = byId.get(current.watchId)!;
      const pictured = current.match === "exact-reference" ? { reference: watch.reference, watchId: watch.id } : current.pictured;
      if (!pictured) throw new Error("Pictured watch information is missing");
      const targets = familyTargets(watch, payload.targets, pictured);
      if (targets.length && (!current.rights || !validPublishScope(current.rights, true))) {
        throw new Error("The documented grant must cover representative use");
      }
      if (current.match === "model-family" && !targets.includes(watch.id)) {
        throw new Error("Keep the reference used to approve this representative photograph, or revoke the approval");
      }
      const duplicate = Object.values(queue.candidates).find((row) => row.id !== id && row.approval === "approved"
        && row.review?.digest && row.review.digest === current.review?.digest
        && targets.some((id) => row.watchId === id || row.representativeFor?.includes(id)));
      if (duplicate) throw new Error("This photo is already approved for a selected reference");
      preserveReview(current);
      current.representativeFor = targets;
    } else if (action === "primary") {
      if (current.approval !== "approved") throw new Error("Approve the photograph before making it primary");
      for (const row of Object.values(queue.candidates)) {
        if (row.watchId === current.watchId && Boolean(row.primary) !== (row.id === id)) {
          preserveReview(row);
          row.primary = row.id === id;
        }
      }
    } else if (action === "rejected" || action === "incorrect" || action === "pending") {
      preserveReview(current);
      const wasPrimary = current.primary;
      current.approval = action;
      current.primary = false;
      current.pictured = undefined;
      current.representativeFor = undefined;
      current.review = {
        at: new Date().toISOString(),
        evidence: typeof payload.evidence === "string" ? payload.evidence.slice(0, 4000).trim() : "",
      };
      if (wasPrimary) {
        const next = Object.values(queue.candidates).find((row) => row.watchId === current.watchId && row.approval === "approved");
        if (next) {
          preserveReview(next);
          next.primary = true;
        }
      }
    } else {
      throw new Error("Unknown review action");
    }
    return current;
  });
}
