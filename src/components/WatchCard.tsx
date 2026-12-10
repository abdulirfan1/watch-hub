import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import type { WatchSummary } from "../types";
import { getWatchPath } from "../utils/watchUtils";
import { WatchVisual } from "./WatchVisual";
import { RepresentativeCaption, photoAlt } from "./RepresentativeCaption";
import { ProductionStatus } from "./ProductionStatus";

interface WatchCardProps {
  watch: WatchSummary;
  heading?: "h2" | "h3";
}

export function WatchCard({ watch, heading: Heading = "h2" }: WatchCardProps) {
  return (
    <article className="watch-card">
      <Link to={getWatchPath(watch)} className="watch-card-link">
        <WatchVisual photo={watch.photo} label={photoAlt(watch.photo, `${watch.brand} ${watch.model} ${watch.reference}`)}
          representative={watch.photo?.match === "model-family"} />
        <div className="watch-card-body">
          <div className="watch-card-top">
            <p className="eyebrow">{watch.brand}</p>
            <ArrowUpRight size={17} aria-hidden />
          </div>
          <Heading>{watch.model}</Heading>
          <p className="watch-card-ref">{watch.reference}</p>
          {(watch.nickname || watch.variant) && (
            <p className="watch-card-name">
              {[watch.nickname ? `“${watch.nickname}”` : null, watch.variant].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="watch-card-bottom">
            {(watch.caseSize || watch.dialColor) && (
              <p className="watch-card-specs">
                {watch.caseSize && <span className="technical">{watch.caseSize}</span>}
                {watch.caseSize && watch.dialColor && <span aria-hidden="true"> · </span>}
                {watch.dialColor && <span>{watch.dialColor}</span>}
              </p>
            )}
            <div className="watch-card-production">
              <ProductionStatus discontinued={watch.discontinued} />
              <span className="technical">{watch.productionYears}</span>
            </div>
          </div>
        </div>
      </Link>
      <RepresentativeCaption photo={watch.photo} />
    </article>
  );
}
