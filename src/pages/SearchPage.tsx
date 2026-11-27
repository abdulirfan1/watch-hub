import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { SearchField } from "../components/SearchBar";
import { PageHeader } from "../components/PageHeader";
import { WatchCard } from "../components/WatchCard";
import { useSearch } from "../hooks/useSearch";

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const tag = params.get("tag")?.trim();
  const hasSearch = Boolean(query.trim() || tag);
  const { results, isPending } = useSearch(query, tag);
  const count = `${results.length.toLocaleString()} ${results.length === 1 ? "result" : "results"}`;

  function updateQuery(value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set("q", value);
    else next.delete("q");
    setParams(next, { replace: true });
  }

  return (
    <div className="shell interior search-page">
      <PageHeader title={tag ? (tag === "gmt" ? "GMT watches" : `${tag[0].toUpperCase()}${tag.slice(1)} watches`) : "Search references"} />
      <div className="catalog-search">
        <SearchField query={query} onQueryChange={updateQuery}
          onSubmit={(event) => {
            event.preventDefault();
            if (query !== query.trim()) updateQuery(query.trim());
          }} />
      </div>
      <div className="result-summary">
        <p role="status" aria-atomic="true">{hasSearch && !isPending ? count : ""}</p>
        {tag && <Link className="text-link" to={query ? `/search?${new URLSearchParams({ q: query })}` : "/search"}>Clear category</Link>}
      </div>
      <div aria-busy={isPending}>
        {hasSearch && (results.length > 0 || isPending) ? (
          <div className="watch-grid">
            {results.map((watch) => <WatchCard key={watch.id} watch={watch} />)}
          </div>
        ) : (
          <div className="empty-state">
            <Search size={26} strokeWidth={1.5} aria-hidden />
            <h2>{hasSearch ? "No matching watches" : "Find a watch by reference"}</h2>
            <p>{hasSearch && query.trim()
              ? `No results for “${query.trim()}”. Try a brand, model, or a different reference number.`
              : "Search by brand, model, nickname, or reference number."}</p>
            <Link to="/brands" className="text-link">Browse brands</Link>
          </div>
        )}
      </div>
    </div>
  );
}
