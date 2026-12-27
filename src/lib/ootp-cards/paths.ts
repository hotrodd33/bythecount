import path from "node:path";

export function ootpCardsRoot(cwd = process.cwd()): string {
  return path.resolve(cwd, "public", "ootp-cards");
}

export function ootpImagesRoot(cwd = process.cwd()): string {
  return path.resolve(ootpCardsRoot(cwd), "images");
}

export function isSafeOotpSegment(value: string): boolean {
  if (!value || value.length > 180) return false;
  if (value.includes("\0") || value.includes("..")) return false;
  if (value.includes("/") || value.includes("\\")) return false;
  if (value === "." || value === "..") return false;
  return true;
}

export function isSafeTemplateId(id: string): boolean {
  if (!id || id.length > 220) return false;
  if (id.includes("\0") || id.includes("..")) return false;
  if (id.startsWith("/") || id.startsWith("\\") || path.isAbsolute(id)) return false;
  const parts = id.split(/[/\\]/);
  if (parts.length === 0 || parts.length > 2) return false;
  if (parts.some((part) => !isSafeOotpSegment(part))) return false;
  if (parts.length === 2 && parts[0]?.toUpperCase() !== "HOF") return false;
  return true;
}

export function resolveInsideRoot(root: string, relativePath: string): string | null {
  if (!relativePath || relativePath.includes("\0")) return null;
  if (relativePath.startsWith("/") || relativePath.startsWith("\\") || path.isAbsolute(relativePath)) {
    return null;
  }
  const parts = relativePath.split(/[/\\]/);
  if (parts.length === 0 || parts.some((part) => part.length === 0 || part === "." || part === "..")) {
    return null;
  }
  const rootResolved = path.resolve(root);
  const resolved = path.resolve(rootResolved, ...parts);
  const prefix = rootResolved.endsWith(path.sep) ? rootResolved : `${rootResolved}${path.sep}`;
  if (resolved !== rootResolved && !resolved.startsWith(prefix)) return null;
  return resolved;
}

export function templateIdFromRelativePath(relativePath: string): string {
  return relativePath.replace(/\\/g, "/").replace(/\.xml$/i, "");
}

export function relativePathFromTemplateId(id: string): string | null {
  if (!isSafeTemplateId(id)) return null;
  return `${id.replace(/\\/g, "/")}.xml`;
}
