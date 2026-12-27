import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { ootpImagesRoot, resolveInsideRoot } from "@/lib/ootp-cards/paths";

interface ImageIndex {
  root: string;
  mtimeMs: number;
  map: Map<string, string>;
}

let cached: ImageIndex | null = null;

function walkImages(root: string, relative = ""): Map<string, string> {
  const map = new Map<string, string>();
  const absolute = relative ? path.join(root, relative) : root;
  if (!existsSync(/* turbopackIgnore: true */ absolute)) return map;
  let entries;
  try {
    entries = readdirSync(/* turbopackIgnore: true */ absolute, { withFileTypes: true });
  } catch {
    return map;
  }
  for (const entry of entries) {
    const childRel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      for (const [key, value] of walkImages(root, childRel)) map.set(key, value);
      continue;
    }
    if (!entry.isFile()) continue;
    map.set(childRel.replace(/\\/g, "/").toLowerCase(), childRel.replace(/\\/g, "/"));
  }
  return map;
}

export function imageIndex(root = ootpImagesRoot()): Map<string, string> {
  let mtimeMs = 0;
  try {
    mtimeMs = statSync(/* turbopackIgnore: true */ root).mtimeMs;
  } catch {
    cached = { root, mtimeMs: 0, map: new Map() };
    return cached.map;
  }
  if (cached && cached.root === root && cached.mtimeMs === mtimeMs) return cached.map;
  const map = walkImages(root);
  cached = { root, mtimeMs, map };
  return map;
}

export function resetImageIndexCache(): void {
  cached = null;
}

export function resolveOotpImage(requestedName: string, root = ootpImagesRoot()): string | null {
  if (!requestedName || requestedName.includes("\0") || requestedName.includes("..")) return null;
  const normalized = requestedName.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.split("/").some((part) => part === "" || part === "." || part === "..")) {
    return null;
  }
  const actual = imageIndex(root).get(normalized.toLowerCase());
  if (!actual) return null;
  return resolveInsideRoot(root, actual);
}

export function contentTypeForOotpImage(filePath: string): string | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".bmp")) return "image/bmp";
  return null;
}
