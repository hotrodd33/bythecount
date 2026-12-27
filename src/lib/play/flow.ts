import { advantageWinner } from "@/lib/engine/preference";
import { eventSpeech, peekCount, resolveCompiled, type CompiledMatchup } from "@/lib/engine/tables";
import { EVENT_LABELS, type PaResolution } from "@/lib/engine/types";
import { assertNever } from "@/lib/engine/types";

export type PlayMode = "oneshot" | "step";

export interface PlayState {
  mode: PlayMode;
  roll1: number | null;
  roll2: number | null;
  roll3: number | null;
  current: PaResolution | null;
  log: PaResolution[];
}

export interface FlowResult {
  state: PlayState;
  speech: string;
  error: string | null;
}

export const initialPlayState: PlayState = {
  mode: "step",
  roll1: null,
  roll2: null,
  roll3: null,
  current: null,
  log: [],
};

export type PlayPhase = "count" | "card" | "result" | "done";

export function phaseOf(state: PlayState): PlayPhase {
  if (state.roll1 === null) return "count";
  if (state.roll2 === null) return "card";
  if (state.roll3 === null) return "result";
  return "done";
}

function withLog(state: PlayState, resolution: PaResolution): PlayState {
  return {
    ...state,
    roll1: resolution.roll1,
    roll2: resolution.roll2,
    roll3: resolution.roll3,
    current: resolution,
    log: [...state.log, resolution].slice(-100),
  };
}

export function promptFor(state: PlayState, compiled: CompiledMatchup | null): string {
  if (!compiled) return "Choose a pitcher and a batter.";
  const phase = phaseOf(state);
  if (state.mode === "oneshot" || phase === "count" || phase === "done" || state.roll1 === null) {
    return state.mode === "oneshot" ? "Say all three rolls, like 412, 68, 805." : "Roll the count die.";
  }
  const count = peekCount(compiled, state.roll1);
  if (phase === "card") return `${count.key} count, roll for card.`;
  if (phase === "result" && state.roll2 !== null) {
    const winner = advantageWinner(count.key, state.roll2);
    return winner === "pitcher" ? "Pitcher's card, roll for result." : "Batter's card, roll for result.";
  }
  if (state.current) return eventSpeech(state.current.event);
  return "Roll for a result.";
}

export function outcomeSpeech(resolution: PaResolution): string {
  const card = resolution.winner === "pitcher" ? "pitcher's card" : "batter's card";
  return `${resolution.count}, ${card}, ${EVENT_LABELS[resolution.event]}.`;
}

function fail(state: PlayState, message: string): FlowResult {
  return { state, speech: "Say that again.", error: message };
}

export function applyRolls(state: PlayState, compiled: CompiledMatchup, rolls: number[]): FlowResult {
  if (state.mode === "oneshot") {
    if (rolls.length !== 3) return fail(state, "Say all three rolls, like 412, 68, 805.");
    const [roll1, roll2, roll3] = rolls;
    if (roll1 === undefined || roll2 === undefined || roll3 === undefined) {
      return fail(state, "Say all three rolls, like 412, 68, 805.");
    }
    try {
      const resolution = resolveCompiled(compiled, roll1, roll2, roll3);
      const next = withLog(state, resolution);
      return { state: next, speech: outcomeSpeech(resolution), error: null };
    } catch (error) {
      return fail(state, error instanceof Error ? error.message : "Those rolls are outside the dice.");
    }
  }

  const roll = rolls[0];
  if (rolls.length !== 1 || roll === undefined) {
    return fail(state, "Say just this roll, or switch mode for all three.");
  }
  const phase = phaseOf(state);
  try {
    if (phase === "done") {
      const next: PlayState = { ...state, roll1: roll, roll2: null, roll3: null, current: null };
      peekCount(compiled, roll);
      return { state: next, speech: promptFor(next, compiled), error: null };
    }
    if (phase === "count") {
      const next: PlayState = { ...state, roll1: roll, current: null };
      peekCount(compiled, roll);
      return { state: next, speech: promptFor(next, compiled), error: null };
    }
    if (phase === "card" && state.roll1 !== null) {
      const count = peekCount(compiled, state.roll1);
      advantageWinner(count.key, roll);
      const next: PlayState = { ...state, roll2: roll };
      return { state: next, speech: promptFor(next, compiled), error: null };
    }
    if (phase === "result" && state.roll1 !== null && state.roll2 !== null) {
      const resolution = resolveCompiled(compiled, state.roll1, state.roll2, roll);
      const next = withLog(state, resolution);
      return { state: next, speech: outcomeSpeech(resolution), error: null };
    }
  } catch (error) {
    return fail(state, error instanceof Error ? error.message : "That roll is outside the dice.");
  }
  return fail(state, "That roll doesn't fit this step.");
}

export function undoPlay(state: PlayState, compiled: CompiledMatchup | null): FlowResult {
  const phase = phaseOf(state);
  if (state.mode === "step" && phase === "card") {
    const next: PlayState = { ...state, roll1: null, current: null };
    return { state: next, speech: promptFor(next, compiled), error: null };
  }
  if (state.mode === "step" && phase === "result") {
    const next: PlayState = { ...state, roll2: null };
    return { state: next, speech: promptFor(next, compiled), error: null };
  }
  if (state.log.length === 0) {
    const next: PlayState = { ...state, roll1: null, roll2: null, roll3: null, current: null };
    return { state: next, speech: "Board cleared.", error: null };
  }
  const log = state.log.slice(0, -1);
  const current = log[log.length - 1] ?? null;
  const next: PlayState = {
    ...state,
    log,
    current,
    roll1: current?.roll1 ?? null,
    roll2: current?.roll2 ?? null,
    roll3: current?.roll3 ?? null,
  };
  return {
    state: next,
    speech: current ? outcomeSpeech(current) : "Board cleared.",
    error: null,
  };
}

export function resetPlay(state: PlayState, compiled: CompiledMatchup | null): FlowResult {
  const next: PlayState = { ...state, roll1: null, roll2: null, roll3: null, current: null };
  return { state: next, speech: promptFor(next, compiled), error: null };
}

export function switchPlayMode(state: PlayState, compiled: CompiledMatchup | null): FlowResult {
  const next: PlayState = {
    ...state,
    mode: state.mode === "step" ? "oneshot" : "step",
    roll1: null,
    roll2: null,
    roll3: null,
    current: null,
  };
  const speech = next.mode === "step" ? "Step by step." : "One shot.";
  void compiled;
  return { state: next, speech, error: null };
}

export function randomRolls(mode: PlayMode, phase: PlayPhase, randomInt: (max: number) => number): number[] {
  if (mode === "oneshot" || phase === "done") {
    if (mode === "oneshot") return [randomInt(999), randomInt(99), randomInt(999)];
  }
  if (phase === "card") return [randomInt(99)];
  return [randomInt(999)];
}

export function speechForCommand(command: "undo" | "repeat" | "reset" | "roll" | "switch"): string {
  switch (command) {
    case "undo":
    case "repeat":
    case "reset":
    case "roll":
    case "switch":
      return command;
    default: {
      const unreachable: never = command;
      return assertNever(unreachable);
    }
  }
}
