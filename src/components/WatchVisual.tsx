import { useState } from "react";
import dial from "../assets/reference-dial.svg";
import type { ImageFiles } from "../types";

interface WatchVisualProps {
  label: string;
  photo?: ImageFiles;
  detail?: boolean;
  representative?: boolean;
}

export const watchImageUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;

function ReferencePhoto({ photo, label, detail, onUnavailable }: {
  photo: ImageFiles; label: string; detail: boolean; onUnavailable: () => void;
}) {
  const [retry, setRetry] = useState<string>();
  const full = watchImageUrl(photo.path);
  const small = watchImageUrl(photo.thumbnailPath);
  const alternate = full !== small;
  const src = retry ?? (detail ? full : small);
  return (
    <img
      src={src}
      srcSet={detail && !retry && alternate && photo.thumbnailWidth < photo.width
        ? `${small} ${photo.thumbnailWidth}w, ${full} ${photo.width}w` : undefined}
      sizes={detail ? "(max-width: 760px) calc(100vw - 2rem), (max-width: 1170px) 48vw, 560px" : undefined}
      width={photo.width}
      height={photo.height}
      alt={label}
      loading="lazy"
      decoding="async"
      onError={(event) => {
        if (detail && !retry && alternate) {
          const failedUrl = event.currentTarget.currentSrc;
          const fullFailed = failedUrl === new URL(full, window.location.href).href || (!failedUrl && detail);
          setRetry(fullFailed ? small : full);
        } else onUnavailable();
      }}
    />
  );
}

export function WatchVisual({ photo, label, detail = false, representative = false }: WatchVisualProps) {
  const [failed, setFailed] = useState<string>();
  const visible = photo && photo.path !== failed ? photo : undefined;
  return (
    <div className={`watch-visual${visible ? " has-photo" : ""}`}>
      {visible ? (
        <>
          <ReferencePhoto key={visible.path} photo={visible} label={label} detail={detail} onUnavailable={() => setFailed(visible.path)} />
          {representative && <span className="visual-representative">Representative image</span>}
        </>
      ) : (
        <>
          <img src={dial} alt="" width={320} height={204} loading="lazy" />
          <span className="visual-caption">No photo available</span>
        </>
      )}
    </div>
  );
}
