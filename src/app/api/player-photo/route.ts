import { readFile } from "node:fs/promises";
import {
  isSafePhotoSegment,
  isValidMlbamId,
  isValidSeason,
  mlbHeadshotUrl,
} from "@/lib/photos/filenames";
import { findLocalPhoto } from "@/lib/photos/resolve";

function parseOptionalId(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const value = raw.trim();
  return value.length > 0 ? value : undefined;
}

function parseMlbamId(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const value = Number(raw);
  return isValidMlbamId(value) ? value : undefined;
}

function parseCdnFallback(raw: string | null): boolean {
  if (raw === null || raw.trim() === "") return true;
  const value = raw.trim().toLowerCase();
  return !(value === "0" || value === "false" || value === "off" || value === "no");
}

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const season = Number(url.searchParams.get("season"));
  if (!isValidSeason(season)) {
    return jsonError("Enter a season.", 400);
  }

  const playerIdRaw = parseOptionalId(url.searchParams.get("playerId"));
  const playerId = playerIdRaw && isSafePhotoSegment(playerIdRaw) ? playerIdRaw : undefined;
  const mlbamId = parseMlbamId(url.searchParams.get("mlbamId"));
  const name = parseOptionalId(url.searchParams.get("name"));
  const cdnFallback = parseCdnFallback(url.searchParams.get("cdnFallback"));

  const local = findLocalPhoto({
    season,
    playerId,
    mlbamId,
    name,
  });

  if (local) {
    const bytes = await readFile(/* turbopackIgnore: true */ local.absolutePath);
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": local.contentType,
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "X-Photo-Source": local.source,
      },
    });
  }

  if (cdnFallback && mlbamId !== undefined) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: mlbHeadshotUrl(mlbamId),
        "Cache-Control": "public, max-age=86400",
        "X-Photo-Source": "cdn",
      },
    });
  }

  return jsonError("No player photo found.", 404);
}

export async function HEAD(request: Request) {
  return GET(request);
}
