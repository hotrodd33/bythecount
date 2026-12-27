"use client";

import { useSyncExternalStore } from "react";
import type { Role } from "@/lib/engine/types";
import type { OotpYearMode } from "@/lib/ootp-cards/types";

const ENABLED_KEY = "by-the-count-ootp-cards";
const YEAR_MODE_KEY = "by-the-count-ootp-year-mode";
const TEMPLATE_KEY_PREFIX = "by-the-count-ootp-template:";
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeOotpCards(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function ootpCardsEnabled(): boolean {
  const raw = window.localStorage.getItem(ENABLED_KEY);
  if (raw === null) return true;
  return raw !== "0" && raw !== "false";
}

export function useOotpCardsEnabled(): boolean {
  return useSyncExternalStore(subscribeOotpCards, ootpCardsEnabled, () => true);
}

export function writeOotpCardsEnabled(enabled: boolean): void {
  window.localStorage.setItem(ENABLED_KEY, enabled ? "1" : "0");
  emit();
}

export function ootpYearMode(): OotpYearMode {
  const raw = window.localStorage.getItem(YEAR_MODE_KEY);
  return raw === "printed" ? "printed" : "season";
}

export function useOotpYearMode(): OotpYearMode {
  return useSyncExternalStore(subscribeOotpCards, ootpYearMode, () => "season");
}

export function writeOotpYearMode(mode: OotpYearMode): void {
  window.localStorage.setItem(YEAR_MODE_KEY, mode);
  emit();
}

function templateStorageKey(season: number, role: Role): string {
  return `${TEMPLATE_KEY_PREFIX}${season}:${role}`;
}

export function readPreferredTemplateId(season: number, role: Role): string | null {
  return window.localStorage.getItem(templateStorageKey(season, role));
}

export function writePreferredTemplateId(season: number, role: Role, id: string): void {
  window.localStorage.setItem(templateStorageKey(season, role), id);
  emit();
}

export function usePreferredTemplateId(season: number, role: Role): string | null {
  return useSyncExternalStore(
    subscribeOotpCards,
    () => readPreferredTemplateId(season, role),
    () => null,
  );
}
