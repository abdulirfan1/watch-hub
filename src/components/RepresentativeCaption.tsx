import { Link } from "react-router-dom";
import type { CatalogPhoto } from "../types";

export function RepresentativeCaption({ photo }: { photo?: CatalogPhoto }) {
  if (photo?.match !== "model-family") return null;
  const label = photo.pictured?.reference ?? "Reference unidentified";
  return (
    <p className="representative-caption">
      <span>{photo.picturedPath ? <Link to={photo.picturedPath}>Pictured ref. {label}</Link>
        : photo.pictured?.reference ? `Pictured ref. ${label}` : "Pictured reference unidentified"}</span>
    </p>
  );
}

export function photoAlt(photo: CatalogPhoto | undefined, watchLabel: string) {
  if (photo?.match !== "model-family") return watchLabel;
  return photo.pictured?.reference
    ? `Representative image of reference ${photo.pictured.reference}`
    : "Representative image from the same model family";
}
