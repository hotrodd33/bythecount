import { slashFromEvents, type SlashLine } from "@/lib/engine/stats";
import {
  addEvents,
  COUNTS,
  emptyEvents,
  EVENT_CODES,
  type Count,
  type EventCode,
  type EventCounts,
  type PlayerCard,
  type Side,
} from "@/lib/engine/types";

export interface CardLine extends SlashLine {
  singles: number;
  doubles: number;
  triples: number;
  iso: number | null;
  babip: number | null;
  hrRate: number | null;
  events: EventCounts;
  battedBallOuts: number;
  gbOuts: number;
  fbOuts: number;
  lineOuts: number;
  popupOuts: number;
  gbRate: number | null;
  fbRate: number | null;
  lineRate: number | null;
}

export interface CardStatSheet {
  overall: CardLine;
  vsL: CardLine;
  vsR: CardLine;
}

export interface CountShare {
  count: Count;
  pa: number;
  share: number | null;
}

export interface EventShareRow {
  code: EventCode;
  vsL: number;
  vsR: number;
  overall: number;
  vsLShare: number | null;
  vsRShare: number | null;
  overallShare: number | null;
}

export interface PlayerLink {
  label: string;
  href: string;
}

export function eventsForSide(card: PlayerCard, side: Side | "overall"): EventCounts {
  let total = emptyEvents();
  for (const count of COUNTS) {
    if (side === "overall" || side === "L") total = addEvents(total, card.splits[count].vsL);
    if (side === "overall" || side === "R") total = addEvents(total, card.splits[count].vsR);
  }
  return total;
}

function share(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

/**
 * Dice-engine slash line plus rates that can be derived from the 13 event buckets.
 * Sac flies stay in at-bats, so BABIP uses AB − K − HR rather than adding SF back.
 * GB/FB/LD rates are shares of batted-ball outs; hits are not trajectory-coded.
 */
export function lineFromEvents(events: EventCounts): CardLine {
  const slash = slashFromEvents(events);
  const battedBallOuts = events.HGB + events.GB + events.POP + events.FLY + events.LINE;
  const gbOuts = events.HGB + events.GB;
  const fbOuts = events.POP + events.FLY;
  const babipDenom = slash.ab - slash.k - slash.hr;
  return {
    ...slash,
    singles: events["1B"],
    doubles: events["2B"],
    triples: events["3B"],
    iso: slash.slg !== null && slash.ba !== null ? slash.slg - slash.ba : null,
    babip: babipDenom > 0 ? (slash.h - slash.hr) / babipDenom : null,
    hrRate: share(slash.hr, slash.pa),
    events,
    battedBallOuts,
    gbOuts,
    fbOuts,
    lineOuts: events.LINE,
    popupOuts: events.POP,
    gbRate: share(gbOuts, battedBallOuts),
    fbRate: share(fbOuts, battedBallOuts),
    lineRate: share(events.LINE, battedBallOuts),
  };
}

export function cardStatSheet(card: PlayerCard): CardStatSheet {
  return {
    overall: lineFromEvents(eventsForSide(card, "overall")),
    vsL: lineFromEvents(eventsForSide(card, "L")),
    vsR: lineFromEvents(eventsForSide(card, "R")),
  };
}

export function countDistribution(card: PlayerCard): CountShare[] {
  return COUNTS.map((count) => {
    const pa = card.countFrequencies[count];
    return { count, pa, share: share(pa, card.paCount) };
  });
}

export function eventShareRows(sheet: CardStatSheet): EventShareRow[] {
  return EVENT_CODES.map((code) => ({
    code,
    vsL: sheet.vsL.events[code],
    vsR: sheet.vsR.events[code],
    overall: sheet.overall.events[code],
    vsLShare: share(sheet.vsL.events[code], sheet.vsL.pa),
    vsRShare: share(sheet.vsR.events[code], sheet.vsR.pa),
    overallShare: share(sheet.overall.events[code], sheet.overall.pa),
  }));
}

export function playerSourceLinks(card: PlayerCard): PlayerLink[] {
  const links: PlayerLink[] = [];
  if (typeof card.mlbId === "number" && Number.isInteger(card.mlbId) && card.mlbId > 0) {
    links.push({
      label: "Baseball Savant",
      href: `https://baseballsavant.mlb.com/savant-player/${card.mlbId}`,
    });
    links.push({
      label: "Baseball-Reference",
      href: `https://www.baseball-reference.com/redirect.fcgi?player=1&mlb_ID=${card.mlbId}`,
    });
  }
  return links;
}

export function playerIdLabel(card: PlayerCard): string {
  const parts: string[] = [];
  if (typeof card.mlbId === "number") parts.push(`MLB ${card.mlbId}`);
  if (card.retroId) parts.push(`Retrosheet ${card.retroId}`);
  return parts.length > 0 ? parts.join(" · ") : card.id;
}
