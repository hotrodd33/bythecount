import { describe, expect, it } from "vitest";
import { compileMatchup } from "@/lib/engine/tables";
import {
  blankFrequencies,
  blankSplits,
  finalizeCard,
  type EventCode,
  type PlayerCard,
} from "@/lib/engine/types";
import { applyRolls, initialPlayState, phaseOf, promptFor, undoPlay } from "@/lib/play/flow";

function card(role: PlayerCard["role"], code: EventCode): PlayerCard {
  const next: PlayerCard = {
    id: role,
    name: role,
    season: 2024,
    role,
    bats: "R",
    throws: "R",
    source: "statcast",
    paCount: 0,
    countFrequencies: blankFrequencies(),
    splits: blankSplits(),
    provenance: "test",
  };
  next.splits["0-0"].vsL[code] = 10;
  next.splits["0-0"].vsR[code] = 10;
  return finalizeCard(next);
}

describe("plate appearance flow", () => {
  const compiled = compileMatchup(card("pitcher", "K"), card("batter", "HR"));

  it("walks step by step and speaks the count, the card, and the outcome", () => {
    const first = applyRolls(initialPlayState, compiled, [12]);
    expect(phaseOf(first.state)).toBe("card");
    expect(first.speech).toBe("0-0 count, roll for card.");
    const second = applyRolls(first.state, compiled, [10]);
    expect(second.speech).toBe("Pitcher's card, roll for result.");
    const third = applyRolls(second.state, compiled, [400]);
    expect(third.state.current?.event).toBe("K");
    expect(third.speech).toBe("0-0, pitcher's card, Strikeout.");
    expect(third.state.log).toHaveLength(1);
  });

  it("undoes the last step before the plate appearance is finished", () => {
    const first = applyRolls(initialPlayState, compiled, [12]);
    const second = applyRolls(first.state, compiled, [10]);
    const undone = undoPlay(second.state, compiled);
    expect(phaseOf(undone.state)).toBe("card");
    expect(undone.state.roll2).toBeNull();
    expect(promptFor(undone.state, compiled)).toBe("0-0 count, roll for card.");
  });

  it("resolves a one-shot string of three rolls", () => {
    const state = { ...initialPlayState, mode: "oneshot" as const };
    const result = applyRolls(state, compiled, [12, 80, 10]);
    expect(result.state.current?.winner).toBe("batter");
    expect(result.state.current?.event).toBe("HR");
    expect(result.error).toBeNull();
  });
});
