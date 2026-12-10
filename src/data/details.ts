import loaders from "virtual:watch-brands";
import type { Watch } from "../types";

const pending = new Map<string, Promise<Watch[]>>();
const empty = Promise.resolve<Watch[]>([]);

export function loadBrandWatches(slug: string): Promise<Watch[]> {
  const cached = pending.get(slug);
  if (cached) return cached;
  if (!Object.prototype.hasOwnProperty.call(loaders, slug)) return empty;
  const loading = loaders[slug]().then(({ default: watches }) => watches);
  pending.set(slug, loading);
  return loading;
}
