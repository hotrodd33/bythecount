"use client";

import { useEffect, useState } from "react";
import { OotpCardCanvas } from "@/components/ootp-card-canvas";
import { OotpTemplatePicker } from "@/components/ootp-template-picker";
import { PlayerSilhouette } from "@/components/player-silhouette";
import type { PlayerCard } from "@/lib/engine/types";
import { useOotpCard } from "@/lib/ootp-cards/use-ootp-card";
import { cardEraForSeason, cardEraLabel } from "@/lib/photos/era";
import { useMlbLivePhotos } from "@/lib/photos/preference";
import { playerPhotoUrlForCard } from "@/lib/photos/url";

type PhotoState = "loading" | "ready" | "missing";

export function PlayerBaseballCard({
  card,
  compact = false,
  showPicker = true,
}: {
  card: PlayerCard;
  compact?: boolean;
  showPicker?: boolean;
}) {
  const livePhotos = useMlbLivePhotos();
  const src = playerPhotoUrlForCard(card, livePhotos);
  const era = cardEraForSeason(card.season);
  const ootp = useOotpCard(card);
  const [photoResult, setPhotoResult] = useState<{ src: string; state: PhotoState }>({
    src,
    state: "loading",
  });
  const photoState = photoResult.src === src ? photoResult.state : "loading";
  const roleLabel = card.role === "pitcher" ? "P" : "BAT";
  const useOotp = Boolean(ootp.enabled && ootp.available && ootp.template);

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

  if (useOotp && ootp.template) {
    return (
      <div className={`ootp-card-wrap${compact ? " ootp-card-wrap-compact" : ""}`}>
        <figure
          className={`player-card player-card-ootp${compact ? " player-card-compact" : ""}`}
          aria-label={`${card.name} ${card.season} OOTP card`}
        >
          <OotpCardCanvas card={card} template={ootp.template} side="front" compact={compact} />
        </figure>
        {showPicker ? (
          <OotpTemplatePicker
            season={card.season}
            role={card.role}
            templates={ootp.templates}
            value={ootp.templateId}
          />
        ) : null}
      </div>
    );
  }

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
