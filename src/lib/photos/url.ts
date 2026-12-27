import { photoPlayerId } from "@/lib/photos/filenames";

export interface PlayerPhotoQuery {
  season: number;
  playerId?: string;
  mlbamId?: number;
  name?: string;
  cdnFallback?: boolean;
}

export function playerPhotoUrl(query: PlayerPhotoQuery): string {
  const params = new URLSearchParams();
  params.set("season", String(query.season));
  if (query.playerId) params.set("playerId", query.playerId);
  if (query.mlbamId !== undefined) params.set("mlbamId", String(query.mlbamId));
  if (query.name) params.set("name", query.name);
  params.set("cdnFallback", query.cdnFallback === false ? "false" : "true");
  return `/api/player-photo?${params.toString()}`;
}

export function playerPhotoUrlForCard(
  card: { id: string; mlbId?: number; retroId?: string; name: string; season: number },
  cdnFallback: boolean,
): string {
  return playerPhotoUrl({
    season: card.season,
    playerId: photoPlayerId(card),
    mlbamId: card.mlbId,
    name: card.name,
    cdnFallback,
  });
}
