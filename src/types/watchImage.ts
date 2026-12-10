export type ImageSource = "commons" | "flickr" | "met" | "cleveland" | "certina" | "manual";
export type ReferenceMatch = "exact-reference" | "model-family" | "unverified";
export type ImageApproval = "pending" | "approved" | "rejected" | "incorrect";

export interface ImageLicense {
  name: string;
  version: string | null;
  url: string;
  commercialUse: boolean;
  modificationPermission: "allowed" | "resize-only" | "none";
  attributionRequired: boolean;
  shareAlike: boolean;
}

export interface ImageRights {
  originalUrl: string;
  sourcePage: string;
  creator: string;
  creatorUrl?: string;
  originalSourcePage?: string;
  title: string;
  license: ImageLicense;
  notices: string[];
  licenseEvidenceUrl: string;
  licenseCheckedAt: string;
  representativeUse?: boolean;
  expiresOn?: string;
}

export interface ImageFiles {
  path: string;
  thumbnailPath: string;
  width: number;
  height: number;
  thumbnailWidth: number;
}

export interface PicturedWatch {
  reference?: string;
  watchId?: string;
}

export interface CatalogPhoto extends ImageFiles {
  match: "exact-reference" | "model-family";
  pictured?: PicturedWatch;
  picturedPath?: string;
}

export interface PublishedWatchImage extends ImageRights, CatalogPhoto {
  id: string;
  approval: "approved";
  modifications: string[];
  primary: boolean;
  verification: { source: ImageSource; key: string; sourceHash?: string };
}

export type WatchImageManifest = Record<string, PublishedWatchImage[]>;
