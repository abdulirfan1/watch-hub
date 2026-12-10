import type { ImageApproval, ImageRights, ImageSource, PicturedWatch, ReferenceMatch } from "../../src/types/watchImage";

export type Provider = "commons-family" | "commons" | "openverse" | "flickr" | "met" | "cleveland" | "certina";

export interface SourceImage {
  source: ImageSource;
  sourceKey: string;
  sourcePage: string;
  originalUrl: string;
  title: string;
  description: string;
  keywords: string;
  sourceHash?: string;
  referencedSource?: string;
  rights?: ImageRights;
  verificationNote?: string;
  requiresManualFile?: boolean;
  metadataOrigin?: "aggregator";
}

export interface Candidate extends SourceImage {
  id: string;
  watchId: string;
  discoveredThrough: Provider[];
  match: ReferenceMatch;
  score: number;
  signals: string[];
  approval: ImageApproval;
  primary?: boolean;
  pictured?: PicturedWatch;
  representativeFor?: string[];
  review?: { evidence: string; at: string; digest?: string; rightsDigest?: string };
  manualFile?: string;
  reviewHistory?: { approval: ImageApproval; match: ReferenceMatch; review: Candidate["review"]; primary?: boolean; pictured?: PicturedWatch; representativeFor?: string[] }[];
}

export interface SearchCheckpoint {
  at: string;
  status: "complete" | "blocked" | "skipped";
  detail?: string;
  method?: string;
}

export interface PhotoTriage {
  disposition: "deprioritized" | "restore";
  at: string;
}

export interface Queue {
  candidates: Record<string, Candidate>;
  searches: Record<string, SearchCheckpoint>;
  photoTriage?: Record<string, PhotoTriage[]>;
}
