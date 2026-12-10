import type { Plugin } from "vite";
import type { CatalogPhoto, Watch, WatchImageManifest } from "../src/types";
import { watches } from "../src/data/watches";
import { summaryFields } from "../src/data/catalog-index";
import manifest from "../src/data/watch-images.json";
import { getWatchPath, toWatchSummary } from "../src/utils/watchUtils";

const indexId = "virtual:watch-index";
const brandLinksId = "virtual:watch-brands";
const detailPrefix = "virtual:watch-details/";

export function watchCatalog(): Plugin {
  const photos = manifest as WatchImageManifest;
  const watchesById = new Map(watches.map((watch) => [watch.id, watch]));
  const byBrand = new Map<string, Watch[]>();
  const summaries = watches.map((watch) => {
    const images = (photos[watch.id] ?? [])
      .filter((image) => image.approval === "approved" && (image.match === "exact-reference" || image.match === "model-family"))
      .map((image) => {
        const pictured = image.pictured?.watchId && watchesById.get(image.pictured.watchId);
        return { ...image, picturedPath: pictured ? getWatchPath(pictured) : undefined };
      })
      .sort((a, b) => Number(b.match === "exact-reference") - Number(a.match === "exact-reference")
        || Number(b.primary) - Number(a.primary));
    const detail = { ...watch, images };
    const entries = byBrand.get(watch.brandSlug) ?? [];
    entries.push(detail);
    byBrand.set(watch.brandSlug, entries);
    const [first] = images;
    const photo: CatalogPhoto | undefined = first && {
      path: first.path, thumbnailPath: first.thumbnailPath, width: first.width, height: first.height,
      thumbnailWidth: first.thumbnailWidth, match: first.match, pictured: first.pictured, picturedPath: first.picturedPath,
    };
    return { ...toWatchSummary(watch), photo, releaseYear: Number(watch.releaseMSRP?.match(/\b\d{4}\b/)?.[0]) || null };
  });
  return {
    name: "watch-catalog",
    resolveId(id) {
      if (id === indexId || id === brandLinksId || id.startsWith(detailPrefix)) return "\0" + id;
    },
    load(id) {
      if (id === "\0" + indexId) return `export default ${JSON.stringify(summaries.map((row) => summaryFields.map((field) => row[field])))};`;
      if (id === "\0" + brandLinksId) {
        const loaders = [...byBrand.keys()].map((slug) => `${JSON.stringify(slug)}: () => import(${JSON.stringify(detailPrefix + slug)})`);
        return `export default {${loaders.join(",")}};`;
      }
      if (id.startsWith("\0" + detailPrefix)) {
        const slug = id.slice(detailPrefix.length + 1);
        return `export default ${JSON.stringify(byBrand.get(slug) ?? [])};`;
      }
    },
  };
}
