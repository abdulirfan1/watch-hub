import type { ExternalSearchLinks } from "../types";
import { ArrowUpRight } from "lucide-react";

const platforms: { key: keyof ExternalSearchLinks; label: string }[] = [
  { key: "chrono24", label: "Chrono24" },
  { key: "ebay", label: "eBay" },
  { key: "bezel", label: "Bezel" },
  { key: "watchrecon", label: "WatchRecon" },
  { key: "google", label: "Google Shopping" },
];

export function OutboundLinks({ links }: { links: ExternalSearchLinks }) {
  return (
    <ul className="outbound-links">
      {platforms.map(({ key, label }) => (
        <li key={key}>
          <a href={links[key]} target="_blank" rel="noopener noreferrer">
            <span>{label}<span className="sr-only"> (opens in a new tab)</span></span>
            <ArrowUpRight size={17} aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}
