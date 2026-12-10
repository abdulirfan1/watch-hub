import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { candidateRightsReady, suggestedPictured } from "./assignments";
import { buildCuration, photoKey } from "./curation";
import { curationPreviewPath, observationsPath, readObservations } from "./curation-run";
import { collectCoverage, duplicateKey } from "./coverage";
import { readManifest } from "./publish";
import { byId, families, familyKey } from "./discovery";
import { preview } from "./files";
import { getCandidate, reviewCandidate, submitManual } from "./review-actions";
import { httpsUrl, validPublishScope } from "./rights";
import { manifestPath, queuePath, readQueue, updateQueue } from "./storage";
import { flickrKey } from "./sources";

const address = "127.0.0.1";
const files: Record<string, [string, string]> = {
  "/": ["index.html", "text/html"],
  "/review.css": ["review.css", "text/css"],
  "/review.js": ["review.js", "text/javascript"],
};
const responseHeaders = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};

function reply(res: ServerResponse, status: number, data: string | Buffer, type = "application/json; charset=utf-8") {
  res.writeHead(status, { ...responseHeaders, "Content-Type": type });
  res.end(data);
}

const json = (res: ServerResponse, value: unknown, status = 200) => reply(res, status, JSON.stringify(value));

async function payload(req: IncomingMessage, maxBytes: number): Promise<Record<string, unknown>> {
  if (Number(req.headers["content-length"]) > maxBytes) throw new Error("Request exceeds the upload limit");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("Request exceeds the upload limit");
    chunks.push(chunk);
  }
  const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Expected a JSON object");
  return data as Record<string, unknown>;
}

const matches = { "exact-reference": 2, "model-family": 1, unverified: 0 };

function dashboardData() {
  const queue = readQueue();
  const manifest = readManifest();
  const coverage = collectCoverage(queue, manifest);
  const curation = buildCuration(queue, readObservations(), manifest);
  const duplicates = new Map<string, Set<string>>();
  for (const row of Object.values(queue.candidates)) {
    const key = duplicateKey(row);
    const refs = duplicates.get(key) ?? new Set();
    refs.add(row.watchId);
    duplicates.set(key, refs);
  }
  return { queue, coverage, duplicates, curation };
}

let snapshot: { key: string; data: ReturnType<typeof dashboardData> } | undefined;
function dashboard() {
  const key = [queuePath, manifestPath, observationsPath].map((path) => {
    const stat = statSync(path, { throwIfNoEntry: false });
    return stat ? `${stat.ino}:${stat.mtimeMs}:${stat.size}` : "";
  }).join("/");
  if (snapshot?.key !== key) snapshot = { key, data: dashboardData() };
  return snapshot.data;
}

export async function startReview(port: number) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("--port must be between 1024 and 65535");
  const host = `${address}:${port}`;
  const origin = `http://${host}`;
  const server = createServer(async (req, res) => {
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)
        || (req.url?.startsWith("/api/") && req.headers["sec-fetch-site"] === "cross-site")) {
      return json(res, { error: "Open the review interface from its loopback URL" }, 403);
    }
    try {
      const url = new URL(req.url ?? "/", origin);
      const path = url.pathname;
      const candidateId = path.match(/^\/api\/candidates\/([a-f0-9]{24})(?:\/preview)?$/)?.[1];
      const photoId = path.match(/^\/api\/photos\/([a-f0-9]{24})(?:\/thumbnail)?$/)?.[1];
      if (req.method === "GET") {
        if (Object.hasOwn(files, path)) {
          const [file, type] = files[path];
          const content = readFileSync(new URL(`review/${file}`, import.meta.url), "utf8");
          const page = path === "/" && flickrKey ? content.replace("<!-- Flickr API notice -->",
            '<p class="api-notice">This product uses the Flickr API but is not endorsed or certified by SmugMug, Inc.</p>') : content;
          return reply(res, 200, page, `${type}; charset=utf-8`);
        }
        if (path === "/api/watches") {
          const { coverage } = dashboard();
          return json(res, [...coverage.entries.values()].map(({ watch, ...stats }) => {
            const { id, brand, brandSlug, model, modelSlug, reference, variant } = watch;
            return { id, brand, brandSlug, model, modelSlug, reference, variant, ...stats };
          }));
        }
        if (path === "/api/photos") {
          const { curation } = dashboard();
          const picks = new Map(curation.recommended.map(({ photo, ...targets }) => [photo.key, targets]));
          return json(res, curation.groups.map((group) => ({ ...group, recommended: picks.get(group.key),
            followup: curation.followup.has(group.key), gallery: curation.gallery.find((item) => item.key === group.key)?.gallery,
            hasThumbnail: statSync(curationPreviewPath(group.key), { throwIfNoEntry: false })?.isFile() ?? false })));
        }
        if (photoId && path.endsWith("/thumbnail")) {
          const file = curationPreviewPath(photoId);
          if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return json(res, { error: "Private preview unavailable" }, 404);
          return reply(res, 200, readFileSync(file), "image/webp");
        }
        if (path === "/api/coverage") return json(res, [...dashboard().coverage.brands.values()]);
        if (path === "/api/watch") {
          const watch = byId.get(url.searchParams.get("id") ?? "");
          if (!watch) return json(res, { error: "Reference not found" }, 404);
          const { queue, duplicates } = dashboard();
          const candidates = Object.values(queue.candidates).filter((row) => row.watchId === watch.id
              || row.approval === "approved" && row.representativeFor?.includes(watch.id))
            .map((row) => ({
              ...row, representativeAllowed: Boolean(row.rights && validPublishScope(row.rights, true)), curationKey: photoKey(row), rightsReady: candidateRightsReady(row), duplicateCount: (duplicates.get(duplicateKey(row))?.size ?? 1) - 1,
              suggestedPictured: row.match === "model-family" ? suggestedPictured(row, byId.get(row.watchId)!) : undefined,
              assignmentOnly: row.watchId !== watch.id,
              verificationNote: row.source === "certina" ? "Written permission must cover Watch Hub’s catalog." : row.verificationNote,
            }))
            .sort((a, b) => Number(b.rightsReady) - Number(a.rightsReady) || matches[b.match] - matches[a.match] || b.score - a.score);
          const { _meta, externalSearch, ...catalogFields } = watch;
          const family = (families.get(familyKey(watch)) ?? []).map(({ id, reference, variant }) => ({ id, reference, variant }));
          return json(res, { watch: catalogFields, candidates, family });
        }
        if (candidateId && path.endsWith("/preview")) {
          const row = getCandidate(candidateId);
          if ((!candidateRightsReady(row) && row.approval !== "approved") || !httpsUrl(row.originalUrl)) return json(res, { error: "Open the original source to verify its terms" }, 422);
          const file = await preview(row);
          return reply(res, 200, file.bytes, `image/${file.format}`);
        }
      }
      if (req.method === "POST") {
        if (req.headers["x-watch-hub-review"] !== "local" || !req.headers["content-type"]?.startsWith("application/json")) {
          return json(res, { error: "Expected a local review request" }, 403);
        }
        if (photoId && !path.endsWith("/thumbnail")) {
          const { disposition } = await payload(req, 1000);
          if (disposition !== "deprioritized" && disposition !== "restore") throw new Error("Unknown photograph disposition");
          return json(res, await updateQueue((queue) => {
            if (!Object.values(queue.candidates).some((row) => photoKey(row) === photoId)) throw new Error("Photograph not found");
            const history = (queue.photoTriage ??= {})[photoId] ??= [];
            history.push({ disposition, at: new Date().toISOString() });
            return history.at(-1);
          }));
        }
        if (path === "/api/manual") return json(res, await submitManual(await payload(req, 34_100_000)), 201);
        if (candidateId && !path.endsWith("/preview")) return json(res, await reviewCandidate(candidateId, await payload(req, 16_000)));
      }
      return json(res, { error: "Not found" }, 404);
    } catch (error) {
      return json(res, { error: error instanceof Error ? error.message : "Review request failed" }, 422);
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, address, resolve);
  });
  console.log(`Review at ${origin}/`);
}
