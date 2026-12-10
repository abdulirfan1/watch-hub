import type { Watch } from "../../src/types";
import type { ImageLicense } from "../../src/types/watchImage";
import { attr, clean, elements, htmlDocument, textOf } from "./html";
import { cached, endpoint, ProviderError } from "./http";
import type { Provider, SourceImage } from "./model";
import { alternateQueries, containsReference, isPhotoLead, rankCandidate, referenceForms, searchQueries, watchContext } from "./ranking";
import { cc0, httpsUrl, pdMark, standardLicense } from "./rights";

const commonsApi = "https://commons.wikimedia.org/w/api.php";
const flickrApi = "https://www.flickr.com/services/rest/";
const metApi = "https://collectionapi.metmuseum.org/public/collection";
const clevelandApi = "https://openaccess-api.clevelandart.org/api/artworks/";
const certinaOrigin = "https://press.certina.com";
const certinaTerms = `${certinaOrigin}/terms-and-conditions/?lang=eng`;
export const allProviders: Provider[] = ["commons-family", "commons", "openverse", "flickr", "met", "cleveland", "certina"];
export const flickrKey = process.env.FLICKR_API_KEY;

function field<T>(payload: T | undefined, provider: string): T {
  if (payload === undefined) throw new ProviderError(`Unexpected ${provider} response`);
  return payload;
}

function withRights(
  image: SourceImage, license: ImageLicense | undefined, creator: string, notices: string[] = [],
  licenseEvidenceUrl = image.sourcePage, creatorUrl?: string,
): SourceImage {
  if (!license || (license.attributionRequired && !creator)) {
    return { ...image, verificationNote: "Original source did not establish supported reuse terms and any required creator credit." };
  }
  return {
    ...image,
    rights: {
      originalUrl: image.originalUrl, sourcePage: image.sourcePage, title: image.title,
      creator, creatorUrl, originalSourcePage: image.referencedSource, license, notices: [...new Set(notices.filter(Boolean))],
      licenseEvidenceUrl, licenseCheckedAt: new Date().toISOString(),
    },
  };
}

function sourceUrl(input: string | undefined, host: string, base?: string): string | undefined {
  if (!input) return;
  try {
    const url = httpsUrl(new URL(input, base).href);
    if (url && new URL(url).hostname === host) return url;
  } catch { /* Malformed provider URL. */ }
}

const creatorLink = (markup?: string) => elements(htmlDocument(markup ?? ""), (el) => el.tagName === "a")
  .map((el) => httpsUrl(attr(el, "href"))).find(Boolean);

interface CommonsPage {
  pageid: number;
  title: string;
  imageinfo?: {
    url: string; descriptionurl: string; sha1: string; mime: string;
    extmetadata: Record<string, { value: string | number }>;
  }[];
}

type CommonsLookup = { pageids: string } | { titles: string } | { generator: string; gsrnamespace: number; gsrlimit: number; gsrsearch: string };

async function commons(params: CommonsLookup, fresh = false): Promise<SourceImage[]> {
  const result = await cached<{ query?: { pages: CommonsPage[] }; error?: { code?: string } }>(
    endpoint(commonsApi, {
      action: "query", format: "json", formatversion: 2, maxlag: 5, redirects: 1, prop: "imageinfo",
      iiprop: "url|extmetadata|sha1|mime", iiextmetadatalanguage: "en", ...params,
    }), "json", fresh,
  );
  if (result.error) throw new ProviderError(`Commons API error: ${result.error.code ?? "unknown"}`);
  return (result.query?.pages ?? []).flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime)) return [];
    const original = sourceUrl(info.url, "upload.wikimedia.org");
    const sourcePage = sourceUrl(info.descriptionurl, "commons.wikimedia.org");
    if (!original || !sourcePage) return [];
    const originalUrl = original.split("?")[0];
    const get = (key: string) => String(info.extmetadata?.[key]?.value ?? "");
    const credit = get("Credit");
    const categories = clean(get("Categories"));
    const title = clean(get("ObjectName")) || page.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "");
    const linkedOriginal = elements(htmlDocument(credit), (el) => el.tagName === "a")
      .map((el) => sourceUrl(attr(el, "href"), "www.flickr.com")).find((url) => url && flickrPhotoId(url));
    const image: SourceImage = {
      source: "commons", sourceKey: String(page.pageid), sourcePage, originalUrl, title,
      description: clean(get("ImageDescription")), keywords: `${page.title} ${categories}`,
      sourceHash: info.sha1,
      referencedSource: linkedOriginal ?? creatorLink(credit),
    };
    // Imported Flickr files need a per-file review or a check at Flickr itself.
    const restrictions = clean(get("Restrictions"));
    const reviewedImport = /(?:Flickr images reviewed by|License review (?:passed|needed and completed))/i.test(categories);
    const externalCredit = image.referencedSource && !/(?:^|\.)(?:wikimedia|wikipedia)\.org$/.test(new URL(image.referencedSource).hostname);
    if (externalCredit && !reviewedImport) {
      return [{ ...image, verificationNote: "Commons cites an outside source without a recorded license review. Verify the originating upload." }];
    }
    if (restrictions || /deletion requests|copyright violations|missing permission|license review needed|AI-generated|AI generated/i.test(categories)) {
      return [{ ...image, verificationNote: restrictions || "Commons flags this file for review or identifies it as AI-generated." }];
    }
    const publicDomain = /^(?:public domain|pd(?:-[\w-]+)?)$/i.test(clean(get("LicenseShortName")))
      && /^false$/i.test(get("Copyrighted"));
    const license = standardLicense(get("LicenseUrl")) ?? (publicDomain && !get("LicenseUrl") ? pdMark : undefined);
    return [withRights(image, license, clean(get("Artist")), [
      clean(get("Attribution")), clean(credit), clean(get("CopyrightNotice")),
      clean(get("UsageTerms")), clean(get("LicenseReview")), clean(get("ImageNotes")),
    ], sourcePage, creatorLink(get("Artist")))];
  });
}

interface FlickrPhoto {
  id: string;
  title: { _content: string };
  description: { _content: string };
  license: string;
  owner: { nsid: string; realname: string; username: string; path_alias?: string };
  urls: { url: { type: string; _content: string }[] };
  tags?: { tag: { raw: string }[] };
}

async function flickr<T extends { stat: string; code?: number; message?: string }>(method: string, params: Record<string, string | number>, fresh = false) {
  if (!flickrKey) throw new ProviderError("FLICKR_API_KEY is required for direct Flickr API access");
  const result = await cached<T>(endpoint(flickrApi, {
    method: `flickr.photos.${method}`, api_key: flickrKey, format: "json", nojsoncallback: 1, ...params,
  }), "json", fresh);
  if (result.stat !== "ok") throw new ProviderError(`Flickr API error ${result.code ?? "unknown"}`, result.code === 1 ? 404 : undefined);
  return result;
}

function flickrPhotoId(url: string): string | undefined {
  return new URL(url).pathname.match(/^\/photos\/[^/]+\/(\d+)(?:\/|$)/)?.[1];
}

function flickrAsset(url: string | undefined, id: string) {
  const secure = httpsUrl(url);
  if (!secure) return;
  const parsed = new URL(secure);
  if (/^(?:live|farm\d+|c\d+)\.staticflickr\.com$/.test(parsed.hostname)
      && new RegExp(`^/[^/]+/${id}_[a-z0-9]+(?:_[a-z])?\\.(?:jpe?g|png|webp)$`, "i").test(parsed.pathname)) {
    return secure;
  }
}

async function flickrOriginal(id: string, fresh = false): Promise<SourceImage[]> {
  const { photo } = await flickr<{ stat: string; photo: FlickrPhoto }>("getInfo", { photo_id: id }, fresh);
  const sourcePage = sourceUrl(photo.urls.url.find((u) => u.type === "photopage")?._content?.replace(/^http:/, "https:"), "www.flickr.com");
  if (!sourcePage || photo.id !== id) return [];
  const licenses = await flickr<{ stat: string; licenses: { license: { id: number; url: string }[] } }>("licenses.getInfo", {}, fresh);
  const license = standardLicense(licenses.licenses.license.find((item) => String(item.id) === photo.license)?.url ?? "");
  const sizes = await flickr<{ stat: string; sizes: { size: { source: string; width: number; height: number; media: string; label: string }[] } }>(
    "getSizes", { photo_id: id }, fresh,
  );
  const assets = sizes.sizes.size
    .filter((item) => item.media === "photo" && !/square/i.test(item.label))
    .sort((a, b) => b.width * b.height - a.width * a.height);
  const originalUrl = assets.map((item) => flickrAsset(item.source, id)).find(Boolean);
  if (!originalUrl) return [];
  const image: SourceImage = {
    source: "flickr", sourceKey: id, sourcePage, originalUrl, title: clean(photo.title._content) || "Untitled photograph",
    description: clean(photo.description._content), keywords: photo.tags?.tag.map((tag) => tag.raw).join(" ") ?? "",
  };
  const verified = withRights(image, license, photo.owner.realname || photo.owner.username, [], sourcePage,
    `https://www.flickr.com/people/${encodeURIComponent(photo.owner.nsid)}/`);
  return [{
    ...verified,
    requiresManualFile: true,
    verificationNote: verified.verificationNote ?? "Use a file supplied by the photographer or available from an independent licensed repository for permanent publication.",
  }];
}

function commonsLookup(url: string): CommonsLookup | undefined {
  const { pathname, searchParams } = new URL(url);
  const id = searchParams.get("curid") ?? pathname.match(/^\/wiki\/Special:Redirect\/page\/(\d+)$/)?.[1];
  if (id && /^\d+$/.test(id)) return { pageids: id };
  try {
    const title = decodeURIComponent(pathname.replace(/^\/wiki\//, "")).replaceAll("_", " ");
    if (title.startsWith("File:")) return { titles: title };
  } catch { /* Invalid Commons permalink. */ }
}

interface MetObject {
  objectID: number; isPublicDomain: boolean; primaryImage: string;
  objectURL: string; title: string; objectName: string; medium: string; creditLine: string; accessionNumber: string;
}

async function metOriginal(id: string, fresh = false): Promise<SourceImage[]> {
  const record = await cached<MetObject>(`${metApi}/v1/objects/${id}`, "json", fresh);
  const sourcePage = sourceUrl(record.objectURL, "www.metmuseum.org");
  const originalUrl = sourceUrl(record.primaryImage, "images.metmuseum.org");
  if (!sourcePage || !originalUrl) return [];
  return [withRights({
    source: "met", sourceKey: String(record.objectID), sourcePage, originalUrl,
    title: record.title, description: record.objectName ?? "", keywords: record.medium ?? "",
  }, record.isPublicDomain === true ? cc0 : undefined, "The Metropolitan Museum of Art", [record.creditLine],
  "https://www.metmuseum.org/policies/image-resources")];
}

interface ClevelandObject {
  id: number; url: string; title: string; description: string;
  share_license_status: string; technique: string; image_credit: string; creditline: string;
  images?: { print?: { url: string }; web?: { url: string } };
}

function clevelandImage(record: ClevelandObject): SourceImage[] {
  const sourcePage = sourceUrl(record.url?.replace(/^http:/, "https:"), "www.clevelandart.org");
  const originalUrl = sourceUrl(record.images?.print?.url ?? record.images?.web?.url, "openaccess-cdn.clevelandart.org");
  if (!sourcePage || !originalUrl) return [];
  return [withRights({
    source: "cleveland", sourceKey: String(record.id), sourcePage, originalUrl,
    title: record.title, description: clean(record.description), keywords: record.technique ?? "",
  }, record.share_license_status === "CC0" ? cc0 : undefined, "The Cleveland Museum of Art",
  [record.image_credit, record.creditline].map(clean), "https://www.clevelandart.org/open-access")];
}

function scriptContents(element: ReturnType<typeof elements>[number]) {
  return element.childNodes.map((child) => "value" in child ? child.value : "").join("");
}

async function certinaLicense(fresh: boolean): Promise<ImageLicense | undefined> {
  const terms = clean(await cached<string>(certinaTerms, "html", fresh));
  if (!/permitted for editorial purposes only/i.test(terms)
      || !/such as the size/i.test(terms) || !/© Certina SA/i.test(terms)
      || !/close connection with Certina SA/i.test(terms)) return;
  return {
    name: "Certina Press Library editorial permission", version: null, url: certinaTerms,
    commercialUse: false, modificationPermission: "resize-only", attributionRequired: true, shareAlike: false,
  };
}

async function certinaOriginal(page: string, fresh = false): Promise<SourceImage[]> {
  const html = htmlDocument(await cached<string>(page, "html", fresh));
  const payloads = elements(html, (el) => el.tagName === "script" && attr(el, "type") === "application/ld+json");
  for (const script of payloads) {
    let article: { "@type": string; headline?: string; description?: string; image?: { url?: string } };
    try { article = JSON.parse(scriptContents(script)); } catch { continue; }
    const originalUrl = sourceUrl(article?.image?.url, "press.certina.com");
    if (article?.["@type"] !== "NewsArticle" || !originalUrl || !article.headline
        || !new URL(originalUrl).pathname.startsWith("/wp-content/uploads/")) continue;
    // Only the press article's explicitly associated lead image is considered.
    const title = clean(article.headline);
    const record = withRights({
      source: "certina", sourceKey: new URL(page).pathname, sourcePage: page, originalUrl, title,
      description: "", keywords: `Certina ${clean(article.description)}`,
    }, await certinaLicense(fresh), "Certina SA", ["© Certina SA"], certinaTerms);
    return [{ ...record, requiresManualFile: true,
      verificationNote: "Certina grants editorial use. Obtain written permission covering Watch Hub’s catalog before using this photo." }];
  }
  return [];
}

async function certinaSearch(watch: Watch, fresh: boolean): Promise<SourceImage[]> {
  if (watch.brandSlug !== "certina") return [];
  const articles = new Set<string>();
  for (const q of [watch.reference, watch.model]) {
    const feed = await cached<string>(endpoint(`${certinaOrigin}/`, { s: q, feed: "rss2", lang: "eng" }), "html", fresh);
    if (!/<rss\b/i.test(feed)) throw new ProviderError("Unexpected Certina press search feed");
    for (const item of feed.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
      const link = item[1].match(/<link>([^<]+)<\/link>/i)?.[1];
      const page = sourceUrl(clean(link), "press.certina.com");
      if (page) articles.add(endpoint(page, { lang: "eng" }));
    }
  }
  const results: SourceImage[] = [];
  for (const page of articles) results.push(...await certinaOriginal(page, fresh));
  return results;
}

interface OpenverseHit {
  title: string; foreign_landing_url: string; url: string; tags?: { name: string }[];
}

async function lookupOpenverse(hit: OpenverseHit, fresh: boolean): Promise<SourceImage[]> {
  const sourcePage = httpsUrl(hit.foreign_landing_url);
  const originalUrl = httpsUrl(hit.url);
  if (!sourcePage || !originalUrl) return [];
  const url = new URL(sourcePage);
  const keywords = hit.tags?.map((tag) => tag.name).filter(Boolean).join(" ") ?? "";
  if (url.hostname === "commons.wikimedia.org") {
    const lookup = commonsLookup(sourcePage);
    if (lookup) return commons(lookup, fresh);
  }
  if (url.hostname === "www.flickr.com" || url.hostname === "flickr.com") {
    const id = flickrPhotoId(sourcePage);
    if (!id) return [];
    if (flickrKey) {
      try { return await flickrOriginal(id, fresh); }
      catch (error) { if (!(error instanceof ProviderError) || error.status !== 404) throw error; }
    }
    return [{
      source: "flickr", sourceKey: id, sourcePage, originalUrl, title: hit.title ?? "Untitled photograph",
      description: "", keywords, requiresManualFile: true, metadataOrigin: "aggregator",
      verificationNote: "Verify the original Flickr upload and submit an independently sourced file with its reuse terms.",
    }];
  }
  if (url.hostname === "www.metmuseum.org") {
    const id = url.pathname.match(/^\/art\/collection\/search\/(\d+)\/?$/)?.[1];
    if (id) return metOriginal(id, fresh);
  }
  if (url.hostname === "www.clevelandart.org") {
    const accession = url.pathname.match(/^\/art\/(\d{4}\.\d+(?:\.\d+)?)\/?$/)?.[1];
    if (accession) {
      const { data } = await cached<{ data: ClevelandObject }>(`${clevelandApi}${accession}`, "json", fresh);
      return data ? clevelandImage(data) : [];
    }
  }
  return [{
    source: "manual", sourceKey: sourcePage, sourcePage, originalUrl, title: hit.title ?? "Untitled photograph",
    description: "", keywords, metadataOrigin: "aggregator", verificationNote: "No automated rights verifier for this original source. Supply independently verified evidence to use it.",
  }];
}

async function openverseSearch(query: string, fresh: boolean, source?: "flickr"): Promise<SourceImage[]> {
  const images: SourceImage[] = [];
  let pageCount = 1;
  for (let page = 1; page <= pageCount; page++) {
    const result = await cached<{ results: OpenverseHit[]; page_count?: number }>(endpoint("https://api.openverse.org/v1/images/", {
      q: query, page_size: 20, page, license: "cc0,pdm,by,by-sa,by-nc,by-nc-sa", mature: "false",
      ...(source ? { source } : {}),
    }), "json", fresh);
    pageCount = result.page_count ?? 1;
    for (const hit of field(result.results, "Openverse")) {
      try { images.push(...await lookupOpenverse(hit, fresh)); }
      catch (error) {
        if (!(error instanceof ProviderError) || error.status !== 404) throw error;
      }
    }
  }
  return images;
}

export async function searchCommonsContext(watch: Watch, fresh = false, images = new Map<string, SourceImage>()) {
  for (const query of alternateQueries(watch).slice(referenceForms(watch.reference).length)) {
    for (const image of await searchCommonsFiles([query], fresh, (text) => containsReference(text, watch.reference) || watchContext(text))) {
      images.set(image.sourceKey, image);
    }
  }
  return [...images.values()];
}

export async function searchProvider(provider: Provider, watch: Watch, fresh = false): Promise<SourceImage[]> {
  const [reference, brandReference] = searchQueries(watch);
  switch (provider) {
    case "commons-family": return searchCommonsFamily(watch.brand, watch.model, fresh);
    case "commons": {
      const exact = new Map<string, SourceImage>();
      for (const form of referenceForms(reference)) {
        const images = await searchCommonsFiles([watch.brand, form], fresh, (text) =>
          containsReference(text, reference) || watchContext(text));
        for (const image of images) exact.set(image.sourceKey, image);
      }
      const exactImages = [...exact.values()];
      if (exactImages.some((image) => image.rights && isPhotoLead(image, watch) && rankCandidate(image, watch, []).match === "exact-reference")) return exactImages;
      return searchCommonsContext(watch, fresh, exact);
    }
    case "openverse": return openverseSearch(/^\d{3,7}$/.test(reference) ? brandReference : reference, fresh);
    case "flickr": {
      if (!flickrKey) return openverseSearch(/^\d{3,7}$/.test(reference) ? brandReference : reference, fresh, "flickr");
      const licenses = await flickr<{ stat: string; licenses: { license: { id: number; url: string }[] } }>("licenses.getInfo", {}, fresh);
      const license = licenses.licenses.license.filter((item) => standardLicense(item.url)).map((item) => item.id).join(",");
      if (!license) throw new ProviderError("Flickr returned no supported licenses");
      const images: SourceImage[] = [];
      let pages = 1;
      for (let page = 1; page <= pages; page++) {
        const result = await flickr<{ stat: string; photos: { pages: number; photo: { id: string }[] } }>("search", {
          text: brandReference, license, media: "photos", safe_search: 1, content_types: 0, per_page: 25, page,
        }, fresh);
        pages = result.photos.pages;
        for (const hit of result.photos.photo) images.push(...await flickrOriginal(hit.id, fresh));
      }
      return images;
    }
    case "met": {
      const images: SourceImage[] = [];
      let total = 1;
      for (let offset = 0; offset < total;) {
        const result = await cached<{ total: number; objectIDs: number[] | null }>(endpoint(`${metApi}/v1.1/search`, {
          q: brandReference, hasImages: "true", limit: 25, offset,
        }), "json", fresh);
        const ids = field(result.objectIDs, "Met") ?? [];
        if (!ids.length) break;
        for (const id of ids) images.push(...await metOriginal(String(id), fresh));
        offset += ids.length;
        total = result.total;
      }
      return images;
    }
    case "cleveland": {
      const images: SourceImage[] = [];
      let total = 1;
      for (let skip = 0; skip < total;) {
        const result = await cached<{ info: { total: number }; data: ClevelandObject[] }>(endpoint(clevelandApi, {
          q: brandReference, cc0: 1, has_image: 1, limit: 25, skip,
        }), "json", fresh);
        const rows = field(result.data, "Cleveland Museum of Art");
        if (!rows.length) break;
        images.push(...rows.flatMap(clevelandImage));
        skip += rows.length;
        total = result.info.total;
      }
      return images;
    }
    case "certina": return certinaSearch(watch, fresh);
  }
}

export async function verifyOriginal(image: SourceImage): Promise<SourceImage | undefined> {
  const id = image.sourceKey;
  let images: SourceImage[] = [];
  switch (image.source) {
    case "commons": images = await commons({ pageids: id }, true); break;
    case "flickr": images = await flickrOriginal(id, true); break;
    case "met": images = await metOriginal(id, true); break;
    case "cleveland": {
      const { data } = await cached<{ data: ClevelandObject }>(`${clevelandApi}${id}`, "json", true);
      if (data) images = clevelandImage(data);
      break;
    }
    case "certina": images = await certinaOriginal(image.sourcePage, true); break;
    case "manual": return image.rights ? image : undefined;
  }
  return images.find((result) => result.sourceKey === id && result.rights);
}

export async function searchCommonsFamily(brand: string, model: string, fresh = false): Promise<SourceImage[]> {
  const brandModel = model.toLowerCase().startsWith(brand.toLowerCase()) ? model : `${brand} ${model}`;
  const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  return searchCommonsFiles([brandModel], fresh, (text) => watchContext(text) || compact(text).includes(compact(brandModel)));
}

const searchQuote = (value: string) => `"${value.replace(/["\\]/g, " ")}"`;

export function commonsReferenceBatchQuery(watches: Watch[]) {
  const forms = [...new Set(watches.flatMap((watch) => referenceForms(watch.reference)))];
  return `${forms.map((form) => `${searchQuote(watches[0].brand)} ${searchQuote(form)}`).join(" OR ")} filetype:bitmap`;
}

export async function searchCommonsReferences(watches: Watch[]) {
  return searchCommonsQuery(commonsReferenceBatchQuery(watches), (text) =>
    watches.some((watch) => containsReference(text, watch.reference)) || watchContext(text));
}

async function searchCommonsFiles(terms: string[], fresh: boolean, relevant: (text: string) => boolean): Promise<SourceImage[]> {
  return searchCommonsQuery([...terms.map(searchQuote), "filetype:bitmap"].join(" "), relevant, fresh);
}

async function searchCommonsQuery(query: string, relevant: (text: string) => boolean, fresh = false): Promise<SourceImage[]> {
  const pageIds = new Set<number>();
  let continuation: Record<string, string | number> = {};
  do {
    const result = await cached<{
      continue?: Record<string, string | number>;
      query?: { search: { pageid: number; title: string; snippet: string }[] };
      error?: { code: string };
    }>(endpoint(commonsApi, {
      action: "query", format: "json", formatversion: 2, maxlag: 5, list: "search", srnamespace: 6,
      srlimit: 50, srsearch: query, ...continuation,
    }), "json", fresh);
    if (result.error) throw new ProviderError(`Commons API error: ${result.error.code}`);
    for (const hit of field(result.query?.search, "Commons search")) {
      if (/\.(?:jpe?g|png|webp)$/i.test(hit.title) && relevant(`${hit.title} ${clean(hit.snippet)}`)) pageIds.add(hit.pageid);
    }
    continuation = result.continue ?? {};
  } while (Object.keys(continuation).length > 0);
  const ids = [...pageIds];
  const images: SourceImage[] = [];
  for (let index = 0; index < ids.length; index += 5) {
    images.push(...await commons({ pageids: ids.slice(index, index + 5).join("|") }, fresh));
  }
  return images;
}
