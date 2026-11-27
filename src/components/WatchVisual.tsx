import { useState } from "react";
import dial from "../assets/reference-dial.svg";
import type { WatchSummary } from "../types";

interface WatchVisualProps {
  watch: Pick<WatchSummary, "brand" | "model" | "reference" | "imageUrl">;
  detail?: boolean;
}

export function WatchVisual({ watch, detail = false }: WatchVisualProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const { imageUrl, brand, model, reference } = watch;
  const hasPhoto = Boolean(imageUrl && imageUrl !== failedUrl);

  return (
    <div className={`watch-visual${hasPhoto ? " has-photo" : ""}`}>
      {hasPhoto && imageUrl ? (
        <img src={imageUrl} alt={`${brand} ${model} ${reference}`} loading={detail ? "eager" : "lazy"}
          onError={() => setFailedUrl(imageUrl)} />
      ) : (
        <>
          <img src={dial} alt="" loading={detail ? "eager" : "lazy"} />
          <span className="visual-caption">No photo available</span>
        </>
      )}
    </div>
  );
}
