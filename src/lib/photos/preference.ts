"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "by-the-count-mlb-live-photos";
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeMlbLivePhotos(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function mlbLivePhotosEnabled(): boolean {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) return true;
  return raw !== "0" && raw !== "false";
}

export function useMlbLivePhotos(): boolean {
  return useSyncExternalStore(subscribeMlbLivePhotos, mlbLivePhotosEnabled, () => true);
}

export function writeMlbLivePhotos(enabled: boolean): void {
  window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  emit();
}
