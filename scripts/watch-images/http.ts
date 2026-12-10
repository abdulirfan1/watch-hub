import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { locked, readJson, workspace, writeJson } from "./storage";

const userAgent = "WatchHub/1.0 (https://github.com/abdulirfan1/watch-hub)";
const intervals: Record<string, number> = {
  "api.openverse.org": 12_500,
  "commons.wikimedia.org": 1100,
  "www.flickr.com": 1100,
  "press.certina.com": 1600,
  "collectionapi.metmuseum.org": 1100,
  "openaccess-api.clevelandart.org": 1100,
};
const limit = Number(process.env.WATCH_IMAGE_REQUEST_BUDGET ?? 220);
let requests = 0;

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

export function endpoint(base: string, params: Record<string, string | number>) {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  return url.href;
}

function retryAfter(header: string | null): number | undefined {
  if (!header) return;
  const value = Number(header);
  if (Number.isFinite(value)) return Math.max(value * 1000, 0);
  const until = Date.parse(header);
  return Number.isFinite(until) ? Math.max(until - Date.now(), 0) : undefined;
}

async function updateRate<T>(host: string, change: (state: { last: number; suspendedUntil: number }) => T): Promise<T> {
  const path = resolve(workspace, "rate", `${host}.json`);
  for (;;) {
    try {
      return await locked(`rate-${host}`, () => {
        const state = readJson(path, { last: 0, suspendedUntil: 0 });
        const result = change(state);
        writeJson(path, state);
        return result;
      });
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith("Another image operation")) throw error;
      await delay(60);
    }
  }
}

async function reserve(host: string) {
  for (;;) {
    const wait = await updateRate(host, (state) => {
      const now = Date.now();
      if (state.suspendedUntil > now) throw new ProviderError(`${host} is cooling down`, 429);
      const remaining = state.last + (intervals[host] ?? 1000) - now;
      if (remaining <= 0) state.last = now;
      return remaining;
    });
    if (wait <= 0) return;
    await delay(wait);
  }
}

export async function request(
  input: string, { accept = "application/json", maxBytes = 4_000_000, allowedHosts }: {
    accept?: string; maxBytes?: number; allowedHosts?: string[];
  } = {},
): Promise<Buffer> {
  const initialHost = new URL(input).hostname;
  const hosts = allowedHosts ?? [initialHost];
  let url = new URL(input);
  let redirects = 0;
  for (let retry = 0; ;) {
    const host = url.hostname;
    const origin = url.origin;
    if (url.protocol !== "https:" || url.port || url.username || url.password || !hosts.includes(host)) {
      throw new ProviderError("Unexpected provider or redirect destination");
    }
    if (!Number.isSafeInteger(limit) || limit <= 0 || requests >= limit) throw new ProviderError("Request budget exhausted");
    await reserve(host);
    requests++;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { "user-agent": userAgent, accept },
        redirect: "manual", signal: AbortSignal.timeout(15_000),
      });
    } catch {
      if (retry++ >= 2) throw new ProviderError(`Network error from ${origin}`);
      await delay(1000 * 2 ** retry);
      continue;
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location || redirects++ >= 4) throw new ProviderError(`Unexpected redirect from ${origin}`);
      url = new URL(location, url);
      continue;
    }
    const status = response.status;
    if (!response.ok) {
      await response.body?.cancel();
      const retryIn = retryAfter(response.headers.get("retry-after"));
      if (status === 429 || status === 503 && retryIn !== undefined) {
        await updateRate(host, (state) => { state.suspendedUntil = Date.now() + Math.max(retryIn ?? 60_000, 1000); });
        throw new ProviderError(`HTTP ${status} from ${origin}; retry after ${Math.ceil((retryIn ?? 60_000) / 1000)}s`, status);
      }
      if ([408, 500, 502, 503, 504].includes(status) && retry++ < 2) {
        await delay(1000 * 2 ** retry);
        continue;
      }
      throw new ProviderError(`HTTP ${status} from ${origin}`, status);
    }
    if (Number(response.headers.get("content-length")) > maxBytes) {
      await response.body?.cancel();
      throw new ProviderError(`Response from ${origin} exceeds ${maxBytes} bytes`);
    }
    const reader = response.body?.getReader();
    if (!reader) throw new ProviderError(`Empty response from ${origin}`);
    const chunks: Buffer[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > maxBytes) throw new ProviderError(`Response from ${origin} exceeds ${maxBytes} bytes`);
        chunks.push(Buffer.from(value));
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    return Buffer.concat(chunks);
  }
}

export async function cached<T>(url: string, kind: "json" | "html", fresh = false): Promise<T> {
  const urlKey = createHash("sha256").update(`${kind}:${url}`).digest("hex");
  const path = resolve(workspace, "cache", `${urlKey}.json`);
  const previous = readJson<{ at: number; data: T } | null>(path, null);
  if (previous && !fresh && cacheable(previous.data) && Date.now() - previous.at < 7 * 86_400_000) return previous.data;
  const response = await request(url, { accept: kind === "json" ? "application/json" : "text/html,application/rss+xml,application/xml" });
  let data: T;
  try {
    const raw = response.toString("utf8");
    data = kind === "json" ? JSON.parse(raw) : raw;
  } catch {
    throw new ProviderError(`Invalid ${kind} from ${new URL(url).origin}`);
  }
  if (cacheable(data)) writeJson(path, { at: Date.now(), data });
  return data;
}

function cacheable(data: unknown) {
  return !(data && typeof data === "object" && ("error" in data || ("stat" in data && data.stat === "fail")));
}
