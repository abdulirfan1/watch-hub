import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Search, X } from "lucide-react";
import type { WatchSummary } from "../types";
import { getWatchPath } from "../utils/watchUtils";

interface SearchFieldProps {
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  suggestions?: WatchSummary[];
}

export function SearchField({
  query, onQueryChange, onSubmit, suggestions,
}: SearchFieldProps) {
  const inputId = useId();
  const listId = `${inputId}-matches`;
  const inputLabel = "Search by brand, model, or reference number";
  const [expanded, setExpanded] = useState(false);
  const [activeId, setActiveId] = useState<string>();
  const listRef = useRef<HTMLUListElement>(null);
  const navigate = useNavigate();
  const open = expanded && Boolean(suggestions?.length);
  const activeIndex = suggestions?.findIndex((watch) => watch.id === activeId) ?? -1;

  useEffect(() => {
    const list = listRef.current;
    const option = list?.children.item(activeIndex);
    if (!list || !option) return;
    const bounds = list.getBoundingClientRect();
    const row = option.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top;
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
  }, [activeIndex, open]);

  function choose(watch: WatchSummary) {
    setExpanded(false);
    setActiveId(undefined);
    navigate(getWatchPath(watch));
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      setExpanded(false);
      setActiveId(undefined);
    }
    if (!suggestions?.length || !["ArrowDown", "ArrowUp"].includes(event.key)) return;

    event.preventDefault();
    setExpanded(true);
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = !open || activeIndex < 0
      ? (direction === 1 ? 0 : suggestions.length - 1)
      : (activeIndex + direction + suggestions.length) % suggestions.length;

    setActiveId(suggestions[nextIndex].id);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    if (open && suggestions && activeIndex >= 0) {
      event.preventDefault();
      choose(suggestions[activeIndex]);
      return;
    }
    setExpanded(false);
    setActiveId(undefined);
    onSubmit(event);
  }

  return (
    <form className="search-form" role="search" onSubmit={submit}>
      <div className="search-field">
        <Search size={20} className="search-icon" aria-hidden />
        <label className="sr-only" htmlFor={inputId}>{inputLabel}</label>
        <input
          id={inputId}
          type={suggestions ? "text" : "search"}
          role={suggestions ? "combobox" : undefined}
          aria-autocomplete={suggestions ? "list" : undefined}
          aria-expanded={suggestions ? open : undefined}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          value={query}
          placeholder="Brand, model, or ref."
          autoComplete="off"
          enterKeyHint="search"
          onKeyDown={handleKeys}
          onFocus={() => setExpanded(true)}
          onClick={() => setExpanded(true)}
          onBlur={() => {
            setExpanded(false);
            setActiveId(undefined);
          }}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setExpanded(true);
            setActiveId(undefined);
          }}
        />
        {query && (
          <button type="button" className="search-clear" aria-label="Clear search"
            onClick={() => {
              onQueryChange("");
              document.getElementById(inputId)?.focus();
            }}>
            <X size={17} aria-hidden />
          </button>
        )}
        <button className="search-submit" type="submit">Search</button>
      </div>
      {open && suggestions && (
        <ul ref={listRef} className="search-suggestions" id={listId} role="listbox" aria-label="Matching references">
          {suggestions.map((watch, index) => (
            <li
              key={watch.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(watch)}
            >
              <span className="suggestion-name">
                {watch.brand} {watch.model}
                {(watch.variant ?? watch.nickname) && <small>{watch.variant ?? watch.nickname}</small>}
              </span>
              <span className="suggestion-ref">{watch.reference}</span>
              <ArrowUpRight size={15} aria-hidden />
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function SearchBar({ findSuggestions }: {
  findSuggestions?: (query: string) => WatchSummary[];
}) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const suggestions = findSuggestions?.(query);

  return (
    <SearchField query={query} onQueryChange={setQuery} suggestions={suggestions} onSubmit={(event) => {
      event.preventDefault();
      if (query.trim()) navigate(`/search?${new URLSearchParams({ q: query.trim() })}`);
    }} />
  );
}
