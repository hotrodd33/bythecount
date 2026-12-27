import { existsSync, statSync } from "node:fs";
import path from "node:path";
import {
  contentTypeForPhoto,
  isSafeNameStem,
  isSafePhotoSegment,
  isValidSeason,
  photoFileCandidates,
  type LocalPhotoSource,
  type PhotoLookupInput,
} from "@/lib/photos/filenames";

export interface ResolvedLocalPhoto {
  absolutePath: string;
  relativePath: string;
  source: LocalPhotoSource;
  contentType: string;
}

export function playerPhotosRoot(cwd = process.cwd()): string {
  return path.resolve(cwd, "public", "player-photos");
}

function splitRelativePhotoPath(relativePath: string): string[] | null {
  if (!relativePath || relativePath.includes("\0")) return null;
  if (relativePath.startsWith("/") || relativePath.startsWith("\\") || path.isAbsolute(relativePath)) {
    return null;
  }
  const parts = relativePath.split(/[/\\]/);
  if (parts.length === 0 || parts.length > 2) return null;
  if (parts.some((part) => part.length === 0 || part === "." || part === "..")) return null;

  if (parts.length === 2) {
    const folder = parts[0];
    const file = parts[1];
    if (!folder || !file) return null;
    if (!/^\d{4}$/.test(folder)) return null;
    const stem = file.replace(/\.(jpg|jpeg|png|webp)$/i, "");
    if (stem === file) return null;
    if (!isSafePhotoSegment(stem) && !isSafeNameStem(stem)) return null;
    return parts;
  }

  const file = parts[0];
  if (!file) return null;
  const stem = file.replace(/\.(jpg|jpeg|png|webp)$/i, "");
  if (stem === file) return null;
  if (!isSafePhotoSegment(stem) && !isSafeNameStem(stem)) return null;
  return parts;
}

export function resolveInsidePhotosRoot(root: string, relativePath: string): string | null {
  const parts = splitRelativePhotoPath(relativePath);
  if (!parts) return null;

  const rootResolved = path.resolve(root);
  const resolved = path.resolve(rootResolved, ...parts);
  const prefix = rootResolved.endsWith(path.sep) ? rootResolved : `${rootResolved}${path.sep}`;
  if (resolved !== rootResolved && !resolved.startsWith(prefix)) return null;
  return resolved;
}

export function findLocalPhoto(
  input: PhotoLookupInput,
  root = playerPhotosRoot(),
): ResolvedLocalPhoto | null {
  if (!isValidSeason(input.season)) return null;

  for (const candidate of photoFileCandidates(input)) {
    const absolutePath = resolveInsidePhotosRoot(root, candidate.relativePath);
    if (!absolutePath) continue;
    if (!existsSync(/* turbopackIgnore: true */ absolutePath)) continue;
    try {
      if (!statSync(/* turbopackIgnore: true */ absolutePath).isFile()) continue;
    } catch {
      continue;
    }
    const contentType = contentTypeForPhoto(absolutePath);
    if (!contentType) continue;
    return {
      absolutePath,
      relativePath: candidate.relativePath,
      source: candidate.source,
      contentType,
    };
  }

  return null;
}
