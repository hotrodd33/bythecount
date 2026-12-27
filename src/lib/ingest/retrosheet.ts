import { unzipSync } from "fflate";
import { batterStand } from "@/lib/engine/hands";
import { splitCsv } from "@/lib/ingest/csv";
import type { ObservedPa } from "@/lib/ingest/observed";
import { countFromBallsStrikes, type EventCode, type Hand, type ThrowHand } from "@/lib/engine/types";

export interface RetroPerson {
  id: string;
  first: string;
  last: string;
  name: string;
  bats: Hand;
  throws: ThrowHand;
  teams: string[];
  position: string;
}

export interface RetroFile {
  name: string;
  text: string;
}

const NON_PA = /^(SB|CS|PO|WP|PB|BK|DI|OA|NP|FLE|INT|PK)/;

export type ParsedEvent =
  | { kind: "event"; event: EventCode }
  | { kind: "ignore" }
  | { kind: "unknown"; head: string };

function isDoublePlay(mods: string[]): boolean {
  return mods.some((mod) => mod === "DP" || mod.endsWith("DP") || mod.includes("GDP"));
}

/**
 * Retrosheet trajectory modifiers:
 * G → GB, P → POP, F → FLY, L → LINE.
 * Bunt forms BG/BP/BF/BL use the same four buckets.
 * When a batted-ball out has no trajectory, the first fielder decides it:
 * 7–9 become FLY and 1–6 (or an unknown fielder) become GB.
 */
function trajectoryFromMods(mods: string[]): EventCode | null {
  for (const mod of mods) {
    if (mod.startsWith("BG")) return "GB";
    if (mod.startsWith("BP")) return "POP";
    if (mod.startsWith("BL")) return "LINE";
    if (mod.startsWith("BF")) return "FLY";
    if (mod.startsWith("G")) return "GB";
    if (mod.startsWith("P")) return "POP";
    if (mod.startsWith("F") && !mod.startsWith("FO")) return "FLY";
    if (mod.startsWith("L")) return "LINE";
  }
  return null;
}

function inferFielder(head: string): EventCode {
  const match = head.match(/[1-9]/);
  const fielder = match ? Number(match[0]) : 0;
  return fielder >= 7 ? "FLY" : "GB";
}

export function parseRetrosheetEvent(raw: string): ParsedEvent {
  const basic = raw.split(/[.;]/)[0]?.trim() ?? "";
  const cleaned = basic.replace(/[#?!]/g, "");
  if (!cleaned) return { kind: "ignore" };
  const [headRaw, ...modRaw] = cleaned.split("/");
  const head = (headRaw ?? "").split("+")[0]?.toUpperCase() ?? "";
  const mods = modRaw.map((mod) => mod.toUpperCase());
  if (!head) return { kind: "ignore" };
  if (NON_PA.test(head)) return { kind: "ignore" };

  if (head === "HP" || head.startsWith("HP")) return { kind: "event", event: "HP" };
  if (head === "IW" || head.startsWith("IW") || head === "W" || head.startsWith("W") || head === "I") {
    return { kind: "event", event: "BB" };
  }
  if (head === "K" || head.startsWith("K")) return { kind: "event", event: "K" };
  if (head === "C" || /^C\d/.test(head)) return { kind: "event", event: "BB" };
  if (head === "S" || /^S\d/.test(head)) return { kind: "event", event: "1B" };
  if (!head.startsWith("DI") && (head === "D" || /^D\d/.test(head) || head.startsWith("DGR"))) {
    return { kind: "event", event: "2B" };
  }
  if (!head.startsWith("TH") && (head === "T" || /^T\d/.test(head))) return { kind: "event", event: "3B" };
  if (head === "H" || head === "HR" || /^H\d/.test(head) || head.startsWith("HR")) {
    return { kind: "event", event: "HR" };
  }
  if (head.startsWith("E")) return { kind: "event", event: "E" };
  if (head.startsWith("FC")) return { kind: "event", event: isDoublePlay(mods) ? "HGB" : "GB" };
  if (/^[1-9]/.test(head)) {
    if (isDoublePlay(mods)) return { kind: "event", event: "HGB" };
    if (mods.some((mod) => mod.includes("SF"))) return { kind: "event", event: "FLY" };
    if (mods.some((mod) => mod.includes("SH"))) return { kind: "event", event: "GB" };
    if (mods.some((mod) => mod === "FO" || mod.startsWith("FO"))) return { kind: "event", event: "GB" };
    return { kind: "event", event: trajectoryFromMods(mods) ?? inferFielder(head) };
  }
  return { kind: "unknown", head };
}

function batsFrom(code: string): Hand | null {
  if (code === "L" || code === "R") return code;
  if (code === "B" || code === "S") return "S";
  return null;
}

function throwsFrom(code: string): ThrowHand | null {
  return code === "L" || code === "R" ? code : null;
}

export function parseRosterFile(text: string, teamHint?: string): RetroPerson[] {
  const people: RetroPerson[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = splitCsv(line);
    if (cells.length < 6) continue;
    const [id, last, first, batsCode, throwsCode, team, position] = cells;
    if (!id || !last || !first || !batsCode || !throwsCode) continue;
    const bats = batsFrom(batsCode.trim());
    const throws = throwsFrom(throwsCode.trim());
    if (!bats || !throws) continue;
    const resolvedTeam = (team ?? teamHint ?? "").trim();
    people.push({
      id: id.trim(),
      first: first.trim(),
      last: last.trim(),
      name: `${first.trim()} ${last.trim()}`.replace(/\s+/g, " "),
      bats,
      throws,
      teams: resolvedTeam ? [resolvedTeam] : [],
      position: (position ?? "").trim(),
    });
  }
  return people;
}

export function rosterMap(files: RetroFile[]): Map<string, RetroPerson> {
  const map = new Map<string, RetroPerson>();
  for (const file of files) {
    if (!file.name.toUpperCase().endsWith(".ROS")) continue;
    const base = file.name.split("/").pop() ?? file.name;
    if (base.startsWith("ALS") || base.startsWith("NLS")) continue;
    for (const person of parseRosterFile(file.text)) {
      const existing = map.get(person.id);
      if (!existing) {
        map.set(person.id, person);
        continue;
      }
      for (const team of person.teams) {
        if (!existing.teams.includes(team)) existing.teams.push(team);
      }
    }
  }
  return map;
}

export interface RetroScan {
  pas: ObservedPa[];
  unknownEvents: Record<string, number>;
  skipped: number;
}

export function scanRetrosheetText(text: string, roster: Map<string, RetroPerson>, keep: (pa: { batterId: string; pitcherId: string }) => boolean): RetroScan {
  const pas: ObservedPa[] = [];
  const unknownEvents: Record<string, number> = {};
  let skipped = 0;
  let pitchers: [string, string] = ["", ""];

  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("id,")) {
      pitchers = ["", ""];
      continue;
    }
    if (line.startsWith("start,") || line.startsWith("sub,")) {
      const cells = splitCsv(line);
      const id = cells[1]?.trim();
      const team = Number(cells[3]);
      const position = cells[5]?.trim();
      if ((team === 0 || team === 1) && position === "1" && id) pitchers[team] = id;
      continue;
    }
    if (!line.startsWith("play,")) continue;
    const cells = splitCsv(line);
    const half = Number(cells[2]);
    const batterId = cells[3]?.trim() ?? "";
    const countField = cells[4]?.trim() ?? "";
    const eventText = cells.slice(6).join(",");
    if (half !== 0 && half !== 1) continue;
    const defense = half === 0 ? 1 : 0;
    const pitcherId = pitchers[defense] ?? "";
    if (!batterId || !pitcherId) {
      skipped += 1;
      continue;
    }
    if (!keep({ batterId, pitcherId })) continue;
    const batter = roster.get(batterId);
    const pitcher = roster.get(pitcherId);
    if (!batter || !pitcher) {
      skipped += 1;
      continue;
    }
    if (!/^[0-3][0-2]$/.test(countField)) {
      skipped += 1;
      continue;
    }
    const count = countFromBallsStrikes(Number(countField[0]), Number(countField[1]));
    const parsed = parseRetrosheetEvent(eventText);
    if (!count || parsed.kind === "ignore") continue;
    if (parsed.kind === "unknown") {
      unknownEvents[parsed.head] = (unknownEvents[parsed.head] ?? 0) + 1;
      skipped += 1;
      continue;
    }
    pas.push({
      count,
      event: parsed.event,
      batterStand: batterStand(batter.bats, pitcher.throws),
      pitcherThrows: pitcher.throws,
    });
  }
  return { pas, unknownEvents, skipped };
}

export function unzipRetrosheet(bytes: Uint8Array): RetroFile[] {
  const entries = unzipSync(bytes);
  const decoder = new TextDecoder("iso-8859-1");
  return Object.entries(entries).map(([name, data]) => ({
    name,
    text: decoder.decode(data),
  }));
}

export function scanRetrosheetSeason(
  files: RetroFile[],
  roster: Map<string, RetroPerson>,
  keep: (pa: { batterId: string; pitcherId: string }) => boolean,
): RetroScan {
  const pas: ObservedPa[] = [];
  const unknownEvents: Record<string, number> = {};
  let skipped = 0;
  for (const file of files) {
    if (!/\.EV[A-Z]$/i.test(file.name.split("/").pop() ?? file.name)) continue;
    const scanned = scanRetrosheetText(file.text, roster, keep);
    pas.push(...scanned.pas);
    skipped += scanned.skipped;
    for (const [key, value] of Object.entries(scanned.unknownEvents)) {
      unknownEvents[key] = (unknownEvents[key] ?? 0) + value;
    }
  }
  return { pas, unknownEvents, skipped };
}
