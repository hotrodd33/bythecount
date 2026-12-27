import { readFileSync } from "node:fs";
import { parseOotpXml } from "@/lib/ootp-cards/parse";
import { pngAlphaBounds } from "@/lib/ootp-cards/png-bounds";
import { resolveOotpImage } from "@/lib/ootp-cards/images";
import { readTemplateXml } from "@/lib/ootp-cards/discover";
import { isSafeTemplateId, ootpCardsRoot, templateIdFromRelativePath } from "@/lib/ootp-cards/paths";
import type { OotpTemplateDescriptor } from "@/lib/ootp-cards/types";

function frameBoundsForTemplate(xml: string) {
  const imageMatch = xml.match(/<element\b[^>]*type\s*=\s*["']image["'][^>]*>/i);
  if (!imageMatch) return null;
  const contentMatch = imageMatch[0].match(/content\s*=\s*["']([^"']+)["']/i);
  const filename = contentMatch?.[1];
  if (!filename || filename.includes("[%") || /^(PICTURE|TEAM_LOGO|LEAGUE_LOGO)/i.test(filename)) {
    const allImages = [...xml.matchAll(/content\s*=\s*["']([^"']+\.png)["']/gi)];
    const firstFile = allImages.map((match) => match[1]).find((name) => name && !name.includes("[%"));
    if (!firstFile) return null;
    return boundsFromImage(firstFile);
  }
  return boundsFromImage(filename);
}

function boundsFromImage(filename: string) {
  const absolute = resolveOotpImage(filename);
  if (!absolute) return null;
  try {
    return pngAlphaBounds(readFileSync(/* turbopackIgnore: true */ absolute));
  } catch {
    return null;
  }
}

export function loadTemplateDescriptor(id: string, root = ootpCardsRoot()): OotpTemplateDescriptor | null {
  if (!isSafeTemplateId(id.replace(/\.xml$/i, ""))) return null;
  const loaded = readTemplateXml(id, root);
  if (!loaded) return null;
  const descriptorId = templateIdFromRelativePath(loaded.relativePath);
  const frameBounds = frameBoundsForTemplate(loaded.xml);
  return parseOotpXml(loaded.xml, descriptorId, frameBounds);
}
