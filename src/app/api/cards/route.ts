import { SAMPLE_CARDS } from "@/lib/data/sample";
import { lookupCard, sourceForSeason } from "@/lib/ingest/build-card";
import { cardCacheKey, readCardCache, writeCardCache } from "@/lib/ingest/store";
import type { Role } from "@/lib/engine/types";

function findSample(mlbId: number | undefined, retroId: string | undefined, season: number, role: Role) {
  return (
    SAMPLE_CARDS.find((card) => {
      if (card.season !== season || card.role !== role) return false;
      if (retroId && card.retroId === retroId) return true;
      if (mlbId && card.mlbId === mlbId && !retroId) return true;
      return false;
    }) ?? null
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const season = Number(url.searchParams.get("season"));
  const role = url.searchParams.get("role");
  const mlbRaw = url.searchParams.get("mlbId");
  const retroId = url.searchParams.get("retroId") ?? undefined;
  if (role !== "batter" && role !== "pitcher") {
    return Response.json({ error: "Choose a batter or a pitcher." }, { status: 400 });
  }
  if (!Number.isInteger(season)) {
    return Response.json({ error: "Enter a season." }, { status: 400 });
  }
  const mlbId = mlbRaw ? Number(mlbRaw) : undefined;
  if (mlbRaw && !Number.isInteger(mlbId)) {
    return Response.json({ error: "That player id is not valid." }, { status: 400 });
  }

  const sample = findSample(mlbId, retroId, season, role);
  if (sample) {
    return Response.json({ card: sample, cached: "sample", source: sample.source });
  }

  const key = cardCacheKey({ mlbId, retroId, season, role });
  const cached = readCardCache(key);
  if (cached) {
    if (mlbId && !cached.mlbId) cached.mlbId = mlbId;
    return Response.json({ card: cached, cached: "disk", source: cached.source });
  }

  try {
    const result = await lookupCard({ mlbId, retroId, season, role });
    if (result.kind === "candidates") {
      return Response.json({
        candidates: result.candidates,
        source: sourceForSeason(season),
      });
    }
    if (mlbId && !result.build.card.mlbId) result.build.card.mlbId = mlbId;
    writeCardCache(key, result.build.card);
    return Response.json(
      { card: result.build.card, cached: "fresh", source: result.build.card.source },
      { headers: { "Cache-Control": "public, max-age=86400" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not build that card.";
    return Response.json({ error: message }, { status: 422 });
  }
}
