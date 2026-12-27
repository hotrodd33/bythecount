import { describe, expect, it } from "vitest";
import { formatRoll, formatSpan } from "@/lib/engine/format";
import { batterStand, splitForBatterCard, splitForPitcherCard } from "@/lib/engine/hands";
import { hamiltonAllocate } from "@/lib/engine/hamilton";
import { advantageWindow, advantageWinner, CARD_PREFERENCE } from "@/lib/engine/preference";
import { coverageErrors, rangesFromWidths } from "@/lib/engine/ranges";
import { expectedEventRates, mulberry32, simulateMatchup } from "@/lib/engine/simulate";
import { compileMatchup, LEAGUE_COUNT_PRIOR, LEAGUE_EVENT_PRIOR, resolvePlateAppearance } from "@/lib/engine/tables";
import {
  blankFrequencies,
  blankSplits,
  COUNTS,
  EVENT_CODES,
  eventTotal,
  finalizeCard,
  type EventCode,
  type EventCounts,
  type PlayerCard,
} from "@/lib/engine/types";

function fill(events: EventCounts, code: EventCode, count: number): void {
  events[code] = count;
}

function makeCard(
  role: PlayerCard["role"],
  bats: PlayerCard["bats"],
  throws: PlayerCard["throws"],
  paint: (card: PlayerCard) => void,
): PlayerCard {
  const card: PlayerCard = {
    id: `${role}-${bats}-${throws}`,
    name: role === "pitcher" ? "Pitcher" : "Batter",
    season: 2024,
    role,
    bats,
    throws,
    source: "statcast",
    paCount: 0,
    countFrequencies: blankFrequencies(),
    splits: blankSplits(),
    provenance: "test",
  };
  paint(card);
  return finalizeCard(card);
}

describe("hamiltonAllocate", () => {
  it("sums to the target and keeps zero counts at width 0", () => {
    const widths = hamiltonAllocate([5, 0, 5], 10);
    expect(widths).toEqual([5, 0, 5]);
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(10);
  });

  it("gives equal remainders to earlier indexes instead of the last seat", () => {
    expect(hamiltonAllocate([1, 1, 1, 1], 10)).toEqual([3, 3, 2, 2]);
  });

  it("does not dump the remainder onto a trailing home run", () => {
    const counts = [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
    expect(hamiltonAllocate(counts, 10)).toEqual([8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
  });

  it("gives the extra seat to the later code when that remainder is larger", () => {
    expect(hamiltonAllocate([5, 1], 10)).toEqual([8, 2]);
    expect(hamiltonAllocate([1, 5], 10)).toEqual([2, 8]);
  });

  it("returns zeros when there is no sample", () => {
    expect(hamiltonAllocate([0, 0, 0], 1000)).toEqual([0, 0, 0]);
  });
});

describe("dice ranges", () => {
  it("covers 000–999 with no gaps, overlaps, or inverted ranges", () => {
    const raw = [1, 0, 2, 0, 4, 0, 8, 3, 1, 5, 1, 1, 7];
    const widths = hamiltonAllocate(raw, 1000);
    const ranges = rangesFromWidths(EVENT_CODES, widths, raw);
    expect(coverageErrors(ranges, 1000)).toEqual([]);
    expect(ranges.some((range) => range.end < range.start || range.width <= 0)).toBe(false);
    expect(ranges.find((range) => raw[EVENT_CODES.indexOf(range.key)] === 0)).toBeUndefined();
    const seen = new Set<number>();
    for (const range of ranges) {
      for (let roll = range.start; roll <= range.end; roll += 1) {
        expect(seen.has(roll)).toBe(false);
        seen.add(roll);
      }
    }
    expect(seen.size).toBe(1000);
  });
});

describe("card preference", () => {
  it("uses the published pitcher percentages and a two-digit roll", () => {
    for (const count of COUNTS) {
      const window = advantageWindow(count);
      expect(window.pitcherPct + window.batterPct).toBe(100);
      expect(window.pitcherPct).toBe(CARD_PREFERENCE[count]);
      expect(advantageWinner(count, 0)).toBe("pitcher");
      expect(advantageWinner(count, window.pitcherPct - 1)).toBe("pitcher");
      expect(advantageWinner(count, window.pitcherPct)).toBe("batter");
      expect(advantageWinner(count, 99)).toBe("batter");
      expect(formatRoll(window.pitcherEnd, 2)).toHaveLength(2);
      expect(formatSpan(window.batterStart, 99, 2)).toMatch(/^\d{2}–99$/);
    }
  });
});

describe("hands", () => {
  it("stands a switch hitter opposite the pitcher", () => {
    expect(batterStand("S", "R")).toBe("L");
    expect(batterStand("S", "L")).toBe("R");
    expect(splitForPitcherCard("S", "R")).toBe("L");
    expect(splitForPitcherCard("S", "L")).toBe("R");
    expect(splitForBatterCard("R")).toBe("R");
    expect(splitForBatterCard("L")).toBe("L");
    expect(splitForPitcherCard("L", "R")).toBe("L");
    expect(splitForPitcherCard("R", "L")).toBe("R");
  });
});

describe("resolvePlateAppearance", () => {
  const pitcher = makeCard("pitcher", "R", "R", (card) => {
    fill(card.splits["0-0"].vsL, "HR", 40);
    fill(card.splits["0-0"].vsR, "K", 40);
    fill(card.splits["3-0"].vsR, "GB", 20);
    fill(card.splits["3-0"].vsL, "GB", 0);
  });
  const switchHitter = makeCard("batter", "S", "R", (card) => {
    fill(card.splits["0-0"].vsL, "BB", 30);
    fill(card.splits["0-0"].vsR, "1B", 30);
    fill(card.splits["3-0"].vsL, "2B", 10);
    fill(card.splits["3-0"].vsR, "2B", 0);
  });

  it("uses the switch hitter's opposite side on the pitcher card and the pitcher hand on the batter card", () => {
    const compiled = compileMatchup(pitcher, switchHitter);
    expect(compiled.pitcherSide).toBe("L");
    expect(compiled.batterSide).toBe("R");
    const pitcherWin = resolvePlateAppearance(pitcher, switchHitter, 0, 0, 0);
    expect(pitcherWin.count).toBe("0-0");
    expect(pitcherWin.winner).toBe("pitcher");
    expect(pitcherWin.activeSide).toBe("L");
    expect(pitcherWin.event).toBe("HR");
    expect(pitcherWin.fallback).toBe("exact");

    const batterWin = resolvePlateAppearance(pitcher, switchHitter, 0, 52, 500);
    expect(batterWin.winner).toBe("batter");
    expect(batterWin.activeSide).toBe("R");
    expect(batterWin.event).toBe("1B");
  });

  it("flips both cards when the same switch hitter faces a left-handed pitcher", () => {
    const lefty = makeCard("pitcher", "L", "L", (card) => {
      fill(card.splits["0-0"].vsL, "HR", 10);
      fill(card.splits["0-0"].vsR, "K", 10);
    });
    const resolution = resolvePlateAppearance(lefty, switchHitter, 0, 0, 0);
    expect(resolution.stand).toBe("R");
    expect(resolution.activeSide).toBe("R");
    expect(resolution.event).toBe("K");
    const batterCard = resolvePlateAppearance(lefty, switchHitter, 0, 80, 0);
    expect(batterCard.winner).toBe("batter");
    expect(batterCard.activeSide).toBe("L");
    expect(batterCard.event).toBe("BB");
  });

  it("falls back to the overall count when that handedness split is empty", () => {
    const leftyBatter = makeCard("batter", "L", "R", (card) => {
      fill(card.splits["3-0"].vsL, "HR", 12);
      fill(card.splits["3-0"].vsR, "HR", 12);
    });
    const resolution = resolvePlateAppearance(pitcher, leftyBatter, 800, 0, 0);
    expect(resolution.count).toBe("3-0");
    expect(resolution.winner).toBe("pitcher");
    expect(resolution.activeSide).toBe("L");
    expect(resolution.fallback).toBe("count-overall");
    expect(resolution.event).toBe("GB");
    expect(resolution.fallbackNote).toMatch(/overall 3-0/);
  });

  it("falls back to the other card when the winning card has no sample in the count", () => {
    const emptyAtCount = makeCard("batter", "R", "R", (card) => {
      fill(card.splits["0-0"].vsL, "HR", 15);
      fill(card.splits["0-0"].vsR, "HR", 15);
    });
    const resolution = resolvePlateAppearance(pitcher, emptyAtCount, 800, 50, 0);
    expect(resolution.count).toBe("3-0");
    expect(resolution.winner).toBe("batter");
    expect(resolution.fallback).toBe("other-card");
    expect(resolution.event).toBe("GB");
    expect(resolution.fallbackNote).toMatch(/batter card/);
  });

  it("uses a league prior when both cards are empty and still covers every roll", () => {
    const emptyPitcher = makeCard("pitcher", "R", "R", () => undefined);
    const emptyBatter = makeCard("batter", "R", "R", () => undefined);
    const compiled = compileMatchup(emptyPitcher, emptyBatter);
    expect(compiled.countUsedPrior).toBe(true);
    expect(coverageErrors(compiled.countRanges, 1000)).toEqual([]);
    for (const count of COUNTS) {
      expect(compiled.tables[count].pitcher.fallback).toBe("league-prior");
      expect(coverageErrors(compiled.tables[count].pitcher.ranges, 1000)).toEqual([]);
      expect(coverageErrors(compiled.tables[count].batter.ranges, 1000)).toEqual([]);
    }
    const resolution = resolvePlateAppearance(emptyPitcher, emptyBatter, 999, 99, 999);
    expect(EVENT_CODES).toContain(resolution.event);
    expect(eventTotal(LEAGUE_EVENT_PRIOR)).toBe(1000);
    expect(COUNTS.reduce((sum, count) => sum + LEAGUE_COUNT_PRIOR[count], 0)).toBe(1000);
  });

  it("builds every shipped count into a gap-free 000–999 table", () => {
    const compiled = compileMatchup(pitcher, switchHitter);
    expect(coverageErrors(compiled.countRanges, 1000)).toEqual([]);
    for (const count of COUNTS) {
      for (const winner of ["pitcher", "batter"] as const) {
        expect(coverageErrors(compiled.tables[count][winner].ranges, 1000)).toEqual([]);
      }
    }
  });
});

describe("simulation", () => {
  it("matches the exact dice probabilities on a one-count card", () => {
    const pitcher = makeCard("pitcher", "R", "R", (card) => {
      fill(card.splits["0-0"].vsL, "K", 50);
      fill(card.splits["0-0"].vsR, "K", 50);
    });
    const batter = makeCard("batter", "R", "R", (card) => {
      fill(card.splits["0-0"].vsL, "HR", 50);
      fill(card.splits["0-0"].vsR, "HR", 50);
    });
    const compiled = compileMatchup(pitcher, batter);
    const rates = expectedEventRates(compiled);
    const sum = EVENT_CODES.reduce((total, code) => total + rates[code], 0);
    expect(sum).toBeCloseTo(1, 8);
    expect(rates.K).toBeCloseTo(0.52, 8);
    expect(rates.HR).toBeCloseTo(0.48, 8);

    const simulated = simulateMatchup(compiled, 4000, mulberry32(42));
    expect(EVENT_CODES.reduce((total, code) => total + simulated.events[code], 0)).toBe(4000);
    expect(Math.abs(simulated.events.K / 4000 - 0.52)).toBeLessThan(0.03);
    expect(Math.abs(simulated.events.HR / 4000 - 0.48)).toBeLessThan(0.03);
    expect(simulated.line.pa).toBe(4000);
  });
});

describe("formatting", () => {
  it("pads roll 2 to two digits and rolls 1 and 3 to three", () => {
    expect(formatRoll(5, 2)).toBe("05");
    expect(formatRoll(5, 3)).toBe("005");
    expect(formatSpan(0, 51, 2)).toBe("00–51");
  });
});
