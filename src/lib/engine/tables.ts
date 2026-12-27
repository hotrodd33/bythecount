import { splitForBatterCard, splitForPitcherCard } from "@/lib/engine/hands";
import { hamiltonAllocate } from "@/lib/engine/hamilton";
import { advantageWinner, CARD_PREFERENCE } from "@/lib/engine/preference";
import { assertCoverage, findRange, rangesFromWidths } from "@/lib/engine/ranges";
import {
  addEvents,
  COUNTS,
  EVENT_CODES,
  EVENT_LABELS,
  eventTotal,
  eventsToArray,
  type CardWinner,
  type Count,
  type DiceRange,
  type EventCode,
  type EventCounts,
  type EventTable,
  type FallbackKind,
  type PaResolution,
  type PlayerCard,
  type Side,
} from "@/lib/engine/types";

/** Used only when a selected count has no sample on either card. Sums to 1,000. */
export const LEAGUE_EVENT_PRIOR: EventCounts = {
  K: 220,
  HGB: 20,
  GB: 180,
  POP: 30,
  FLY: 140,
  LINE: 70,
  E: 15,
  BB: 80,
  HP: 12,
  "1B": 145,
  "2B": 45,
  "3B": 5,
  HR: 38,
};

/** Used only when the pitcher card has no terminal plate appearances. Sums to 1,000. */
export const LEAGUE_COUNT_PRIOR: Record<Count, number> = {
  "0-0": 90,
  "0-1": 110,
  "0-2": 80,
  "1-0": 70,
  "1-1": 120,
  "1-2": 140,
  "2-0": 30,
  "2-1": 70,
  "2-2": 150,
  "3-0": 20,
  "3-1": 40,
  "3-2": 80,
};

export interface CompiledMatchup {
  pitcher: PlayerCard;
  batter: PlayerCard;
  countRanges: DiceRange<Count>[];
  countUsedPrior: boolean;
  tables: Record<Count, Record<CardWinner, EventTable>>;
  pitcherSide: Side;
  batterSide: Side;
  stand: Side;
}

function tableFromEvents(events: EventCounts, fallback: FallbackKind, note: string | null): EventTable {
  const pa = eventTotal(events);
  if (pa <= 0) throw new Error("Cannot build a dice table from zero plate appearances");
  const widths = hamiltonAllocate(eventsToArray(events), 1000);
  const ranges = rangesFromWidths(EVENT_CODES, widths, eventsToArray(events));
  assertCoverage(ranges, 1000);
  return { events, ranges, fallback, note, pa };
}

function splitEvents(card: PlayerCard, count: Count, side: Side): EventCounts {
  return side === "L" ? card.splits[count].vsL : card.splits[count].vsR;
}

function fallbackNote(
  kind: FallbackKind,
  count: Count,
  winner: CardWinner,
  side: Side,
): string | null {
  const winnerName = winner === "pitcher" ? "pitcher" : "batter";
  const otherName = winner === "pitcher" ? "batter" : "pitcher";
  const sideName = winner === "pitcher" ? (side === "L" ? "vs LHB" : "vs RHB") : side === "L" ? "vs LHP" : "vs RHP";
  switch (kind) {
    case "exact":
      return null;
    case "count-overall":
      return `No ${sideName} sample in a ${count} count. Using this ${winnerName}'s overall ${count} results.`;
    case "other-card":
      return `No ${count} ${sideName} sample on the ${winnerName} card. Using the ${otherName} card.`;
    case "other-card-overall":
      return `No ${count} sample on the ${winnerName} card. Using the ${otherName} card's overall ${count} results.`;
    case "league-prior":
      return `Neither card has ${count} results. Using a league-average outcome table so the roll still resolves.`;
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

export function eventTableFor(
  primary: PlayerCard,
  other: PlayerCard,
  count: Count,
  primarySide: Side,
  otherSide: Side,
  winner: CardWinner,
): EventTable {
  const exact = splitEvents(primary, count, primarySide);
  if (eventTotal(exact) > 0) {
    return tableFromEvents(exact, "exact", null);
  }

  const overall = addEvents(primary.splits[count].vsL, primary.splits[count].vsR);
  if (eventTotal(overall) > 0) {
    return tableFromEvents(overall, "count-overall", fallbackNote("count-overall", count, winner, primarySide));
  }

  const otherExact = splitEvents(other, count, otherSide);
  if (eventTotal(otherExact) > 0) {
    return tableFromEvents(otherExact, "other-card", fallbackNote("other-card", count, winner, primarySide));
  }

  const otherOverall = addEvents(other.splits[count].vsL, other.splits[count].vsR);
  if (eventTotal(otherOverall) > 0) {
    return tableFromEvents(
      otherOverall,
      "other-card-overall",
      fallbackNote("other-card-overall", count, winner, primarySide),
    );
  }

  return tableFromEvents(LEAGUE_EVENT_PRIOR, "league-prior", fallbackNote("league-prior", count, winner, primarySide));
}

function countTable(pitcher: PlayerCard): { ranges: DiceRange<Count>[]; usedPrior: boolean } {
  const raw = COUNTS.map((count) => pitcher.countFrequencies[count]);
  const total = raw.reduce((sum, count) => sum + count, 0);
  const usedPrior = total === 0;
  const source = usedPrior ? COUNTS.map((count) => LEAGUE_COUNT_PRIOR[count]) : raw;
  const widths = hamiltonAllocate(source, 1000);
  const ranges = rangesFromWidths(COUNTS, widths, source);
  assertCoverage(ranges, 1000);
  return { ranges, usedPrior };
}

export function compileMatchup(pitcher: PlayerCard, batter: PlayerCard): CompiledMatchup {
  if (pitcher.role !== "pitcher") throw new Error(`${pitcher.name} is not a pitcher card`);
  if (batter.role !== "batter") throw new Error(`${batter.name} is not a batter card`);
  const { ranges, usedPrior } = countTable(pitcher);
  const pitcherSide = splitForPitcherCard(batter.bats, pitcher.throws);
  const batterSide = splitForBatterCard(pitcher.throws);
  const tables = {} as Record<Count, Record<CardWinner, EventTable>>;
  for (const count of COUNTS) {
    tables[count] = {
      pitcher: eventTableFor(pitcher, batter, count, pitcherSide, batterSide, "pitcher"),
      batter: eventTableFor(batter, pitcher, count, batterSide, pitcherSide, "batter"),
    };
  }
  return {
    pitcher,
    batter,
    countRanges: ranges,
    countUsedPrior: usedPrior,
    tables,
    pitcherSide,
    batterSide,
    stand: pitcherSide,
  };
}

export function rawColumn(card: PlayerCard, count: Count, side: Side): EventCounts {
  return splitEvents(card, count, side);
}

export function peekCount(compiled: CompiledMatchup, roll1: number): DiceRange<Count> {
  assertRoll(roll1, 999, "Roll 1");
  return findRange(compiled.countRanges, roll1);
}

export function peekWinner(count: Count, roll2: number): CardWinner {
  return advantageWinner(count, roll2);
}

export function modalCount(compiled: CompiledMatchup): Count {
  let best: DiceRange<Count> = compiled.countRanges[0]!;
  for (const range of compiled.countRanges) {
    if (range.width > best.width) best = range;
  }
  return best.key;
}

function assertRoll(roll: number, max: number, label: string): void {
  if (!Number.isInteger(roll) || roll < 0 || roll > max) {
    throw new Error(`${label} must be an integer from 0 to ${max}, received ${roll}`);
  }
}

export function resolveCompiled(
  compiled: CompiledMatchup,
  roll1: number,
  roll2: number,
  roll3: number,
): PaResolution {
  assertRoll(roll1, 999, "Roll 1");
  assertRoll(roll2, 99, "Roll 2");
  assertRoll(roll3, 999, "Roll 3");
  const countRange = findRange(compiled.countRanges, roll1);
  const winner = advantageWinner(countRange.key, roll2);
  const table = compiled.tables[countRange.key][winner];
  const eventRange = findRange(table.ranges, roll3);
  return {
    roll1,
    roll2,
    roll3,
    count: countRange.key,
    countStart: countRange.start,
    countEnd: countRange.end,
    countUsedPrior: compiled.countUsedPrior,
    winner,
    pitcherPct: CARD_PREFERENCE[countRange.key],
    pitcherSide: compiled.pitcherSide,
    batterSide: compiled.batterSide,
    activeSide: winner === "pitcher" ? compiled.pitcherSide : compiled.batterSide,
    stand: compiled.stand,
    event: eventRange.key,
    eventStart: eventRange.start,
    eventEnd: eventRange.end,
    fallback: table.fallback,
    fallbackNote: table.note,
  };
}

export function resolvePlateAppearance(
  pitcher: PlayerCard,
  batter: PlayerCard,
  roll1: number,
  roll2: number,
  roll3: number,
): PaResolution {
  return resolveCompiled(compileMatchup(pitcher, batter), roll1, roll2, roll3);
}

export function eventSpeech(event: EventCode): string {
  return `${EVENT_LABELS[event]}.`;
}
