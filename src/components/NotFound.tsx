import { Link } from "react-router-dom";
import { SearchBar } from "./SearchBar";

export function NotFound() {
  return (
    <div className="shell interior not-found">
      <p className="eyebrow">Error 404</p>
      <h1>Page not found</h1>
      <p>Search the catalog to find the watch reference you’re looking for.</p>
      <SearchBar />
      <Link to="/brands" className="text-link">Browse brands</Link>
    </div>
  );
}
