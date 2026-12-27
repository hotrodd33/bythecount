import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import type { Hand, ThrowHand } from "@/lib/engine/types";

const USER_AGENT = "ByTheCount/1.0 (plate appearance simulator)";

export interface PersonSummary {
  mlbId: number;
  name: string;
  bats: Hand;
  throws: ThrowHand;
  position?: string;
  debut?: string;
  birthDate?: string;
}

export interface GameLogEntry {
  gamePks: number[];
  teams: string[];
}

function cacheRoot(): string {
  const local = path.join(process.cwd(), ".cache");
  try {
    mkdirSync(local, { recursive: true });
    return local;
  } catch {
    const fallback = path.join(tmpdir(), "by-the-count");
    mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url: string, attempts = 4): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json, application/zip, */*" },
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`${response.status} from ${url}`);
        await sleep(400 * 2 ** attempt);
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      await sleep(400 * 2 ** attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Request failed for ${url}`);
}

export async function mapPool<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const run = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      const item = items[index];
      if (item === undefined) continue;
      results[index] = await worker(item, index);
    }
  };
  const width = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: width }, () => run()));
  return results;
}

function handCode(value: unknown, kind: "bats"): Hand | null;
function handCode(value: unknown, kind: "throws"): ThrowHand | null;
function handCode(value: unknown, kind: "bats" | "throws"): Hand | ThrowHand | null {
  const code = typeof value === "string" ? value : "";
  if (code === "L" || code === "R") return code;
  if (code === "S" && kind === "bats") return "S";
  return null;
}

function readPerson(value: unknown): PersonSummary | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const id = record.id;
  const name = record.fullName;
  if (typeof id !== "number" || typeof name !== "string") return null;
  const batSide = record.batSide as { code?: string } | undefined;
  const pitchHand = record.pitchHand as { code?: string } | undefined;
  const bats = handCode(batSide?.code, "bats");
  const throws = handCode(pitchHand?.code, "throws");
  if (!bats || !throws) return null;
  const position = record.primaryPosition as { abbreviation?: string } | undefined;
  const summary: PersonSummary = { mlbId: id, name, bats, throws };
  if (position?.abbreviation) summary.position = position.abbreviation;
  if (typeof record.mlbDebutDate === "string") summary.debut = record.mlbDebutDate;
  if (typeof record.birthDate === "string") summary.birthDate = record.birthDate;
  return summary;
}

export async function searchPeople(query: string): Promise<PersonSummary[]> {
  const response = await fetchWithRetry(
    `https://statsapi.mlb.com/api/v1/people/search?names=${encodeURIComponent(query)}`,
  );
  if (!response.ok) throw new Error(`Player search failed (${response.status}).`);
  const body = (await response.json()) as { people?: unknown[] };
  const people = (body.people ?? []).map(readPerson).filter((person): person is PersonSummary => person !== null);
  const debuted = people.filter((person) => person.debut);
  return (debuted.length > 0 ? debuted : people).slice(0, 12);
}

export async function fetchPerson(mlbId: number): Promise<PersonSummary> {
  const response = await fetchWithRetry(`https://statsapi.mlb.com/api/v1/people/${mlbId}`);
  if (!response.ok) throw new Error(`No MLB player found for id ${mlbId}.`);
  const body = (await response.json()) as { people?: unknown[] };
  const person = readPerson(body.people?.[0]);
  if (!person) throw new Error(`MLB player ${mlbId} is missing a handedness record.`);
  return person;
}

export async function fetchGameLog(mlbId: number, season: number, role: "batter" | "pitcher"): Promise<GameLogEntry> {
  const group = role === "batter" ? "hitting" : "pitching";
  const url = `https://statsapi.mlb.com/api/v1/people/${mlbId}/stats?stats=gameLog&group=${group}&season=${season}&gameType=R`;
  const response = await fetchWithRetry(url);
  if (!response.ok) throw new Error(`No ${season} ${role} game log for player ${mlbId}.`);
  const body = (await response.json()) as {
    stats?: { splits?: { game?: { gamePk?: number }; team?: { name?: string } }[] }[];
  };
  const splits = body.stats?.[0]?.splits ?? [];
  const gamePks = [...new Set(splits.map((split) => split.game?.gamePk).filter((id): id is number => typeof id === "number"))];
  const teams = [...new Set(splits.map((split) => split.team?.name).filter((team): team is string => Boolean(team)))];
  return { gamePks, teams };
}

const GAME_FIELDS = [
  "liveData",
  "plays",
  "allPlays",
  "result",
  "event",
  "eventType",
  "description",
  "type",
  "matchup",
  "batter",
  "id",
  "fullName",
  "pitcher",
  "batSide",
  "code",
  "pitchHand",
  "playEvents",
  "isPitch",
  "count",
  "balls",
  "strikes",
  "details",
  "hitData",
  "trajectory",
  "location",
].join(",");

export async function fetchGame(gamePk: number): Promise<unknown> {
  const response = await fetchWithRetry(
    `https://statsapi.mlb.com/api/v1.1/game/${gamePk}/feed/live?fields=${GAME_FIELDS}`,
  );
  if (!response.ok) throw new Error(`Game ${gamePk} could not be loaded (${response.status}).`);
  return response.json();
}

export async function loadRetrosheetZip(season: number): Promise<Uint8Array> {
  const file = path.join(cacheRoot(), "retrosheet", `${season}eve.zip`);
  if (existsSync(file)) return new Uint8Array(readFileSync(file));
  const response = await fetchWithRetry(`https://www.retrosheet.org/events/${season}eve.zip`);
  if (!response.ok) {
    throw new Error(`Retrosheet has no regular-season event file for ${season}.`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, bytes);
  return bytes;
}
