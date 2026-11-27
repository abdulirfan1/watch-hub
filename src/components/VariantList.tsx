import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { WatchSummary } from "../types";
import { getWatchPath } from "../utils/watchUtils";

export function VariantList({ variants, activeId }: {
  variants: WatchSummary[];
  activeId: string;
}) {
  if (variants.length < 2) return null;

  return (
    <section className="detail-section">
      <h2>Reference variants</h2>
      <ul className="variant-list">
        {variants.map((watch) => (
          <li key={watch.id}>
            <Link to={getWatchPath(watch)} aria-current={watch.id === activeId ? "page" : undefined}>
              <span>
                <strong>{watch.variant ?? "Base reference"}</strong>
                {watch.dialColor && !watch.variant && <span className="muted">{watch.dialColor}</span>}
              </span>
              {watch.id === activeId ? <span className="variant-current">Viewing</span> : <ArrowRight size={17} aria-hidden />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
