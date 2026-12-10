import { useState } from "react";
import type { PublishedWatchImage } from "../types";
import { RepresentativeCaption, photoAlt } from "./RepresentativeCaption";
import { WatchVisual, watchImageUrl } from "./WatchVisual";

function PhotoCredit({ photo }: { photo: PublishedWatchImage }) {
  const license = [photo.license.name, photo.license.version].filter(Boolean).join(" ");
  return (
    <figcaption className="watch-photo-credit">
      <a href={photo.sourcePage}>{photo.title}</a>
      {photo.creator && <> by {photo.creatorUrl ? <a href={photo.creatorUrl}>{photo.creator}</a> : photo.creator}</>}
      {" · "}<a href={photo.license.url}>{license}</a>
      {photo.originalSourcePage && <> · <a href={photo.originalSourcePage}>Original upload</a></>}
      {photo.notices.map((notice) => <span key={notice}>{notice}</span>)}
      {photo.modifications.length > 0 && <span>{photo.modifications.join(" · ")}</span>}
      {!photo.license.commercialUse && <span>Noncommercial use only</span>}
      {photo.license.shareAlike && <span>Adaptations are subject to the linked ShareAlike license.</span>}
    </figcaption>
  );
}

export function WatchPhotoGallery({ photos, label }: { photos: PublishedWatchImage[]; label: string }) {
  const [selected, setSelected] = useState<string>();
  const photo = photos.find((image) => image.id === selected) ?? photos[0];
  return (
    <div className="detail-visual">
      <figure className="watch-photo-figure">
        <WatchVisual key={photo?.id ?? "placeholder"} photo={photo} label={photoAlt(photo, label)}
          representative={photo?.match === "model-family"} detail />
        <RepresentativeCaption photo={photo} />
        {photo && <PhotoCredit photo={photo} />}
      </figure>
      {photos.length > 1 && (
        <ul className="watch-photo-options" aria-label="Reference photographs">
          {photos.map((image, index) => (
            <li key={image.id}>
              <button type="button" aria-label={`Photo ${index + 1} of ${photos.length}, ${image.title}`}
                aria-pressed={photo?.id === image.id} onClick={() => setSelected(image.id)}>
                <img src={watchImageUrl(image.thumbnailPath)} alt="" loading="lazy" decoding="async"
                  onError={(event) => { event.currentTarget.hidden = true; }} />
                <span aria-hidden="true">{index + 1}</span>
                {image.match === "model-family" && <small className="gallery-representative">Representative image</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
