"use client";

import { useCallback, useMemo, useState } from "react";
import { MlbPhotosToggle } from "@/components/mlb-photos-toggle";
import { OotpCardsToggle } from "@/components/ootp-cards-toggle";
import { PlayerBaseballCard } from "@/components/player-baseball-card";
import { PlayerStatsDialog } from "@/components/player-stats-dialog";
import { useExtraCards } from "@/lib/data/extra-cards";
import { PRESETS } from "@/lib/data/presets";
import { cardById } from "@/lib/data/sample";
import { formatAvg, formatPercent, formatSignedPercentPoints } from "@/lib/engine/format";
import { standPhrase } from "@/lib/engine/hands";
import { expectedSlashLine, simulateMatchup, type SimulationResult } from "@/lib/engine/simulate";
import { compileMatchup } from "@/lib/engine/tables";
import { EVENT_CODES, EVENT_LABELS, type PlayerCard } from "@/lib/engine/types";

const SIZES = [100, 1000, 10000] as const;

export function SimulationScreen({ samples }: { samples: readonly PlayerCard[] }) {
  const extras = useExtraCards();
  const [pitcherId, setPitcherId] = useState(PRESETS[0]?.pitcherId ?? "");
  const [batterId, setBatterId] = useState(PRESETS[0]?.batterId ?? "");
  const [plates, setPlates] = useState<(typeof SIZES)[number]>(1000);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [statsCard, setStatsCard] = useState<PlayerCard | null>(null);
  const closeStats = useCallback(() => setStatsCard(null), []);

  const cards = useMemo(() => {
    const byId = new Map<string, PlayerCard>();
    for (const card of samples) byId.set(card.id, card);
    for (const card of extras) byId.set(card.id, card);
    return [...byId.values()];
  }, [samples, extras]);

  const pitchers = cards.filter((card) => card.role === "pitcher");
  const batters = cards.filter((card) => card.role === "batter");
  const pitcher = cardById(cards, pitcherId);
  const batter = cardById(cards, batterId);
  const compiled = useMemo(() => {
    if (!pitcher || !batter || pitcher.role !== "pitcher" || batter.role !== "batter") return null;
    return compileMatchup(pitcher, batter);
  }, [pitcher, batter]);
  const expected = useMemo(() => (compiled ? expectedSlashLine(compiled, plates) : null), [compiled, plates]);

  function run() {
    if (!compiled) return;
    setResult(simulateMatchup(compiled, plates));
  }

  return (
    <div className="grid gap-4">
      <section className="board p-4">
        <h2 className="font-display text-4xl">1,000-PA check</h2>
        <p className="max-w-3xl text-sm leading-6 text-muted">
          Each plate appearance rolls all three dice: the pitcher&apos;s count table, the card-advantage threshold,
          and the winning handedness split. Expected rates are the exact table probabilities. Simulated rates are one
          Monte Carlo pass. Sac flies, sac bunts, and catcher interference sit inside the 13 buckets, so this slash
          line is the dice engine&apos;s line.
        </p>
        {pitcher && batter ? (
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex flex-wrap gap-3">
              <PlayerBaseballCard card={pitcher} compact />
              <PlayerBaseballCard card={batter} compact />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                <button
                  type="button"
                  className="player-name-link"
                  aria-haspopup="dialog"
                  aria-label={`View statistics and source for ${batter.name}`}
                  onClick={() => setStatsCard(batter)}
                >
                  {batter.name}
                </button>{" "}
                vs{" "}
                <button
                  type="button"
                  className="player-name-link"
                  aria-haspopup="dialog"
                  aria-label={`View statistics and source for ${pitcher.name}`}
                  onClick={() => setStatsCard(pitcher)}
                >
                  {pitcher.name}
                </button>
                . {standPhrase(batter.bats, pitcher.throws)} against {pitcher.throws === "R" ? "RHP" : "LHP"}.
              </p>
              <p className="mt-1 text-sm text-muted">Click a name for statistics and the statistical source.</p>
            </div>
          </div>
        ) : null}
        <div className="mt-3">
          <MlbPhotosToggle />
          <OotpCardsToggle />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="text-sm font-bold" htmlFor="sim-pitcher">
            Pitcher
            <select
              id="sim-pitcher"
              className="mt-1 min-h-11 w-full rounded-lg border border-ink/20 bg-white px-3 font-normal"
              value={pitcherId}
              onChange={(event) => {
                setPitcherId(event.target.value);
                setResult(null);
              }}
            >
              {pitchers.map((card) => (
                <option key={card.id} value={card.id}>
                  {card.name} {card.season}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold" htmlFor="sim-batter">
            Batter
            <select
              id="sim-batter"
              className="mt-1 min-h-11 w-full rounded-lg border border-ink/20 bg-white px-3 font-normal"
              value={batterId}
              onChange={(event) => {
                setBatterId(event.target.value);
                setResult(null);
              }}
            >
              {batters.map((card) => (
                <option key={card.id} value={card.id}>
                  {card.name} {card.season}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend className="text-sm font-bold">Plate appearances</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {SIZES.map((size) => (
                <label key={size} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-cream-deep px-3">
                  <input
                    type="radio"
                    name="plates"
                    value={size}
                    checked={plates === size}
                    onChange={() => {
                      setPlates(size);
                      setResult(null);
                    }}
                  />
                  {size.toLocaleString()}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <button type="button" className="mt-4 min-h-11 rounded-full bg-cardinal px-4 font-bold text-cream" onClick={run} disabled={!compiled}>
          Run {plates.toLocaleString()} plate appearances
        </button>
      </section>

      {expected ? (
        <section className="board overflow-x-auto p-4">
          <h2 className="font-display text-3xl">Slash line</h2>
          <table className="dice-table mt-2">
            <caption className="sr-only">Expected and simulated slash line</caption>
            <thead>
              <tr>
                <th scope="col">Line</th>
                <th scope="col">BA</th>
                <th scope="col">OBP</th>
                <th scope="col">SLG</th>
                <th scope="col">OPS</th>
                <th scope="col">K%</th>
                <th scope="col">BB%</th>
                <th scope="col">HR</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Expected</th>
                <td>{formatAvg(expected.ba)}</td>
                <td>{formatAvg(expected.obp)}</td>
                <td>{formatAvg(expected.slg)}</td>
                <td>{formatAvg(expected.ops)}</td>
                <td>{formatPercent(expected.kRate)}</td>
                <td>{formatPercent(expected.bbRate)}</td>
                <td>{expected.hr.toFixed(1)}</td>
              </tr>
              <tr>
                <th scope="row">Simulated</th>
                {result ? (
                  <>
                    <td>{formatAvg(result.line.ba)}</td>
                    <td>{formatAvg(result.line.obp)}</td>
                    <td>{formatAvg(result.line.slg)}</td>
                    <td>{formatAvg(result.line.ops)}</td>
                    <td>{formatPercent(result.line.kRate)}</td>
                    <td>{formatPercent(result.line.bbRate)}</td>
                    <td>{result.line.hr}</td>
                  </>
                ) : (
                  <td colSpan={7}>Run the simulator to fill this row.</td>
                )}
              </tr>
            </tbody>
          </table>
        </section>
      ) : null}

      {result ? (
        <section className="board overflow-x-auto p-4">
          <h2 className="font-display text-3xl">Event breakdown</h2>
          <table className="dice-table mt-2">
            <caption className="sr-only">Simulated events against the exact dice probabilities</caption>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Sim</th>
                <th scope="col">Sim %</th>
                <th scope="col">Expected %</th>
                <th scope="col">Delta</th>
              </tr>
            </thead>
            <tbody>
              {EVENT_CODES.map((code) => {
                const sim = result.events[code];
                const simRate = sim / result.plates;
                const expectedRate = result.expected[code];
                return (
                  <tr key={code}>
                    <th scope="row">{EVENT_LABELS[code]}</th>
                    <td>{sim}</td>
                    <td>{formatPercent(simRate)}</td>
                    <td>{formatPercent(expectedRate)}</td>
                    <td>{formatSignedPercentPoints(simRate - expectedRate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : null}

      <PlayerStatsDialog card={statsCard} onClose={closeStats} />
    </div>
  );
}
