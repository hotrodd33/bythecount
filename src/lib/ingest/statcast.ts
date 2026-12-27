import { mapStatcastEvent, terminalCountFromPitchCounts } from "@/lib/ingest/statcast-map";
import type { ObservedPa } from "@/lib/ingest/observed";
import { countFromBallsStrikes, type Side, type ThrowHand } from "@/lib/engine/types";

interface PitchNode {
  isPitch?: boolean;
  count?: { balls?: number; strikes?: number };
  details?: { description?: string };
  hitData?: { trajectory?: string; location?: string };
}

interface PlayNode {
  result?: { type?: string; eventType?: string; description?: string };
  count?: { balls?: number; strikes?: number };
  matchup?: {
    batter?: { id?: number };
    pitcher?: { id?: number };
    batSide?: { code?: string };
    pitchHand?: { code?: string };
  };
  playEvents?: PitchNode[];
}

export interface StatcastParse {
  pas: ObservedPa[];
  unknownEvents: Record<string, number>;
  skipped: number;
}

function asSide(value: string | undefined): Side | null {
  return value === "L" || value === "R" ? value : null;
}

function asThrows(value: string | undefined): ThrowHand | null {
  return value === "L" || value === "R" ? value : null;
}

export function pasFromMlbGame(game: unknown, focus: { mlbId: number; role: "batter" | "pitcher" }): StatcastParse {
  const pas: ObservedPa[] = [];
  const unknownEvents: Record<string, number> = {};
  let skipped = 0;
  const plays = (game as { liveData?: { plays?: { allPlays?: PlayNode[] } } }).liveData?.plays?.allPlays ?? [];
  for (const play of plays) {
    if (play.result?.type !== "atBat") continue;
    const batterId = play.matchup?.batter?.id;
    const pitcherId = play.matchup?.pitcher?.id;
    const matches = focus.role === "batter" ? batterId === focus.mlbId : pitcherId === focus.mlbId;
    if (!matches) continue;
    const eventType = play.result.eventType ?? "";
    const pitches = (play.playEvents ?? []).filter((event) => event.isPitch);
    const description = play.result.description ?? pitches[pitches.length - 1]?.details?.description ?? "";
    const last = pitches[pitches.length - 1];
    const event = mapStatcastEvent(
      eventType,
      last?.hitData?.trajectory ?? null,
      description,
      last?.hitData?.location ?? null,
    );
    if (!event) {
      if (eventType) unknownEvents[eventType] = (unknownEvents[eventType] ?? 0) + 1;
      skipped += 1;
      continue;
    }
    const pitchCounts = pitches.map((pitch) => ({
      balls: pitch.count?.balls ?? 0,
      strikes: pitch.count?.strikes ?? 0,
    }));
    const count =
      terminalCountFromPitchCounts(pitchCounts) ??
      countFromBallsStrikes(play.count?.balls ?? -1, play.count?.strikes ?? -1);
    const batterStand = asSide(play.matchup?.batSide?.code);
    const pitcherThrows = asThrows(play.matchup?.pitchHand?.code);
    if (!count || !batterStand || !pitcherThrows) {
      skipped += 1;
      continue;
    }
    pas.push({ count, event, batterStand, pitcherThrows });
  }
  return { pas, unknownEvents, skipped };
}
