export const COUNTS = [
  "0-0",
  "0-1",
  "0-2",
  "1-0",
  "1-1",
  "1-2",
  "2-0",
  "2-1",
  "2-2",
  "3-0",
  "3-1",
  "3-2",
] as const;

export type Count = (typeof COUNTS)[number];

/** Canonical event order. Remainder seats never prefer a later code on a tie. */
export const EVENT_CODES = [
  "K",
  "HGB",
  "GB",
  "POP",
  "FLY",
  "LINE",
  "E",
  "BB",
  "HP",
  "1B",
  "2B",
  "3B",
  "HR",
] as const;

export type EventCode = (typeof EVENT_CODES)[number];

export type Hand = "L" | "R" | "S";
export type ThrowHand = "L" | "R";
export type Side = "L" | "R";
export type Role = "batter" | "pitcher";
export type DataSource = "statcast" | "retrosheet";
export type CardWinner = "pitcher" | "batter";

export type EventCounts = Record<EventCode, number>;

export interface CountSplit {
  vsL: EventCounts;
  vsR: EventCounts;
}

export interface PlayerCard {
  id: string;
  mlbId?: number;
  retroId?: string;
  name: string;
  season: number;
  role: Role;
  bats: Hand;
  throws: ThrowHand;
  source: DataSource;
  paCount: number;
  team?: string;
  /** Terminal plate-appearance counts, both hands combined. */
  countFrequencies: Record<Count, number>;
  /** Event counts for each terminal count, split by opponent hand. */
  splits: Record<Count, CountSplit>;
  provenance: string;
}

export interface DiceRange<T extends string = string> {
  key: T;
  start: number;
  end: number;
  width: number;
  raw: number;
}

export type FallbackKind =
  | "exact"
  | "count-overall"
  | "other-card"
  | "other-card-overall"
  | "league-prior";

export interface EventTable {
  events: EventCounts;
  ranges: DiceRange<EventCode>[];
  fallback: FallbackKind;
  note: string | null;
  pa: number;
}

export interface PaResolution {
  roll1: number;
  roll2: number;
  roll3: number;
  count: Count;
  countStart: number;
  countEnd: number;
  countUsedPrior: boolean;
  winner: CardWinner;
  pitcherPct: number;
  /** Column on the pitcher card (batter's standing side). */
  pitcherSide: Side;
  /** Column on the batter card (pitcher's throwing hand). */
  batterSide: Side;
  /** Column on the winning card. */
  activeSide: Side;
  /** Side the batter stands on, after the switch-hitter rule. */
  stand: Side;
  event: EventCode;
  eventStart: number;
  eventEnd: number;
  fallback: FallbackKind;
  fallbackNote: string | null;
}

export const EVENT_LABELS: Record<EventCode, string> = {
  K: "Strikeout",
  HGB: "Double play",
  GB: "Ground ball out",
  POP: "Popup out",
  FLY: "Fly ball out",
  LINE: "Line drive out",
  E: "Reached on error",
  BB: "Walk",
  HP: "Hit by pitch",
  "1B": "Single",
  "2B": "Double",
  "3B": "Triple",
  HR: "Home run",
};

export function assertNever(value: never, message = "Unexpected value"): never {
  throw new Error(`${message}: ${String(value)}`);
}

export function emptyEvents(): EventCounts {
  return {
    K: 0,
    HGB: 0,
    GB: 0,
    POP: 0,
    FLY: 0,
    LINE: 0,
    E: 0,
    BB: 0,
    HP: 0,
    "1B": 0,
    "2B": 0,
    "3B": 0,
    HR: 0,
  };
}

export function eventTotal(events: EventCounts): number {
  let total = 0;
  for (const code of EVENT_CODES) total += events[code];
  return total;
}

export function addEvents(left: EventCounts, right: EventCounts): EventCounts {
  const sum = emptyEvents();
  for (const code of EVENT_CODES) sum[code] = left[code] + right[code];
  return sum;
}

export function blankFrequencies(): Record<Count, number> {
  const frequencies = {} as Record<Count, number>;
  for (const count of COUNTS) frequencies[count] = 0;
  return frequencies;
}

export function blankSplits(): Record<Count, CountSplit> {
  const splits = {} as Record<Count, CountSplit>;
  for (const count of COUNTS) {
    splits[count] = { vsL: emptyEvents(), vsR: emptyEvents() };
  }
  return splits;
}

export function isCount(value: string): value is Count {
  return (COUNTS as readonly string[]).includes(value);
}

export function isEventCode(value: string): value is EventCode {
  return (EVENT_CODES as readonly string[]).includes(value);
}

export function isSide(value: string): value is Side {
  return value === "L" || value === "R";
}

export function countFromBallsStrikes(balls: number, strikes: number): Count | null {
  if (!Number.isInteger(balls) || !Number.isInteger(strikes)) return null;
  if (balls < 0 || balls > 3 || strikes < 0 || strikes > 2) return null;
  const count = `${balls}-${strikes}`;
  return isCount(count) ? count : null;
}

/** Recompute count frequencies and paCount from the split tables. */
export function finalizeCard(card: PlayerCard): PlayerCard {
  const countFrequencies = blankFrequencies();
  let paCount = 0;
  for (const count of COUNTS) {
    const pa = eventTotal(card.splits[count].vsL) + eventTotal(card.splits[count].vsR);
    countFrequencies[count] = pa;
    paCount += pa;
  }
  return { ...card, countFrequencies, paCount };
}

export function eventsToArray(events: EventCounts): number[] {
  return EVENT_CODES.map((code) => events[code]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readEvents(value: unknown, label: string): EventCounts {
  if (!isRecord(value)) throw new Error(`${label} is not an event table`);
  const events = emptyEvents();
  for (const code of EVENT_CODES) {
    const raw = value[code];
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0) {
      throw new Error(`${label}.${code} must be a non-negative integer`);
    }
    events[code] = raw;
  }
  return events;
}

export function parsePlayerCard(value: unknown): PlayerCard {
  if (!isRecord(value)) throw new Error("Card is not an object");
  const id = value.id;
  const name = value.name;
  const season = value.season;
  const role = value.role;
  const bats = value.bats;
  const throws = value.throws;
  const source = value.source;
  const provenance = value.provenance;
  if (typeof id !== "string" || id.length === 0) throw new Error("Card id is missing");
  if (typeof name !== "string" || name.length === 0) throw new Error("Card name is missing");
  if (typeof season !== "number" || !Number.isInteger(season)) throw new Error("Card season is missing");
  if (role !== "batter" && role !== "pitcher") throw new Error("Card role is invalid");
  if (bats !== "L" && bats !== "R" && bats !== "S") throw new Error("Card bats is invalid");
  if (throws !== "L" && throws !== "R") throw new Error("Card throws is invalid");
  if (source !== "statcast" && source !== "retrosheet") throw new Error("Card source is invalid");
  if (typeof provenance !== "string") throw new Error("Card provenance is missing");

  const splitsInput = value.splits;
  const frequencyInput = value.countFrequencies;
  if (!isRecord(splitsInput) || !isRecord(frequencyInput)) {
    throw new Error("Card splits are missing");
  }

  const splits = blankSplits();
  const countFrequencies = blankFrequencies();
  for (const count of COUNTS) {
    const slice = splitsInput[count];
    if (!isRecord(slice)) throw new Error(`Card is missing count ${count}`);
    splits[count] = {
      vsL: readEvents(slice.vsL, `${count}.vsL`),
      vsR: readEvents(slice.vsR, `${count}.vsR`),
    };
    const frequency = frequencyInput[count];
    if (typeof frequency !== "number" || !Number.isInteger(frequency) || frequency < 0) {
      throw new Error(`Card frequency for ${count} is invalid`);
    }
    countFrequencies[count] = frequency;
  }

  const paCount = value.paCount;
  if (typeof paCount !== "number" || !Number.isInteger(paCount) || paCount < 0) {
    throw new Error("Card paCount is invalid");
  }

  const card: PlayerCard = {
    id,
    name,
    season,
    role,
    bats,
    throws,
    source,
    paCount,
    countFrequencies,
    splits,
    provenance,
  };
  if (typeof value.mlbId === "number") card.mlbId = value.mlbId;
  if (typeof value.retroId === "string") card.retroId = value.retroId;
  if (typeof value.team === "string" && value.team.length > 0) card.team = value.team;
  return card;
}
