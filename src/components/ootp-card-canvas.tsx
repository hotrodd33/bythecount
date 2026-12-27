"use client";

import { useEffect, useRef, useState } from "react";
import type { PlayerCard } from "@/lib/engine/types";
import { defaultLoadCardImage, drawOotpCard } from "@/lib/ootp-cards/draw";
import { playerPhotoUrlForCard } from "@/lib/photos/url";
import { useMlbLivePhotos } from "@/lib/photos/preference";
import type { OotpCardSide, OotpTemplateDescriptor } from "@/lib/ootp-cards/types";

interface OotpCardCanvasProps {
  card: PlayerCard;
  template: OotpTemplateDescriptor;
  side: OotpCardSide;
  compact?: boolean;
  className?: string;
}

function loadPhoto(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export function OotpCardCanvas({ card, template, side, compact = false, className }: OotpCardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const livePhotos = useMlbLivePhotos();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const crop = side === "back" && template.backCrop ? template.backCrop : template.frontCrop;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    void (async () => {
      const photo = await loadPhoto(playerPhotoUrlForCard(card, livePhotos));
      if (cancelled) return;
      try {
        await drawOotpCard({
          canvas,
          template,
          card,
          side,
          photo,
          loadImage: defaultLoadCardImage,
        });
        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [card, template, side, livePhotos]);

  return (
    <canvas
      ref={canvasRef}
      className={`ootp-card-canvas${compact ? " ootp-card-canvas-compact" : ""}${className ? ` ${className}` : ""}`}
      width={crop.width}
      height={crop.height}
      role="img"
      aria-label={`${card.name} ${card.season} ${side === "back" ? "card back" : "card front"}`}
      data-ootp-side={side}
      data-ootp-status={status}
    />
  );
}
