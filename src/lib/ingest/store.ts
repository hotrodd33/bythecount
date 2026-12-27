import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { parsePlayerCard, type PlayerCard } from "@/lib/engine/types";

const memory = new Map<string, PlayerCard>();

function cacheDir(): string {
  const local = path.join(process.cwd(), ".cache", "cards");
  try {
    mkdirSync(local, { recursive: true });
    return local;
  } catch {
    const fallback = path.join(tmpdir(), "by-the-count-cards");
    mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

export function cardCacheKey(parts: { mlbId?: number; retroId?: string; season: number; role: string }): string {
  const id = parts.retroId ?? (parts.mlbId ? String(parts.mlbId) : "unknown");
  return `${parts.season}-${parts.role}-${id}`.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function readCardCache(key: string): PlayerCard | null {
  const cached = memory.get(key);
  if (cached) return cached;
  const file = path.join(cacheDir(), `${key}.json`);
  if (!existsSync(file)) return null;
  try {
    const card = parsePlayerCard(JSON.parse(readFileSync(file, "utf8")) as unknown);
    memory.set(key, card);
    return card;
  } catch {
    return null;
  }
}

export function writeCardCache(key: string, card: PlayerCard): void {
  memory.set(key, card);
  const file = path.join(cacheDir(), `${key}.json`);
  writeFileSync(file, JSON.stringify(card));
}
