import { EVENT_CODES, eventTotal, type EventCode, type EventCounts } from "@/lib/engine/types";

export interface SlashLine {
  pa: number;
  ab: number;
  h: number;
  tb: number;
  bb: number;
  hp: number;
  k: number;
  hr: number;
  ba: number | null;
  obp: number | null;
  slg: number | null;
  ops: number | null;
  kRate: number | null;
  bbRate: number | null;
}

/**
 * Dice-table slash line.
 * Sac flies and sac bunts live inside out buckets, so they stay in at-bats.
 * AB = PA − BB − HP. OBP = (H + BB + HP) / PA. Reached on error is not a hit
 * and is not on base. Catcher interference is grouped with walks.
 */
export function slashFromEvents(events: EventCounts, plateAppearances?: number): SlashLine {
  const pa = plateAppearances ?? eventTotal(events);
  const singles = events["1B"];
  const doubles = events["2B"];
  const triples = events["3B"];
  const hr = events.HR;
  const h = singles + doubles + triples + hr;
  const tb = singles + doubles * 2 + triples * 3 + hr * 4;
  const bb = events.BB;
  const hp = events.HP;
  const ab = pa - bb - hp;
  const ba = ab > 0 ? h / ab : null;
  const obp = pa > 0 ? (h + bb + hp) / pa : null;
  const slg = ab > 0 ? tb / ab : null;
  return {
    pa,
    ab,
    h,
    tb,
    bb,
    hp,
    k: events.K,
    hr,
    ba,
    obp,
    slg,
    ops: obp !== null && slg !== null ? obp + slg : null,
    kRate: pa > 0 ? events.K / pa : null,
    bbRate: pa > 0 ? bb / pa : null,
  };
}

export function scaleRates(rates: Record<EventCode, number>, plates: number): EventCounts {
  const events = {} as EventCounts;
  for (const code of EVENT_CODES) {
    events[code] = Math.round((rates[code] ?? 0) * plates);
  }
  return events;
}
