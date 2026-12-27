"use client";

import { useEffect, useState } from "react";
import { PlayerSilhouette } from "@/components/player-silhouette";
import type { PlayerCard } from "@/lib/engine/types";
import { cardEraForSeason, cardEraLabel } from "@/lib/photos/era";
import { useMlbLivePhotos } from "@/lib/photos/preference";
import { playerPhotoUrlForCard } from "@/lib/photos/url";

type PhotoState = "loading" | "ready" | "missing";

export function PlayerBaseballCard({ card, compact = false }: { card: PlayerCard; compact?: boolean }) {
  const livePhotos = useMlbLivePhotos();
  const src = playerPhotoUrlForCard(card, livePhotos);
  const era = cardEraForSeason(card.season);
  const [photoResult, setPhotoResult] = useState<{ src: string; state: PhotoState }>({
    src,
    state: "loading",
  });
  const photoState = photoResult.src === src ? photoResult.state : "loading";
  const roleLabel = card.role === "pitcher" ? "P" : "BAT";

  useEffect(() => {
    let cancelled = false;
    void fetch(src, { redirect: "manual" })
      .then((response) => {
        if (cancelled) return;
        if (response.ok || response.type === "opaqueredirect" || response.status === 302) {
          setPhotoResult({ src, state: "ready" });
          return;
        }
        setPhotoResult({ src, state: "missing" });
      })
      .catch(() => {
        if (!cancelled) setPhotoResult({ src, state: "missing" });
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <figure
      className={`player-card player-card-${era}${compact ? " player-card-compact" : ""}`}
      data-era={era}
      aria-label={`${card.name} ${card.season} ${cardEraLabel(era)} card`}
    >
      <div className="player-card-photo">
        {photoState === "ready" ? (
          // Dynamic local/CDN portraits are served by /api/player-photo, so a plain img is the right fit.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" onError={() => setPhotoResult({ src, state: "missing" })} />
        ) : (
          <PlayerSilhouette role={card.role} name={card.name} />
        )}
        {era === "vintage-60s-70s" ? <span className="player-card-corner">{roleLabel}</span> : null}
        {era === "woodgrain-1980s" ? <span className="player-card-ribbon">{card.season}</span> : null}
        {era === "classic-1950s" ? <span className="player-card-year">{card.season}</span> : null}
      </div>
      <figcaption className="player-card-plate">
        <span className="player-card-name">{card.name}</span>
        <span className="player-card-meta">
          {card.season}
          {card.team ? ` · ${card.team}` : ""}
          {` · ${card.role === "pitcher" ? "Pitcher" : "Batter"}`}
        </span>
      </figcaption>
      {era === "modern" ? <span className="player-card-pill">{card.season}</span> : null}
    </figure>
  );
}
