"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { CardOrnaments } from "@/components/card-ornaments";
import { PlayerSilhouette } from "@/components/player-silhouette";
import type { PlayerCard } from "@/lib/engine/types";
import { getCardDesign } from "@/lib/photos/card-design";
import { useMlbLivePhotos } from "@/lib/photos/preference";
import { teamPalette } from "@/lib/photos/team-palette";
import { playerPhotoUrlForCard } from "@/lib/photos/url";

type PhotoState = "loading" | "ready" | "missing";

export function PlayerBaseballCard({ card, compact = false }: { card: PlayerCard; compact?: boolean }) {
  const livePhotos = useMlbLivePhotos();
  const src = playerPhotoUrlForCard(card, livePhotos);
  const design = getCardDesign(card.season);
  const palette = teamPalette(card.team);
  const [photoResult, setPhotoResult] = useState<{ src: string; state: PhotoState }>({
    src,
    state: "loading",
  });
  const photoState = photoResult.src === src ? photoResult.state : "loading";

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

  const paletteStyle = {
    "--card-primary": palette.primary,
    "--card-secondary": palette.secondary,
    "--card-ink": palette.ink,
  } as CSSProperties;

  return (
    <figure
      className={`player-card ${design.className}${compact ? " player-card-compact" : ""}`}
      data-era={design.id}
      data-design={design.id}
      data-season={card.season}
      style={paletteStyle}
      aria-label={`${card.name} ${card.season} ${design.label} card`}
    >
      <CardOrnaments designId={design.id} card={card} />
      <div className="player-card-photo">
        {photoState === "ready" ? (
          // Dynamic local/CDN portraits are served by /api/player-photo, so a plain img is the right fit.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" onError={() => setPhotoResult({ src, state: "missing" })} />
        ) : (
          <PlayerSilhouette role={card.role} name={card.name} />
        )}
      </div>
      <figcaption className="player-card-plate">
        <span className="player-card-name">{card.name}</span>
        <span className="player-card-meta">
          {card.season}
          {card.team ? ` · ${card.team}` : ""}
          {` · ${card.role === "pitcher" ? "Pitcher" : "Batter"}`}
        </span>
      </figcaption>
    </figure>
  );
}
