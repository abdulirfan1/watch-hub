import { createHash } from "node:crypto";
import type { ImageLicense, ImageRights } from "../../src/types/watchImage";

const ccNames: Record<string, string> = {
  by: "CC BY", "by-sa": "CC BY-SA", "by-nc": "CC BY-NC", "by-nc-sa": "CC BY-NC-SA",
};
const supportedVersions = new Set(["1.0", "2.0", "2.5", "3.0", "4.0"]);

export function httpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port) return url.href;
  } catch { /* Invalid source URL. */ }
}

export function standardLicense(value: string): ImageLicense | undefined {
  const url = httpsUrl(value.trim().replace(/^http:\/\//i, "https://"));
  if (!url) return;
  const parsed = new URL(url);
  if (parsed.hostname !== "creativecommons.org") return;

  const cc = parsed.pathname.match(/^\/licenses\/(by(?:-nc)?(?:-sa)?)\/(\d\.\d)(?:\/([a-z]{2}(?:-[a-z]+)?))?(?:\/(?:deed(?:\.[\w-]+)?|legalcode(?:\.[\w-]+)?)?)?$/);
  if (cc && supportedVersions.has(cc[2]) && (!cc[3] || cc[2] !== "4.0")) {
    const [, kind, version, jurisdiction] = cc;
    return {
      name: ccNames[kind], version: jurisdiction ? `${version} ${jurisdiction.toUpperCase()}` : version,
      url: `https://creativecommons.org/licenses/${kind}/${version}/${jurisdiction ? jurisdiction + "/" : ""}`,
      commercialUse: !kind.includes("-nc"), modificationPermission: "allowed",
      attributionRequired: true, shareAlike: kind.endsWith("-sa"),
    };
  }

  const pd = parsed.pathname.match(/^\/publicdomain\/(zero|mark)\/1\.0(?:\/(?:deed(?:\.[\w-]+)?|legalcode(?:\.[\w-]+)?)?)?$/);
  if (pd) {
    return {
      name: pd[1] === "zero" ? "CC0" : "Public Domain", version: "1.0",
      url: `https://creativecommons.org/publicdomain/${pd[1]}/1.0/`,
      commercialUse: true, modificationPermission: "allowed", attributionRequired: false, shareAlike: false,
    };
  }
}

export const cc0 = standardLicense("https://creativecommons.org/publicdomain/zero/1.0/")!;
export const pdMark = standardLicense("https://creativecommons.org/publicdomain/mark/1.0/")!;
export const forbiddenLicense = /no[\s-]*derivatives|noncommercial[\s-]*noderivs|\bcc\s*by(?:[\s-]+nc)?[\s-]+nd\b|\/licenses\/by(?:-nc)?-nd\//i;

export function rightsFingerprint(rights: ImageRights): string {
  const { originalUrl, sourcePage, creator, title, creatorUrl, originalSourcePage, license, notices, licenseEvidenceUrl, representativeUse, expiresOn } = rights;
  const terms = { originalUrl, sourcePage, creator, title, creatorUrl, originalSourcePage, license, notices, licenseEvidenceUrl, representativeUse, expiresOn };
  return createHash("sha256").update(JSON.stringify(terms)).digest("hex");
}

export function validExpiration(value: string) {
  const date = new Date(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validPublishScope(rights: ImageRights, representative: boolean, today = new Date().toISOString().slice(0, 10)) {
  return (!rights.expiresOn || (validExpiration(rights.expiresOn) && rights.expiresOn >= today))
    && (!representative || rights.representativeUse === true || (rights.representativeUse === undefined && Boolean(standardLicense(rights.license.url))));
}
