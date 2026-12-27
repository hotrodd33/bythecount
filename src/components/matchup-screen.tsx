"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DiceTables } from "@/components/dice-tables";
import { ManualEntry } from "@/components/manual-entry";
import { MlbPhotosToggle } from "@/components/mlb-photos-toggle";
import { OotpCardsToggle } from "@/components/ootp-cards-toggle";
import { PlayerPlaque } from "@/components/player-plaque";
import { PlayerStatsDialog } from "@/components/player-stats-dialog";
import { ResultDialog } from "@/components/result-dialog";
import { RulesNote } from "@/components/rules-note";
import { speak, useVoice, type MicState } from "@/components/use-voice";
import { useExtraCards, writeExtraCards } from "@/lib/data/extra-cards";
import { PRESETS } from "@/lib/data/presets";
import { cardById } from "@/lib/data/sample";
import { rollDie } from "@/lib/engine/dice";
import { formatRoll } from "@/lib/engine/format";
import { standPhrase } from "@/lib/engine/hands";
import { advantageWinner } from "@/lib/engine/preference";
import { compileMatchup, modalCount, peekCount } from "@/lib/engine/tables";
import { EVENT_LABELS, assertNever, type PlayerCard } from "@/lib/engine/types";
import {
  applyRolls,
  initialPlayState,
  phaseOf,
  promptFor,
  randomRolls,
  resetPlay,
  switchPlayMode,
  undoPlay,
  type FlowResult,
  type PlayState,
} from "@/lib/play/flow";
import { parseVoice, type VoiceCommand } from "@/lib/voice/parse";

const MIC_LABEL: Record<MicState, string> = {
  off: "Mic off",
  listening: "Listening",
  blocked: "Microphone blocked",
  unsupported: "Voice input isn't available in this browser",
};

export function MatchupScreen({ samples }: { samples: readonly PlayerCard[] }) {
  const extras = useExtraCards();
  const [pitcherId, setPitcherId] = useState(PRESETS[0]?.pitcherId ?? "");
  const [batterId, setBatterId] = useState(PRESETS[0]?.batterId ?? "");
  const [play, setPlay] = useState<PlayState>(initialPlayState);
  const [notice, setNotice] = useState<string | null>(null);
  const [parsedLabel, setParsedLabel] = useState("—");
  const [lastSpoken, setLastSpoken] = useState(promptFor(initialPlayState, null));
  const [speakOn, setSpeakOn] = useState(true);
  const [openKey, setOpenKey] = useState(0);
  const [statsCard, setStatsCard] = useState<PlayerCard | null>(null);

  const cards = useMemo(() => {
    const byId = new Map<string, PlayerCard>();
    for (const card of samples) byId.set(card.id, card);
    for (const card of extras) byId.set(card.id, card);
    return [...byId.values()];
  }, [samples, extras]);

  const pitcher = cardById(cards, pitcherId);
  const batter = cardById(cards, batterId);
  const compiled = useMemo(() => {
    if (!pitcher || !batter || pitcher.role !== "pitcher" || batter.role !== "batter") return null;
    return compileMatchup(pitcher, batter);
  }, [pitcher, batter]);

  const phase = phaseOf(play);
  const prompt = promptFor(play, compiled);
  const count = compiled ? (play.roll1 === null ? modalCount(compiled) : peekCount(compiled, play.roll1).key) : null;
  const winner =
    compiled && play.roll1 !== null && play.roll2 !== null
      ? advantageWinner(peekCount(compiled, play.roll1).key, play.roll2)
      : null;

  const closeStats = useCallback(() => setStatsCard(null), []);

  const commit = useCallback(
    (result: FlowResult, label?: string) => {
      const previous = play.log.length;
      setPlay(result.state);
      setNotice(result.error);
      if (label) setParsedLabel(label);
      if (!result.error && result.state.log.length > previous) setOpenKey((key) => key + 1);
      setLastSpoken(result.speech);
      speak(result.speech, speakOn);
    },
    [play.log.length, speakOn],
  );

  const runCommand = useCallback(
    (command: VoiceCommand) => {
      const current = play;
      const board = compiled;
      switch (command) {
        case "undo":
          commit(undoPlay(current, board), "undo");
          return;
        case "reset":
          commit(resetPlay(current, board), "reset");
          return;
        case "switch":
          commit(switchPlayMode(current, board), "switch mode");
          return;
        case "repeat": {
          const speech = lastSpoken || promptFor(current, board);
          setParsedLabel("repeat");
          setLastSpoken(speech);
          speak(speech, speakOn);
          return;
        }
        case "roll": {
          if (!board) {
            setNotice("Choose a pitcher and a batter.");
            return;
          }
          const rolls = randomRolls(current.mode, phaseOf(current), rollDie);
          const digits = rolls.map((roll, index) => formatRoll(roll, current.mode === "oneshot" && index === 1 ? 2 : phaseOf(current) === "card" && current.mode === "step" ? 2 : 3));
          commit(applyRolls(current, board, rolls), digits.join(" · "));
          return;
        }
        default: {
          const unreachable: never = command;
          assertNever(unreachable);
        }
      }
    },
    [commit, compiled, lastSpoken, play, speakOn],
  );

  const onTranscript = useCallback(
    (transcript: string) => {
      const current = play;
      const board = compiled;
      const parsed = parseVoice(transcript, current.mode);
      switch (parsed.kind) {
        case "empty":
          return;
        case "invalid":
          setNotice(parsed.message);
          setParsedLabel(transcript);
          speak("Say that again.", speakOn);
          return;
        case "command":
          runCommand(parsed.command);
          return;
        case "oneshot": {
          if (!board) {
            setNotice("Choose a pitcher and a batter.");
            return;
          }
          const label = parsed.rolls.map((roll, index) => formatRoll(roll, index === 1 ? 2 : 3)).join(" · ");
          commit(applyRolls(current, board, parsed.rolls), label);
          return;
        }
        case "step": {
          if (!board) {
            setNotice("Choose a pitcher and a batter.");
            return;
          }
          const digits = phaseOf(current) === "card" ? 2 : 3;
          commit(applyRolls(current, board, [parsed.roll]), formatRoll(parsed.roll, digits));
          return;
        }
        default: {
          const unreachable: never = parsed;
          assertNever(unreachable);
        }
      }
    },
    [commit, compiled, play, runCommand, speakOn],
  );

  const voice = useVoice(onTranscript);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        runCommand("roll");
      } else if (key === "u") {
        event.preventDefault();
        runCommand("undo");
      } else if (key === "m") {
        event.preventDefault();
        runCommand("switch");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [runCommand]);

  function remember(card: PlayerCard) {
    writeExtraCards([...extras.filter((item) => item.id !== card.id), card]);
    if (card.role === "pitcher") setPitcherId(card.id);
    else setBatterId(card.id);
    setPlay((current) => ({ ...initialPlayState, mode: current.mode }));
    setNotice(null);
  }

  function choosePitcher(id: string) {
    setPitcherId(id);
    setPlay((current) => ({ ...initialPlayState, mode: current.mode }));
    setNotice(null);
  }

  function chooseBatter(id: string) {
    setBatterId(id);
    setPlay((current) => ({ ...initialPlayState, mode: current.mode }));
    setNotice(null);
  }

  function applyPreset(id: string) {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    setPitcherId(preset.pitcherId);
    setBatterId(preset.batterId);
    setPlay((current) => ({ ...initialPlayState, mode: current.mode }));
    setNotice(null);
  }

  const heard = voice.interim || voice.heard || "—";

  return (
    <div className="grid gap-4">
      <section className="board p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-4xl">Matchup</h2>
            <p className="max-w-2xl text-sm text-muted">
              {pitcher && batter
                ? `${standPhrase(batter.bats, pitcher.throws)} against ${pitcher.throws === "R" ? "RHP" : "LHP"}.`
                : "Pick a pitcher and a batter."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <MlbPhotosToggle />
            <OotpCardsToggle />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Play mode">
              <button
                type="button"
                className={`min-h-11 rounded-full px-4 font-bold ${play.mode === "step" ? "bg-ink text-cream" : "bg-cream-deep text-ink"}`}
                aria-pressed={play.mode === "step"}
                onClick={() => {
                  if (play.mode !== "step") commit(switchPlayMode(play, compiled));
                }}
              >
                Step by step
              </button>
              <button
                type="button"
                className={`min-h-11 rounded-full px-4 font-bold ${play.mode === "oneshot" ? "bg-ink text-cream" : "bg-cream-deep text-ink"}`}
                aria-pressed={play.mode === "oneshot"}
                onClick={() => {
                  if (play.mode !== "oneshot") commit(switchPlayMode(play, compiled));
                }}
              >
                One shot
              </button>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="min-h-11 rounded-full bg-cream-deep px-3 text-sm font-bold"
              onClick={() => applyPreset(preset.id)}
            >
              {preset.label}
              <span className="ml-2 text-xs font-semibold text-muted">{preset.note}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <PlayerPlaque
          role="pitcher"
          cards={cards}
          selected={pitcher}
          onSelect={choosePitcher}
          onCard={remember}
          onOpenStats={setStatsCard}
        />
        <PlayerPlaque
          role="batter"
          cards={cards}
          selected={batter}
          onSelect={chooseBatter}
          onCard={remember}
          onOpenStats={setStatsCard}
        />
      </div>

      <section className="board p-4" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="mic-lamp" data-state={voice.mic} />
            <div>
              <p className="font-bold">{MIC_LABEL[voice.mic]}</p>
              <p className="text-sm text-muted">Next: {prompt}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-full bg-ink px-4 font-bold text-cream"
              aria-pressed={voice.mic === "listening"}
              onClick={voice.toggle}
              disabled={voice.mic === "unsupported"}
            >
              {voice.mic === "listening" ? "Stop mic" : "Start mic"}
            </button>
            <button type="button" className="min-h-11 rounded-full bg-cream-deep px-4 font-bold" onClick={() => runCommand("undo")}>
              Undo
            </button>
            <button type="button" className="min-h-11 rounded-full bg-cream-deep px-4 font-bold" onClick={() => runCommand("reset")}>
              Reset
            </button>
          </div>
        </div>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-bold">Heard</dt>
            <dd>{heard}</dd>
          </div>
          <div>
            <dt className="font-bold">Parsed</dt>
            <dd>{parsedLabel}</dd>
          </div>
        </dl>
        <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={speakOn} onChange={(event) => setSpeakOn(event.target.checked)} />
          Speak the calls
        </label>
        {notice ? (
          <p className="mt-2 font-bold text-cardinal" role="alert">
            {notice}
          </p>
        ) : null}
      </section>

      {compiled && count ? (
        <DiceTables
          compiled={compiled}
          count={count}
          preview={play.roll1 === null}
          roll1={play.roll1}
          roll2={play.roll2}
          winner={winner}
          current={play.current}
        />
      ) : (
        <p className="board p-4">Load a pitcher card and a batter card to build the dice tables.</p>
      )}

      <ManualEntry
        key={play.mode}
        mode={play.mode}
        phase={phase}
        onRolls={(rolls) => {
          if (!compiled) {
            setNotice("Choose a pitcher and a batter.");
            return;
          }
          const label = rolls.map((roll, index) => formatRoll(roll, play.mode === "oneshot" && index === 1 ? 2 : phase === "card" ? 2 : 3)).join(" · ");
          commit(applyRolls(play, compiled, rolls), label);
        }}
        onRollForMe={() => runCommand("roll")}
      />

      <section className="board p-4" id="pa-callout">
        <h2 className="font-display text-3xl">This plate appearance</h2>
        {play.current ? (
          <ol className="mt-2 grid gap-1 text-lg">
            <li>
              Roll 1 {formatRoll(play.current.roll1, 3)} → {play.current.count} count
            </li>
            <li>
              Roll 2 {formatRoll(play.current.roll2, 2)} → {play.current.winner === "pitcher" ? "Pitcher" : "Batter"} card
            </li>
            <li>
              Roll 3 {formatRoll(play.current.roll3, 3)} → {EVENT_LABELS[play.current.event]}
            </li>
          </ol>
        ) : (
          <ol className="mt-2 grid gap-1 text-lg">
            <li>Roll 1 {play.roll1 === null ? "—" : formatRoll(play.roll1, 3)}{count && play.roll1 !== null ? ` → ${count} count` : ""}</li>
            <li>
              Roll 2 {play.roll2 === null ? "—" : formatRoll(play.roll2, 2)}
              {winner ? ` → ${winner === "pitcher" ? "Pitcher" : "Batter"} card` : ""}
            </li>
            <li>Roll 3 {play.roll3 === null ? "—" : formatRoll(play.roll3, 3)}</li>
          </ol>
        )}
        {play.current?.fallbackNote ? <p className="mt-2 text-sm font-bold">{play.current.fallbackNote}</p> : null}
      </section>

      <section className="board p-4">
        <h2 className="font-display text-3xl">Session log</h2>
        {play.log.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Resolved plate appearances for this matchup land here.</p>
        ) : (
          <ol className="mt-2 grid gap-2">
            {[...play.log].reverse().map((entry, index) => (
              <li key={`${entry.roll1}-${entry.roll2}-${entry.roll3}-${play.log.length - index}`} className="rounded-lg bg-cream-deep px-3 py-2 text-sm">
                {formatRoll(entry.roll1, 3)} {entry.count} · {formatRoll(entry.roll2, 2)}{" "}
                {entry.winner === "pitcher" ? "Pitcher" : "Batter"} · {formatRoll(entry.roll3, 3)} {EVENT_LABELS[entry.event]}
              </li>
            ))}
          </ol>
        )}
      </section>

      <RulesNote />
      <ResultDialog resolution={play.current} openKey={openKey} />
      <PlayerStatsDialog card={statsCard} onClose={closeStats} />
    </div>
  );
}
