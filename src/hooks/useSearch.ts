import { useDeferredValue, useMemo } from "react";
import { getByTag, searchWatches } from "../data";

export function useSearch(query: string, tag?: string) {
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => {
    if (!deferredQuery.trim()) return tag ? getByTag(tag) : [];
    const matches = searchWatches(deferredQuery);
    return tag ? matches.filter((watch) => watch.tags.includes(tag)) : matches;
  }, [deferredQuery, tag]);

  return { results, isPending: deferredQuery !== query };
}
