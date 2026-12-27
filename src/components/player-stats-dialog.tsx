"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { OotpCardCanvas } from "@/components/ootp-card-canvas";
import { VintageCardBack } from "@/components/vintage-card-back";
import {
  cardStatSheet,
  countDistribution,
  eventShareRows,
  playerIdLabel,
  playerSourceLinks,
  type CardLine,
} from "@/lib/engine/card-stats";
import { useOotpCard } from "@/lib/ootp-cards/use-ootp-card";
import { formatAvg, formatPercent } from "@/lib/engine/format";
import { sideLabel } from "@/lib/engine/hands";
import {
  EVENT_LABELS,
  assertNever,
  type PlayerCard,
  type Role,
} from "@/lib/engine/types";

type StatsTab = "role" | "source" | "back";

interface PlayerStatsDialogProps {
  card: PlayerCard | null;
  onClose: () => void;
}

function formatCount(value: number): string {
  return value.toLocaleString();
}

function roleTabLabel(role: Role): string {
  switch (role) {
    case "batter":
      return "Batting";
    case "pitcher":
      return "Pitching";
    default: {
      const unreachable: never = role;
      return assertNever(unreachable);
    }
  }
}

function avgLabel(role: Role): string {
  switch (role) {
    case "batter":
      return "AVG";
    case "pitcher":
      return "BAA";
    default: {
      const unreachable: never = role;
      return assertNever(unreachable);
    }
  }
}

function slashCaption(role: Role): string {
  switch (role) {
    case "batter":
      return "Season batting line";
    case "pitcher":
      return "Season line against";
    default: {
      const unreachable: never = role;
      return assertNever(unreachable);
    }
  }
}

export function PlayerStatsDialog({ card, onClose }: PlayerStatsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [tabState, setTabState] = useState<{ id: string; tab: StatsTab }>({ id: "", tab: "role" });
  const sheet = useMemo(() => (card ? cardStatSheet(card) : null), [card]);
  const tab = card && tabState.id === card.id ? tabState.tab : "role";
  const ootp = useOotpCard(card);

  function selectTab(next: StatsTab) {
    if (!card) return;
    setTabState({ id: card.id, tab: next });
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (card) {
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (dialog.open) dialog.close();
  }, [card]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      dialog?.close();
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCloseEvent = () => onClose();
    dialog.addEventListener("close", onCloseEvent);
    return () => {
      dialog.removeEventListener("close", onCloseEvent);
    };
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const outside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    const onDown = (event: PointerEvent) => {
      pressedOutside = outside(event);
    };
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && outside(event)) onClose();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [onClose]);

  const links = card ? playerSourceLinks(card) : [];
  const sourceName = card?.source === "statcast" ? "Statcast" : "Retrosheet";

  return (
    <dialog
      ref={dialogRef}
      className="stats-dialog"
      aria-labelledby={titleId}
      closedby="any"
    >
      {card && sheet ? (
        <div className="stats-sheet">
          <header className="stats-banner">
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-gold-bright uppercase">
                Player Statistics & Source
              </p>
              <h2 id={titleId} className="font-display text-4xl leading-none sm:text-5xl">
                {card.name}
                {card.team ? <span className="mt-1 block text-2xl text-cream/80">{card.team}</span> : null}
              </h2>
              <p className="mt-3 flex flex-wrap gap-2">
                <span className="badge badge-hand">{roleTabLabel(card.role)}</span>
                <span className="badge badge-hand">{card.season}</span>
                <span className={card.source === "statcast" ? "badge badge-statcast" : "badge badge-retrosheet"}>
                  {sourceName}
                </span>
                <span className="badge badge-hand">Bats {card.bats}</span>
                <span className="badge badge-hand">Throws {card.throws}</span>
                <span className="badge badge-hand">{formatCount(card.paCount)} PA</span>
              </p>
            </div>
            <button
              type="button"
              className="min-h-11 rounded-full bg-cream px-4 font-bold text-ink"
              onClick={() => dialogRef.current?.close()}
            >
              Close
            </button>
          </header>

          <div className="stats-tabs" role="tablist" aria-label="Player statistics sections">
            <button
              type="button"
              role="tab"
              id="stats-tab-role"
              aria-controls="stats-panel-role"
              aria-selected={tab === "role"}
              className={tab === "role" ? "stats-tab stats-tab-active" : "stats-tab"}
              onClick={() => selectTab("role")}
            >
              {roleTabLabel(card.role)}
            </button>
            <button
              type="button"
              role="tab"
              id="stats-tab-source"
              aria-controls="stats-panel-source"
              aria-selected={tab === "source"}
              className={tab === "source" ? "stats-tab stats-tab-active" : "stats-tab"}
              onClick={() => selectTab("source")}
            >
              Source Data
            </button>
            <button
              type="button"
              role="tab"
              id="stats-tab-back"
              aria-controls="stats-panel-back"
              aria-selected={tab === "back"}
              className={tab === "back" ? "stats-tab stats-tab-active" : "stats-tab"}
              onClick={() => selectTab("back")}
            >
              Card Back
            </button>
          </div>

          <div className="stats-body">
            <div className="stats-main">
              {tab === "back" ? (
                <div role="tabpanel" id="stats-panel-back" aria-labelledby="stats-tab-back">
                  <CardBackPanel card={card} ootp={ootp} />
                </div>
              ) : tab === "role" ? (
                <div role="tabpanel" id="stats-panel-role" aria-labelledby="stats-tab-role">
                  <SlashTable
                    caption={slashCaption(card.role)}
                    line={sheet.overall}
                    avgHeader={avgLabel(card.role)}
                    rowLabel="Overall"
                  />
                  <div className="mt-4 grid gap-4">
                    <SlashTable
                      caption={sideLabel("L", card.role)}
                      line={sheet.vsL}
                      avgHeader={avgLabel(card.role)}
                      rowLabel={sideLabel("L", card.role)}
                      compact
                    />
                    <SlashTable
                      caption={sideLabel("R", card.role)}
                      line={sheet.vsR}
                      avgHeader={avgLabel(card.role)}
                      rowLabel={sideLabel("R", card.role)}
                      compact
                    />
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <BreakdownCard title="Plate-appearance outcomes" line={sheet.overall} />
                    <BattedBallCard line={sheet.overall} />
                  </div>
                  <p className="mt-3 text-sm leading-6 text-muted">
                    These lines come from the card&apos;s 13 dice events. AB = PA − BB − HBP. Sac flies and sac
                    bunts stay in at-bats. Reached on error is not a hit and is not on base.
                  </p>
                </div>
              ) : (
                <div role="tabpanel" id="stats-panel-source" aria-labelledby="stats-tab-source">
                  <SourceEventTable card={card} />
                  {card.role === "pitcher" ? <CountTable card={card} /> : null}
                  <section className="mt-4 rounded-xl bg-cream-deep p-3">
                    <h3 className="font-display text-2xl">Provenance</h3>
                    <p className="mt-2 text-sm leading-6">{card.provenance}</p>
                    <p className="mt-2 text-sm text-muted">
                      {sourceName} · {playerIdLabel(card)} · {card.season} · {formatCount(sheet.overall.pa)} PA
                      ({formatCount(sheet.vsL.pa)} {sideLabel("L", card.role)}, {formatCount(sheet.vsR.pa)}{" "}
                      {sideLabel("R", card.role)})
                    </p>
                  </section>
                </div>
              )}
            </div>

            <aside className="stats-rail" aria-label="Player profile and source">
              <h3 className="font-display text-2xl">Profile</h3>
              <dl className="mt-2 grid gap-2 text-sm">
                <RailRow label="Season" value={String(card.season)} />
                <RailRow label="Role" value={roleTabLabel(card.role)} />
                <RailRow label="Bats / Throws" value={`${card.bats} / ${card.throws}`} />
                <RailRow label="Data source" value={sourceName} />
                <RailRow label="Player ID" value={playerIdLabel(card)} />
                <RailRow label="Plate appearances" value={formatCount(sheet.overall.pa)} />
                <RailRow
                  label={sideLabel("L", card.role)}
                  value={`${formatCount(sheet.vsL.pa)} PA`}
                />
                <RailRow
                  label={sideLabel("R", card.role)}
                  value={`${formatCount(sheet.vsR.pa)} PA`}
                />
                <RailRow label="K%" value={formatPercent(sheet.overall.kRate)} />
                <RailRow label="BB%" value={formatPercent(sheet.overall.bbRate)} />
                <RailRow label="HR%" value={formatPercent(sheet.overall.hrRate)} />
                <RailRow label="GB% of outs" value={formatPercent(sheet.overall.gbRate)} />
                <RailRow label="FB% of outs" value={formatPercent(sheet.overall.fbRate)} />
                <RailRow label={avgLabel(card.role)} value={formatAvg(sheet.overall.ba)} />
                <RailRow label="OPS" value={formatAvg(sheet.overall.ops)} />
              </dl>
              {links.length > 0 ? (
                <ul className="mt-3 grid gap-2">
                  {links.map((link) => (
                    <li key={link.href}>
                      <a
                        className="font-bold text-navy underline decoration-gold underline-offset-2"
                        href={link.href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  No MLBAM id is stored on this card, so Savant and Baseball-Reference pages cannot be linked
                  directly.
                </p>
              )}
            </aside>
          </div>
        </div>
      ) : (
        <p className="p-4">Load a player to view statistics and source data.</p>
      )}
    </dialog>
  );
}

function CardBackPanel({
  card,
  ootp,
}: {
  card: PlayerCard;
  ootp: ReturnType<typeof useOotpCard>;
}) {
  const showOotpBack = Boolean(ootp.enabled && ootp.available && ootp.template?.hasBack && ootp.template.backCrop);
  return (
    <section className="card-back-panel">
      <h3 className="font-display text-2xl">Card Back</h3>
      <p className="mt-1 text-sm text-muted">
        {showOotpBack
          ? "OOTP template back, filled with this card’s real season stats. Unavailable counting stats stay blank."
          : "Vintage card-back preview. Install a local OOTP pack with a two-sided template to render the historical back."}
      </p>
      <div className="mt-3">
        {showOotpBack && ootp.template ? (
          <OotpCardCanvas card={card} template={ootp.template} side="back" className="ootp-card-canvas-back" />
        ) : (
          <VintageCardBack card={card} />
        )}
      </div>
    </section>
  );
}

function SlashTable({
  caption,
  line,
  avgHeader,
  rowLabel,
  compact = false,
}: {
  caption: string;
  line: CardLine;
  avgHeader: string;
  rowLabel: string;
  compact?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="dice-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Split</th>
            <th scope="col">PA</th>
            <th scope="col">AB</th>
            <th scope="col">H</th>
            {compact ? null : <th scope="col">1B</th>}
            <th scope="col">2B</th>
            <th scope="col">3B</th>
            <th scope="col">HR</th>
            <th scope="col">BB</th>
            <th scope="col">HBP</th>
            <th scope="col">K</th>
            <th scope="col">{avgHeader}</th>
            <th scope="col">OBP</th>
            <th scope="col">SLG</th>
            <th scope="col">OPS</th>
            {compact ? null : <th scope="col">ISO</th>}
            {compact ? null : <th scope="col">BABIP</th>}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{rowLabel}</th>
            <td>{formatCount(line.pa)}</td>
            <td>{formatCount(line.ab)}</td>
            <td>{formatCount(line.h)}</td>
            {compact ? null : <td>{formatCount(line.singles)}</td>}
            <td>{formatCount(line.doubles)}</td>
            <td>{formatCount(line.triples)}</td>
            <td>{formatCount(line.hr)}</td>
            <td>{formatCount(line.bb)}</td>
            <td>{formatCount(line.hp)}</td>
            <td>{formatCount(line.k)}</td>
            <td>{formatAvg(line.ba)}</td>
            <td>{formatAvg(line.obp)}</td>
            <td>{formatAvg(line.slg)}</td>
            <td>{formatAvg(line.ops)}</td>
            {compact ? null : <td>{formatAvg(line.iso)}</td>}
            {compact ? null : <td>{formatAvg(line.babip)}</td>}
          </tr>
        </tbody>
      </table>
      {line.pa === 0 ? <p className="mt-1 text-sm text-muted">No plate appearances in this split.</p> : null}
    </div>
  );
}

function BreakdownCard({ title, line }: { title: string; line: CardLine }) {
  const rows = [
    { label: "Strikeouts", value: line.k, rate: line.kRate },
    { label: "Walks", value: line.bb, rate: line.bbRate },
    { label: "Hit by pitch", value: line.hp, rate: line.pa > 0 ? line.hp / line.pa : null },
    { label: "Hits", value: line.h, rate: line.pa > 0 ? line.h / line.pa : null },
    { label: "Home runs", value: line.hr, rate: line.hrRate },
    { label: "Reached on error", value: line.events.E, rate: line.pa > 0 ? line.events.E / line.pa : null },
  ];
  return (
    <section className="rounded-xl bg-cream-deep p-3">
      <h3 className="font-display text-2xl">{title}</h3>
      <table className="dice-table mt-1">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            <th scope="col">Outcome</th>
            <th scope="col">Count</th>
            <th scope="col">Rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{formatCount(row.value)}</td>
              <td>{formatPercent(row.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function BattedBallCard({ line }: { line: CardLine }) {
  const rows = [
    { label: "Ground-ball outs", value: line.gbOuts, rate: line.gbRate },
    { label: "Fly-ball outs", value: line.fbOuts, rate: line.fbRate },
    { label: "Line-drive outs", value: line.lineOuts, rate: line.lineRate },
    { label: "Popups", value: line.popupOuts, rate: line.battedBallOuts > 0 ? line.popupOuts / line.battedBallOuts : null },
    { label: "Batted-ball outs", value: line.battedBallOuts, rate: line.pa > 0 ? line.battedBallOuts / line.pa : null },
  ];
  return (
    <section className="rounded-xl bg-cream-deep p-3">
      <h3 className="font-display text-2xl">Batted-ball outs</h3>
      <p className="text-sm text-muted">Hits are not tagged by trajectory, so these rates use recorded outs only.</p>
      <table className="dice-table mt-1">
        <caption className="sr-only">Batted-ball out profile</caption>
        <thead>
          <tr>
            <th scope="col">Bucket</th>
            <th scope="col">Count</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{formatCount(row.value)}</td>
              <td>{formatPercent(row.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function SourceEventTable({ card }: { card: PlayerCard }) {
  const rows = eventShareRows(cardStatSheet(card));
  return (
    <div className="overflow-x-auto">
      <table className="dice-table">
        <caption>Dice-table event counts</caption>
        <thead>
          <tr>
            <th scope="col">Event</th>
            <th scope="col">{sideLabel("L", card.role)}</th>
            <th scope="col">{sideLabel("L", card.role)} %</th>
            <th scope="col">{sideLabel("R", card.role)}</th>
            <th scope="col">{sideLabel("R", card.role)} %</th>
            <th scope="col">Total</th>
            <th scope="col">Total %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.code}>
              <th scope="row">
                {row.code} · {EVENT_LABELS[row.code]}
              </th>
              <td>{formatCount(row.vsL)}</td>
              <td>{formatPercent(row.vsLShare)}</td>
              <td>{formatCount(row.vsR)}</td>
              <td>{formatPercent(row.vsRShare)}</td>
              <td>{formatCount(row.overall)}</td>
              <td>{formatPercent(row.overallShare)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CountTable({ card }: { card: PlayerCard }) {
  const rows = countDistribution(card);
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="dice-table">
        <caption>Terminal count distribution</caption>
        <thead>
          <tr>
            <th scope="col">Count</th>
            <th scope="col">PA</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.count}>
              <th scope="row">{row.count}</th>
              <td>{formatCount(row.pa)}</td>
              <td>{formatPercent(row.share)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink/10 pb-1">
      <dt className="font-bold">{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
