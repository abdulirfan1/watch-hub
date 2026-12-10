import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import type { ImageFiles, ImageLicense } from "../../src/types";
import { request } from "./http";
import type { Candidate, SourceImage } from "./model";
import { atomicWrite, workspace } from "./storage";

export const maxImageBytes = 24 * 1024 * 1024;
const rasterOptions = { limitInputPixels: 45_000_000 };
const formats = { jpeg: "jpg", png: "png", webp: "webp" } as const;

export const sha256 = (buffer: Buffer) => createHash("sha256").update(buffer).digest("hex");
const sha1 = (buffer: Buffer) => createHash("sha1").update(buffer).digest("hex");

export async function raster(buffer: Buffer) {
  if (buffer.length > maxImageBytes) throw new Error("Image exceeds the 24 MiB limit");
  const metadata = await sharp(buffer, rasterOptions).metadata();
  const format = metadata.format as keyof typeof formats;
  if (!(format in formats) || (metadata.pages ?? 1) > 1 || !metadata.width || !metadata.height) {
    throw new Error("Use a single-frame JPEG, PNG, or WebP photograph");
  }
  const rotated = [5, 6, 7, 8].includes(metadata.orientation ?? 1);
  return {
    format, extension: formats[format], width: rotated ? metadata.height : metadata.width,
    height: rotated ? metadata.width : metadata.height, oriented: (metadata.orientation ?? 1) !== 1,
  };
}

function approvedAssetHost(image: SourceImage) {
  const host = new URL(image.originalUrl).hostname;
  switch (image.source) {
    case "commons": return host === "upload.wikimedia.org";
    case "flickr": return false;
    case "met": return host === "images.metmuseum.org";
    case "cleveland": return host === "openaccess-cdn.clevelandart.org";
    case "certina": return host === "press.certina.com";
    case "manual": return false;
  }
}

export async function downloadOriginal(image: SourceImage) {
  if (!image.rights || !approvedAssetHost(image)) throw new Error("This original needs verified reuse terms and a supported image host");
  const bytes = await request(image.originalUrl, { accept: "image/jpeg,image/png,image/webp", maxBytes: maxImageBytes });
  if (image.sourceHash && sha1(bytes) !== image.sourceHash.toLowerCase()) {
    throw new Error("Image bytes differ from the original source record. Refresh the candidate before review.");
  }
  await raster(bytes);
  return bytes;
}

function previewPath(candidate: Candidate) {
  const version = sha256(Buffer.from(`${candidate.originalUrl}\n${candidate.sourceHash ?? ""}`)).slice(0, 16);
  return resolve(workspace, "preview", `${candidate.id}-${version}`);
}

export function reviewedBytes(candidate: Candidate): Buffer | undefined {
  const path = candidate.manualFile ? resolve(workspace, "manual", candidate.manualFile) : previewPath(candidate);
  return existsSync(path) ? readFileSync(path) : undefined;
}

export async function preview(candidate: Candidate) {
  const existing = reviewedBytes(candidate);
  if (existing) return { bytes: existing, ...await raster(existing) };
  if (candidate.source === "manual") throw new Error("Submit a local file with verified rights to preview it");
  const bytes = await downloadOriginal(candidate);
  atomicWrite(previewPath(candidate), bytes);
  return { bytes, ...await raster(bytes) };
}

export interface RenderedImage {
  files: ImageFiles;
  assets: Map<string, Buffer>;
  modifications: string[];
}

export async function renderImage(original: Buffer, license: ImageLicense, relativeBase: string): Promise<RenderedImage> {
  const dimensions = await raster(original);
  const { format, width, height, oriented } = dimensions;
  const permission = license.modificationPermission;
  const extension = permission === "allowed" ? "webp" : dimensions.extension;
  const assets = new Map<string, Buffer>();
  const modifications = new Set<string>();

  async function rendition(label: string, size: number) {
    const needsResize = permission !== "none" && Math.max(width, height) > size;
    const convert = permission === "allowed" && format !== "webp";
    const path = `${relativeBase}/${label}.${extension}`;
    if (!needsResize && !convert) {
      assets.set(path, original);
      return { path, width, height };
    }
    const output = sharp(original, rasterOptions).autoOrient().keepMetadata();
    if (needsResize) {
      output.resize({ width: size, height: size, fit: "inside", withoutEnlargement: true });
      modifications.add(`Resized ${label} to fit within ${size} px`);
    }
    if (oriented) modifications.add("Applied source orientation");
    if (convert) modifications.add("Converted to WebP");
    const encoded = permission === "allowed"
      ? output.webp({ quality: 87, alphaQuality: 100 })
      : output.toFormat(format, format === "jpeg" ? { quality: 94 } : {});
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
    assets.set(path, data);
    return { path, width: info.width, height: info.height };
  }

  const detail = await rendition("detail", 1600);
  const thumbnail = permission !== "none" && Math.max(width, height) > 640 ? await rendition("thumbnail", 640) : detail;
  return {
    files: { path: detail.path, thumbnailPath: thumbnail.path, width: detail.width, height: detail.height, thumbnailWidth: thumbnail.width },
    assets, modifications: [...modifications],
  };
}
