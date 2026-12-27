import { aggregateCard, matchRoster } from "@/lib/ingest/aggregate";
import type { ObservedPa } from "@/lib/ingest/observed";
import {
  fetchGame,
  fetchGameLog,
  fetchPerson,
  loadRetrosheetZip,
  mapPool,
  type PersonSummary,
} from "@/lib/ingest/remote";
import { rosterMap, scanRetrosheetSeason, unzipRetrosheet, type RetroPerson } from "@/lib/ingest/retrosheet";
import { pasFromMlbGame } from "@/lib/ingest/statcast";
import { COUNTS, type PlayerCard, type Role } from "@/lib/engine/types";

export const STATCAST_PROVENANCE =
  "MLB Stats API play-by-play, 2015 to the present. Terminal count is the count before the final pitch. Batted-ball outs use Statcast trajectory: ground_ball to GB, popup to POP, fly_ball to FLY, and line_drive to LINE. If trajectory is missing, the description and then fielder location (7–9 fly, 1–6 ground) fill the bucket.";

export const RETROSHEET_PROVENANCE =
  "Retrosheet play-by-play. The count field is the terminal count. Trajectory modifiers map G to GB, P to POP, F to FLY, and L to LINE, including bunt forms BG, BP, BF, and BL. Outs with no trajectory use the first fielder: 7–9 fly, 1–6 ground. Switch hitters are stood opposite the pitcher.";

export interface CardBuild {
  card: PlayerCard;
  unknownEvents: Record<string, number>;
  skipped: number;
}

export interface RosterCandidate {
  retroId: string;
  name: string;
  bats: RetroPerson["bats"];
  throws: RetroPerson["throws"];
  teams: string[];
  position: string;
}

export type CardLookup =
  | { kind: "card"; build: CardBuild }
  | { kind: "candidates"; candidates: RosterCandidate[] };

function mergeUnknown(target: Record<string, number>, extra: Record<string, number>): void {
  for (const [key, value] of Object.entries(extra)) target[key] = (target[key] ?? 0) + value;
}

export function sourceForSeason(season: number): "statcast" | "retrosheet" {
  return season >= 2015 ? "statcast" : "retrosheet";
}

export function twoStrikeStrikeoutShare(card: PlayerCard): number {
  let strikeouts = 0;
  let twoStrike = 0;
  for (const count of COUNTS) {
    const amount = card.splits[count].vsL.K + card.splits[count].vsR.K;
    strikeouts += amount;
    if (count.endsWith("-2")) twoStrike += amount;
  }
  return strikeouts === 0 ? 1 : twoStrike / strikeouts;
}

export async function buildStatcastCard(
  person: PersonSummary,
  season: number,
  role: Role,
  onProgress?: (done: number, total: number) => void,
): Promise<CardBuild> {
  const log = await fetchGameLog(person.mlbId, season, role);
  if (log.gamePks.length === 0) {
    throw new Error(`${person.name} has no ${season} ${role} games in the regular-season game log.`);
  }
  let done = 0;
  const games = await mapPool(log.gamePks, 8, async (gamePk) => {
    const game = await fetchGame(gamePk);
    done += 1;
    if (done % 20 === 0 || done === log.gamePks.length) onProgress?.(done, log.gamePks.length);
    return game;
  });
  const pas: ObservedPa[] = [];
  const unknownEvents: Record<string, number> = {};
  let skipped = 0;
  for (const game of games) {
    const parsed = pasFromMlbGame(game, { mlbId: person.mlbId, role });
    pas.push(...parsed.pas);
    skipped += parsed.skipped;
    mergeUnknown(unknownEvents, parsed.unknownEvents);
  }
  if (pas.length === 0) {
    throw new Error(`No plate appearances found for ${person.name} as a ${role} in ${season}.`);
  }
  const card = aggregateCard(
    {
      id: `statcast:${person.mlbId}:${season}:${role}`,
      mlbId: person.mlbId,
      name: person.name,
      season,
      role,
      bats: person.bats,
      throws: person.throws,
      source: "statcast",
      team: log.teams.join(" / "),
      provenance: STATCAST_PROVENANCE,
    },
    pas,
  );
  return { card, unknownEvents, skipped };
}

export async function buildRetrosheetCard(
  person: RetroPerson,
  season: number,
  role: Role,
  files: ReturnType<typeof unzipRetrosheet>,
  roster: Map<string, RetroPerson>,
): Promise<CardBuild> {
  const scanned = scanRetrosheetSeason(files, roster, (pa) =>
    role === "batter" ? pa.batterId === person.id : pa.pitcherId === person.id,
  );
  if (scanned.pas.length === 0) {
    throw new Error(`No ${season} Retrosheet plate appearances for ${person.name} as a ${role}.`);
  }
  const card = aggregateCard(
    {
      id: `retrosheet:${person.id}:${season}:${role}`,
      retroId: person.id,
      name: person.name,
      season,
      role,
      bats: person.bats,
      throws: person.throws,
      source: "retrosheet",
      team: person.teams.join(" / "),
      provenance: RETROSHEET_PROVENANCE,
    },
    scanned.pas,
  );
  return { card, unknownEvents: scanned.unknownEvents, skipped: scanned.skipped };
}

export async function loadRetrosheetSeason(season: number): Promise<{
  files: ReturnType<typeof unzipRetrosheet>;
  roster: Map<string, RetroPerson>;
}> {
  const bytes = await loadRetrosheetZip(season);
  const files = unzipRetrosheet(bytes);
  return { files, roster: rosterMap(files) };
}

export async function lookupCard(input: {
  mlbId?: number;
  retroId?: string;
  season: number;
  role: Role;
  onProgress?: (done: number, total: number) => void;
}): Promise<CardLookup> {
  const { season, role } = input;
  if (!Number.isInteger(season) || season < 1901 || season > 2026) {
    throw new Error("Season must be from 1901 through 2026.");
  }
  if (sourceForSeason(season) === "statcast") {
    if (!input.mlbId) throw new Error("A player id is required for a Statcast season.");
    const person = await fetchPerson(input.mlbId);
    return { kind: "card", build: await buildStatcastCard(person, season, role, input.onProgress) };
  }
  const loaded = await loadRetrosheetSeason(season);
  if (input.retroId) {
    const person = loaded.roster.get(input.retroId);
    if (!person) throw new Error(`Retrosheet id ${input.retroId} is not on a ${season} roster.`);
    const build = await buildRetrosheetCard(person, season, role, loaded.files, loaded.roster);
    if (input.mlbId) build.card.mlbId = input.mlbId;
    return { kind: "card", build };
  }
  if (!input.mlbId) throw new Error("Choose a player before loading a historical season.");
  const person = await fetchPerson(input.mlbId);
  const matches = matchRoster(loaded.roster.values(), person);
  if (matches.length === 0) {
    throw new Error(`No ${season} Retrosheet player matches ${person.name}.`);
  }
  if (matches.length > 1) {
    return {
      kind: "candidates",
      candidates: matches.map((candidate) => ({
        retroId: candidate.id,
        name: candidate.name,
        bats: candidate.bats,
        throws: candidate.throws,
        teams: candidate.teams,
        position: candidate.position,
      })),
    };
  }
  const matched = matches[0];
  if (!matched) throw new Error(`No ${season} Retrosheet player matches ${person.name}.`);
  const build = await buildRetrosheetCard(matched, season, role, loaded.files, loaded.roster);
  build.card.mlbId = person.mlbId;
  return { kind: "card", build };
}
