"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parsePlayerCard, type PlayerCard } from "@/lib/engine/types";

const STORAGE_KEY = "by-the-count-extra-cards";
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeExtraCards(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function extraCardsRaw(): string {
  return window.sessionStorage.getItem(STORAGE_KEY) ?? "";
}

function parseRaw(raw: string): PlayerCard[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((card) => {
      try {
        return [parsePlayerCard(card)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export function useExtraCards(): PlayerCard[] {
  const raw = useSyncExternalStore(subscribeExtraCards, extraCardsRaw, () => "");
  return useMemo(() => parseRaw(raw), [raw]);
}

export function writeExtraCards(cards: readonly PlayerCard[]): void {
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
  emit();
}
