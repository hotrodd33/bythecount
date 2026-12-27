import { describe, expect, it } from "vitest";
import { PRESETS } from "@/lib/data/presets";
import { SAMPLE_CARDS } from "@/lib/data/sample";
import { coverageErrors } from "@/lib/engine/ranges";
import { hamiltonAllocate } from "@/lib/engine/hamilton";
import { rangesFromWidths } from "@/lib/engine/ranges";
import { compileMatchup } from "@/lib/engine/tables";
import { COUNTS, EVENT_CODES, eventTotal, eventsToArray } from "@/lib/engine/types";

describe("shipped sample cards", () => {
  it("includes both eras and the preset matchups", () => {
    expect(SAMPLE_CARDS.some((card) => card.source === "statcast")).toBe(true);
    expect(SAMPLE_CARDS.some((card) => card.source === "retrosheet")).toBe(true);
    for (const preset of PRESETS) {
      expect(SAMPLE_CARDS.some((card) => card.id === preset.pitcherId && card.role === "pitcher")).toBe(true);
      expect(SAMPLE_CARDS.some((card) => card.id === preset.batterId && card.role === "batter")).toBe(true);
    }
    const ramirez = SAMPLE_CARDS.find((card) => card.name.includes("Ramírez"));
    const skubal = SAMPLE_CARDS.find((card) => card.name === "Tarik Skubal");
    expect(ramirez?.bats).toBe("S");
    expect(skubal?.throws).toBe("L");
  });

  it("keeps frequencies, strikeout counts, and 000–999 tables exact", () => {
    for (const card of SAMPLE_CARDS) {
      let plates = 0;
      for (const count of COUNTS) {
        const left = eventTotal(card.splits[count].vsL);
        const right = eventTotal(card.splits[count].vsR);
        expect(card.countFrequencies[count]).toBe(left + right);
        plates += left + right;
        for (const side of [card.splits[count].vsL, card.splits[count].vsR]) {
          if (eventTotal(side) === 0) continue;
          const widths = hamiltonAllocate(eventsToArray(side), 1000);
          const ranges = rangesFromWidths(EVENT_CODES, widths, eventsToArray(side));
          expect(coverageErrors(ranges, 1000)).toEqual([]);
        }
        const strikeouts = card.splits[count].vsL.K + card.splits[count].vsR.K;
        if (!count.endsWith("-2")) expect(strikeouts).toBe(0);
      }
      expect(card.paCount).toBe(plates);
      expect(plates).toBeGreaterThan(200);
    }
  });

  it("compiles every preset without gaps", () => {
    for (const preset of PRESETS) {
      const pitcher = SAMPLE_CARDS.find((card) => card.id === preset.pitcherId);
      const batter = SAMPLE_CARDS.find((card) => card.id === preset.batterId);
      if (!pitcher || !batter) throw new Error(preset.id);
      const compiled = compileMatchup(pitcher, batter);
      expect(coverageErrors(compiled.countRanges, 1000)).toEqual([]);
      for (const count of COUNTS) {
        expect(coverageErrors(compiled.tables[count].pitcher.ranges, 1000)).toEqual([]);
        expect(coverageErrors(compiled.tables[count].batter.ranges, 1000)).toEqual([]);
      }
    }
  });
});
