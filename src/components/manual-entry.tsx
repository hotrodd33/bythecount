"use client";

import { useRef, useState, type FormEvent } from "react";
import type { PlayMode, PlayPhase } from "@/lib/play/flow";

interface ManualEntryProps {
  mode: PlayMode;
  phase: PlayPhase;
  onRolls: (rolls: number[]) => void;
  onRollForMe: () => void;
}

type Slot = "r1" | "r2" | "r3";

export function ManualEntry({ mode, phase, onRolls, onRollForMe }: ManualEntryProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [stepDraft, setStepDraft] = useState("");
  const [slots, setSlots] = useState({ r1: "", r2: "", r3: "" });
  const [slot, setSlot] = useState<Slot>("r1");
  const [error, setError] = useState<string | null>(null);
  const expecting = phase === "card" ? "card" : phase === "result" ? "result" : "count";
  const stepLimit = expecting === "card" ? 2 : 3;

  function pushDigit(digit: string) {
    setError(null);
    if (mode === "step") {
      setStepDraft((current) => (current + digit).slice(0, stepLimit));
      return;
    }
    const limit = slot === "r2" ? 2 : 3;
    setSlots((current) => ({ ...current, [slot]: (current[slot] + digit).slice(0, limit) }));
  }

  function backspace() {
    if (mode === "step") {
      setStepDraft((current) => current.slice(0, -1));
      return;
    }
    setSlots((current) => ({ ...current, [slot]: current[slot].slice(0, -1) }));
  }

  function clearDraft() {
    setError(null);
    if (mode === "step") setStepDraft("");
    else setSlots({ r1: "", r2: "", r3: "" });
  }

  function parseField(value: string, max: number, label: string): number | null {
    if (!/^\d+$/.test(value)) {
      setError(`Enter ${label} as digits.`);
      return null;
    }
    const roll = Number(value);
    if (roll > max) {
      setError(`${label} has to be ${String(0).padStart(max === 99 ? 2 : 3, "0")}–${max}.`);
      return null;
    }
    return roll;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "step") {
      const roll = parseField(stepDraft, stepLimit === 2 ? 99 : 999, expecting === "card" ? "the card roll" : "the roll");
      if (roll === null) return;
      setStepDraft("");
      setError(null);
      onRolls([roll]);
      return;
    }
    const roll1 = parseField(slots.r1, 999, "Roll 1");
    const roll2 = parseField(slots.r2, 99, "Roll 2");
    const roll3 = parseField(slots.r3, 999, "Roll 3");
    if (roll1 === null || roll2 === null || roll3 === null) return;
    setError(null);
    onRolls([roll1, roll2, roll3]);
  }

  return (
    <form ref={formRef} className="board p-4" onSubmit={onSubmit}>
      <h2 className="font-display text-3xl">Enter the dice</h2>
      <p className="text-sm text-muted">Type, use the keypad, or let the app roll. Voice uses the same numbers.</p>
      {mode === "oneshot" ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <RollField id="roll-1" label="Roll 1 count" maxLength={3} value={slots.r1} onFocus={() => setSlot("r1")} onChange={(value) => setSlots((current) => ({ ...current, r1: value }))} />
          <RollField id="roll-2" label="Roll 2 card" maxLength={2} value={slots.r2} onFocus={() => setSlot("r2")} onChange={(value) => setSlots((current) => ({ ...current, r2: value }))} />
          <RollField id="roll-3" label="Roll 3 result" maxLength={3} value={slots.r3} onFocus={() => setSlot("r3")} onChange={(value) => setSlots((current) => ({ ...current, r3: value }))} />
        </div>
      ) : (
        <div className="mt-3 max-w-xs">
          <RollField
            id="roll-step"
            label={expecting === "card" ? "Roll 2 card, 00–99" : expecting === "result" ? "Roll 3 result, 000–999" : "Roll 1 count, 000–999"}
            maxLength={stepLimit}
            value={stepDraft}
            onFocus={() => undefined}
            onChange={setStepDraft}
          />
        </div>
      )}
      <div className="mt-3 grid max-w-xs grid-cols-3 gap-2" role="group" aria-label="Dice keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map((key) => (
          <button
            key={key}
            type="button"
            className="min-h-11 rounded-lg bg-ink font-bold text-cream"
            onClick={() => {
              if (key === "C") clearDraft();
              else if (key === "⌫") backspace();
              else pushDigit(key);
            }}
          >
            {key === "⌫" ? "Delete" : key === "C" ? "Clear" : key}
          </button>
        ))}
      </div>
      {error ? (
        <p className="mt-2 text-sm font-bold text-cardinal" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" className="min-h-11 rounded-full bg-cardinal px-4 font-bold text-cream">
          {mode === "oneshot" ? "Resolve plate appearance" : "Enter roll"}
        </button>
        <button type="button" className="min-h-11 rounded-full bg-pine px-4 font-bold text-cream" onClick={onRollForMe}>
          Roll for me
        </button>
      </div>
    </form>
  );
}

function RollField({
  id,
  label,
  value,
  maxLength,
  onChange,
  onFocus,
}: {
  id: string;
  label: string;
  value: string;
  maxLength: number;
  onChange: (value: string) => void;
  onFocus: () => void;
}) {
  return (
    <div>
      <label className="text-sm font-bold" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        className="mt-1 min-h-11 w-full rounded-lg border border-ink/20 bg-white px-3 text-lg font-bold tabular-nums"
        value={value}
        maxLength={maxLength}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, maxLength))}
      />
    </div>
  );
}
