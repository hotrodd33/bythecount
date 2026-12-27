import type { CardWinner, Count } from "@/lib/engine/types";

/**
 * Pitcher win threshold on a 00–99 roll.
 * Pitcher wins `00` through `pitcherPct - 1`. Batter wins `pitcherPct` through `99`.
 */
export const CARD_PREFERENCE: Record<Count, number> = {
  "0-0": 52,
  "0-1": 65,
  "0-2": 85,
  "1-0": 45,
  "1-1": 55,
  "1-2": 78,
  "2-0": 35,
  "2-1": 42,
  "2-2": 60,
  "3-0": 20,
  "3-1": 30,
  "3-2": 48,
};

export interface AdvantageWindow {
  count: Count;
  pitcherPct: number;
  batterPct: number;
  pitcherStart: number;
  pitcherEnd: number;
  batterStart: number;
  batterEnd: number;
}

export function advantageWindow(count: Count): AdvantageWindow {
  const pitcherPct = CARD_PREFERENCE[count];
  const batterPct = 100 - pitcherPct;
  return {
    count,
    pitcherPct,
    batterPct,
    pitcherStart: 0,
    pitcherEnd: pitcherPct - 1,
    batterStart: pitcherPct,
    batterEnd: 99,
  };
}

export function advantageWinner(count: Count, roll2: number): CardWinner {
  if (!Number.isInteger(roll2) || roll2 < 0 || roll2 > 99) {
    throw new Error(`Roll 2 must be an integer from 0 to 99, received ${roll2}`);
  }
  return roll2 < CARD_PREFERENCE[count] ? "pitcher" : "batter";
}
