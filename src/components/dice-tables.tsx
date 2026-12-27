import { advantageWindow } from "@/lib/engine/preference";
import { sideLabel } from "@/lib/engine/hands";
import { hamiltonAllocate } from "@/lib/engine/hamilton";
import { rangesFromWidths } from "@/lib/engine/ranges";
import type { CompiledMatchup } from "@/lib/engine/tables";
import { formatPercent, formatSpan } from "@/lib/engine/format";
import {
  COUNTS,
  EVENT_CODES,
  EVENT_LABELS,
  eventsToArray,
  eventTotal,
  type CardWinner,
  type Count,
  type DiceRange,
  type EventCode,
  type EventTable,
  type PaResolution,
  type Side,
} from "@/lib/engine/types";

interface DiceTablesProps {
  compiled: CompiledMatchup;
  count: Count;
  preview: boolean;
  roll1: number | null;
  roll2: number | null;
  winner: CardWinner | null;
  current: PaResolution | null;
}

function rangeByKey<T extends string>(ranges: readonly DiceRange<T>[], key: T): DiceRange<T> | null {
  return ranges.find((range) => range.key === key) ?? null;
}

function columnRanges(
  compiled: CompiledMatchup,
  count: Count,
  card: CardWinner,
  side: Side,
  winner: CardWinner | null,
): { ranges: DiceRange<EventCode>[]; table: EventTable | null } {
  const resolved = winner === card ? compiled.tables[count][card] : null;
  const activeSide = card === "pitcher" ? compiled.pitcherSide : compiled.batterSide;
  if (resolved && side === activeSide) return { ranges: resolved.ranges, table: resolved };
  const player = card === "pitcher" ? compiled.pitcher : compiled.batter;
  const events = side === "L" ? player.splits[count].vsL : player.splits[count].vsR;
  if (eventTotal(events) === 0) return { ranges: [], table: null };
  const raw = eventsToArray(events);
  return { ranges: rangesFromWidths(EVENT_CODES, hamiltonAllocate(raw, 1000), raw), table: null };
}

export function DiceTables({ compiled, count, preview, roll1, roll2, winner, current }: DiceTablesProps) {
  const resolvedCount = roll1 === null ? null : count;
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="board overflow-x-auto p-4">
          <table className="dice-table">
            <caption>Pitch count {compiled.countUsedPrior ? "(league prior)" : ""}</caption>
            <thead>
              <tr>
                <th scope="col">Count</th>
                <th scope="col">Dice 000–999</th>
                <th scope="col">PAs</th>
              </tr>
            </thead>
            <tbody>
              {COUNTS.map((row) => {
                const range = rangeByKey(compiled.countRanges, row);
                const active = resolvedCount === row;
                return (
                  <tr key={row} data-count-row data-count={row} data-active={active ? "true" : "false"}>
                    <th scope="row">{row}</th>
                    <td>{range ? formatSpan(range.start, range.end, 3) : "—"}</td>
                    <td>{compiled.countUsedPrior ? "—" : compiled.pitcher.countFrequencies[row].toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-muted">
            {compiled.countUsedPrior
              ? "This pitcher has no counted plate appearances, so Roll 1 uses a league-average count table."
              : preview
                ? `Showing ${count}, this pitcher's most common count, until Roll 1.`
                : `Roll 1 ${String(roll1).padStart(3, "0")} is a ${count} count.`}
          </p>
        </div>
        <div className="board overflow-x-auto p-4">
          <table className="dice-table">
            <caption>Card advantage</caption>
            <thead>
              <tr>
                <th scope="col">Count</th>
                <th scope="col">Pitcher 00–99</th>
                <th scope="col">Batter 00–99</th>
              </tr>
            </thead>
            <tbody>
              {COUNTS.map((row) => {
                const window = advantageWindow(row);
                const activeRow = resolvedCount === row;
                return (
                  <tr key={row}>
                    <th scope="row">{row}</th>
                    <td
                      data-advantage-cell
                      data-side="pitcher"
                      data-active={activeRow && winner === "pitcher" ? "true" : "false"}
                    >
                      <span className="range-main">{formatSpan(window.pitcherStart, window.pitcherEnd, 2)}</span>
                      <span className="range-sub">{window.pitcherPct}%</span>
                    </td>
                    <td
                      data-advantage-cell
                      data-side="batter"
                      data-active={activeRow && winner === "batter" ? "true" : "false"}
                    >
                      <span className="range-main">{formatSpan(window.batterStart, window.batterEnd, 2)}</span>
                      <span className="range-sub">{window.batterPct}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-muted">
            {roll2 === null
              ? "Roll 2 is two digits. Pitcher wins the low numbers on that count."
              : `Roll 2 ${String(roll2).padStart(2, "0")} goes to the ${winner === "pitcher" ? "pitcher" : "batter"}.`}
          </p>
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <EventPanel compiled={compiled} count={count} card="pitcher" winner={winner} current={current} />
        <EventPanel compiled={compiled} count={count} card="batter" winner={winner} current={current} />
      </div>
    </div>
  );
}

function EventPanel({
  compiled,
  count,
  card,
  winner,
  current,
}: {
  compiled: CompiledMatchup;
  count: Count;
  card: CardWinner;
  winner: CardWinner | null;
  current: PaResolution | null;
}) {
  const player = card === "pitcher" ? compiled.pitcher : compiled.batter;
  const activeSide = card === "pitcher" ? compiled.pitcherSide : compiled.batterSide;
  const winning = winner === card;
  const left = columnRanges(compiled, count, card, "L", winner);
  const right = columnRanges(compiled, count, card, "R", winner);
  const activeTable = activeSide === "L" ? left.table : right.table;
  return (
    <section className="board overflow-x-auto p-4" data-card-panel data-winning={winning ? "true" : "false"}>
      <table className="dice-table">
        <caption>
          {player.name}, {count} {card} card{winning ? " · winning card" : ""}
        </caption>
        <thead>
          <tr>
            <th scope="col">Event</th>
            <SideHead side="L" role={card} active={activeSide === "L"} />
            <SideHead side="R" role={card} active={activeSide === "R"} />
          </tr>
        </thead>
        <tbody>
          {EVENT_CODES.map((code) => (
            <tr key={code}>
              <th scope="row">{EVENT_LABELS[code]}</th>
              <EventCell
                code={code}
                range={rangeByKey(left.ranges, code)}
                side="L"
                active={activeSide === "L"}
                hit={Boolean(current && winning && activeSide === "L" && current.event === code)}
              />
              <EventCell
                code={code}
                range={rangeByKey(right.ranges, code)}
                side="R"
                active={activeSide === "R"}
                hit={Boolean(current && winning && activeSide === "R" && current.event === code)}
              />
            </tr>
          ))}
        </tbody>
      </table>
      {activeTable?.note ? <p className="mt-2 text-sm font-bold">{activeTable.note}</p> : null}
    </section>
  );
}

function SideHead({ side, role, active }: { side: Side; role: CardWinner; active: boolean }) {
  return (
    <th scope="col" data-side={side} data-active={active ? "true" : "false"}>
      {sideLabel(side, role)}
      {active ? <span className="block normal-case">Active</span> : null}
    </th>
  );
}

function EventCell({
  code,
  range,
  side,
  active,
  hit,
}: {
  code: EventCode;
  range: DiceRange<EventCode> | null;
  side: Side;
  active: boolean;
  hit: boolean;
}) {
  return (
    <td data-side={side} data-event={code} data-active={active ? "true" : "false"} data-hit={hit ? "true" : "false"}>
      {range ? (
        <>
          <span className="range-main">{formatSpan(range.start, range.end, 3)}</span>
          <span className="range-sub">{formatPercent(range.width / 1000)}</span>
        </>
      ) : (
        <span className="range-main">—</span>
      )}
    </td>
  );
}
