import { CARD_PREFERENCE } from "@/lib/engine/preference";
import { slashFromEvents, type SlashLine } from "@/lib/engine/stats";
import { resolveCompiled, type CompiledMatchup } from "@/lib/engine/tables";
import {
  emptyEvents,
  EVENT_CODES,
  type EventCode,
  type EventCounts,
  type PaResolution,
} from "@/lib/engine/types";

export interface SimulationResult {
  plates: number;
  events: EventCounts;
  line: SlashLine;
  expected: Record<EventCode, number>;
  expectedLine: SlashLine;
  sample: PaResolution[];
}

export function rollFromUnit(unit: number, maxInclusive: number): number {
  if (unit < 0 || unit >= 1) {
    throw new Error(`Random unit must be in [0, 1), received ${unit}`);
  }
  return Math.min(maxInclusive, Math.floor(unit * (maxInclusive + 1)));
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exact event probabilities implied by the three dice tables. */
export function expectedEventRates(compiled: CompiledMatchup): Record<EventCode, number> {
  const rates = emptyEvents() as unknown as Record<EventCode, number>;
  for (const code of EVENT_CODES) rates[code] = 0;
  for (const countRange of compiled.countRanges) {
    const countShare = countRange.width / 1000;
    const pitcherPct = CARD_PREFERENCE[countRange.key];
    const shares: { winner: "pitcher" | "batter"; share: number }[] = [
      { winner: "pitcher", share: pitcherPct / 100 },
      { winner: "batter", share: (100 - pitcherPct) / 100 },
    ];
    for (const { winner, share } of shares) {
      const table = compiled.tables[countRange.key][winner];
      for (const eventRange of table.ranges) {
        rates[eventRange.key] += countShare * share * (eventRange.width / 1000);
      }
    }
  }
  return rates;
}

export function expectedSlashLine(compiled: CompiledMatchup, plates = 1000): SlashLine {
  const rates = expectedEventRates(compiled);
  const events = emptyEvents();
  for (const code of EVENT_CODES) events[code] = rates[code] * plates;
  return slashFromEvents(events, plates);
}

export function simulateMatchup(
  compiled: CompiledMatchup,
  plates: number,
  random: () => number = Math.random,
): SimulationResult {
  if (!Number.isInteger(plates) || plates <= 0) {
    throw new Error(`Plate appearances must be a positive integer, received ${plates}`);
  }
  const events = emptyEvents();
  const sample: PaResolution[] = [];
  for (let index = 0; index < plates; index += 1) {
    const roll1 = rollFromUnit(random(), 999);
    const roll2 = rollFromUnit(random(), 99);
    const roll3 = rollFromUnit(random(), 999);
    const resolution = resolveCompiled(compiled, roll1, roll2, roll3);
    events[resolution.event] += 1;
    if (sample.length < 12) sample.push(resolution);
  }
  const expected = expectedEventRates(compiled);
  return {
    plates,
    events,
    line: slashFromEvents(events, plates),
    expected,
    expectedLine: expectedSlashLine(compiled, plates),
    sample,
  };
}
