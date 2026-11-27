import { Link } from "react-router-dom";

export function TagList({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;

  return (
    <ul className="tag-list" aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag}><Link to={`/search?${new URLSearchParams({ tag })}`}>{tag}</Link></li>
      ))}
    </ul>
  );
}
