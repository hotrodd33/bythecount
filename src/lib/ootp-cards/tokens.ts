import { cardStatSheet } from "@/lib/engine/card-stats";
import { formatAvg } from "@/lib/engine/format";
import type { PlayerCard } from "@/lib/engine/types";
import { paletteForTeam } from "@/lib/ootp-cards/colors";

const TOKEN = /\[%([^\]]+)\]/g;

export const LOGO_TOKEN = /^(TEAM_LOGO|LEAGUE_LOGO)(?:_(25|40|50|60|90|110))?$/i;

/** Pixel size encoded in OOTP logo tokens such as `TEAM_LOGO_60`. Bare tokens default to 60. */
export function logoTokenSize(content: string): number | null {
  const match = content.trim().match(LOGO_TOKEN);
  if (!match) return null;
  return match[2] ? Number(match[2]) : 60;
}

const TOKEN_ALIASES: Record<string, string> = {
  "CAREER-L": "CAREER_L",
  "SEASON-L": "SEASON_L",
  TEAM__BALLCAPS_VISOR_COLOR: "TEAM_BALLCAPS_VISOR_COLOR",
  SEASON_YEAR22: "SEASON22_YEAR",
  SEASON_OBA: "SEASON_OBP",
  CAREER_OBA: "CAREER_OBP",
};

const PITCHER_ONLY = new Set(["ERA", "WHIP", "IP", "HA", "HRA", "W", "L", "SV", "GP", "GS"]);
const HITTER_ONLY = new Set(["AB", "AVG", "OBP", "OBA", "SLG", "OPS", "HITTER_BB", "HITTER_K", "2B", "3B", "RBI", "SB", "G", "H", "HR", "R"]);

export interface TokenContext {
  card: PlayerCard;
  tokens: Record<string, string>;
}

function dash(value: string | null | undefined): string {
  return value && value.length > 0 ? value : "—";
}

function formatCount(value: number): string {
  return String(value);
}

function splitName(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: "", last: "" };
  if (parts.length === 1) return { first: parts[0]!, last: parts[0]! };
  return { first: parts[0]!, last: parts.slice(1).join(" ") };
}

function batsLabel(card: PlayerCard, upper: boolean): string {
  const value = card.bats === "L" ? "left" : card.bats === "S" ? "switch" : "right";
  return upper ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function throwsLabel(card: PlayerCard, upper: boolean): string {
  const value = card.throws === "L" ? "left" : "right";
  return upper ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Deterministic 0–9 digit from player id + season. */
export function deterministicRandomDigit(playerId: string, season: number): string {
  const input = `${playerId}|${season}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return String((hash >>> 0) % 10);
}

export function canonicalTokenName(raw: string): string {
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  return TOKEN_ALIASES[trimmed] ?? TOKEN_ALIASES[upper] ?? upper;
}

export function extractTokens(content: string): string[] {
  const names: string[] = [];
  TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN.exec(content))) {
    names.push(canonicalTokenName(match[1] ?? ""));
  }
  return names;
}

function statSuffix(token: string): { scope: "SEASON" | "CAREER" | "PRIOR"; index: number | null; stat: string } | null {
  const prior = token.match(/^SEASON(\d+)_(.+)$/);
  if (prior) {
    return { scope: "PRIOR", index: Number(prior[1]), stat: prior[2] ?? "" };
  }
  if (token.startsWith("SEASON_")) return { scope: "SEASON", index: 0, stat: token.slice("SEASON_".length) };
  if (token.startsWith("CAREER_")) return { scope: "CAREER", index: null, stat: token.slice("CAREER_".length) };
  return null;
}

export function textReferencesIncompatibleStats(content: string, role: PlayerCard["role"]): boolean {
  for (const token of extractTokens(content)) {
    const parsed = statSuffix(token);
    if (!parsed) continue;
    if (role === "batter" && PITCHER_ONLY.has(parsed.stat)) return true;
    if (role === "pitcher" && HITTER_ONLY.has(parsed.stat)) return true;
  }
  return false;
}

function seasonStatValue(card: PlayerCard, stat: string): string {
  const sheet = cardStatSheet(card);
  const line = sheet.overall;
  switch (stat) {
    case "YEAR":
      return String(card.season);
    case "YEAR2":
      return String(card.season).slice(-2);
    case "TEAM":
      return card.team ?? "";
    case "G":
    case "R":
    case "RBI":
    case "SB":
    case "GP":
    case "GS":
    case "W":
    case "L":
    case "SV":
    case "IP":
    case "ERA":
    case "WHIP":
    case "E":
      return "—";
    case "AB":
      return formatCount(line.ab);
    case "H":
      return formatCount(line.h);
    case "2B":
      return formatCount(line.doubles);
    case "3B":
      return formatCount(line.triples);
    case "HR":
      return formatCount(line.hr);
    case "HITTER_BB":
      return formatCount(line.bb);
    case "HITTER_K":
      return formatCount(line.k);
    case "AVG":
      return formatAvg(line.ba);
    case "OBP":
    case "OBA":
      return formatAvg(line.obp);
    case "SLG":
      return formatAvg(line.slg);
    case "OPS":
      return formatAvg(line.ops);
    case "HA":
      return formatCount(line.h);
    case "HRA":
      return formatCount(line.hr);
    case "BB":
      return formatCount(line.bb);
    case "K":
      return formatCount(line.k);
    default:
      return "—";
  }
}

export function buildTokenMap(card: PlayerCard): Record<string, string> {
  const palette = paletteForTeam(card.team);
  const names = splitName(card.name);
  const random = deterministicRandomDigit(card.id, card.season);
  const tokens: Record<string, string> = {
    DATE: `01/01/${card.season}`,
    YEAR: String(card.season),
    YEAR2: String(card.season).slice(-2),
    RANDOM_NUMBER: random,
    PERSON_FIRST_NAME: names.first,
    PERSON_LAST_NAME: names.last,
    PERSON_NAME: card.name,
    PERSON_NICK_NAME: "",
    PERSON_ID: card.retroId ?? (card.mlbId !== undefined ? String(card.mlbId) : card.id),
    POSITION: card.role === "pitcher" ? "Pitcher" : "Batter",
    POSITION_SHORT: card.role === "pitcher" ? "P" : "BAT",
    UNIFORM_NUMBER: "",
    AGE: "",
    PERSON_BATS: batsLabel(card, false),
    PERSON_THROWS: throwsLabel(card, false),
    PERSON_BATS_U: batsLabel(card, true),
    PERSON_THROWS_U: throwsLabel(card, true),
    PERSON_HEIGHT: "",
    PERSON_WEIGHT: "",
    PERSON_CITY_OF_BIRTH: "",
    PERSON_DOB: "",
    TEAM_NAME: palette.name,
    TEAM_NICK: palette.nick,
    TEAM_NAME_NICK: card.team?.trim() || `${palette.name} ${palette.nick}`.trim(),
    TEAM_ABBR: palette.abbr,
    TEAM_ID: "",
    LEAGUE_NAME: palette.leagueName,
    LEAGUE_ABBR: palette.leagueAbbr,
    SUB_LEAGUE_NAME: palette.subLeagueName,
    SUB_LEAGUE_ABBR: palette.subLeagueAbbr,
    TEAM_TEXT_COLOR: palette.text,
    TEAM_BG_COLOR: palette.bg,
    TEAM_JERSEY_MAIN_COLOR: palette.jerseyMain,
    TEAM_JERSEY_SECONDARY_COLOR: palette.jerseySecondary,
    TEAM_JERSEY_PIN_STRIPES_COLOR: palette.jerseySecondary,
    TEAM_BALLCAPS_MAIN_COLOR: palette.bg,
    TEAM_BALLCAPS_VISOR_COLOR: palette.visor,
    LEAGUE_BG_COLOR: palette.leagueBg,
    LEAGUE_TEXT_COLOR: palette.leagueText,
  };

  const seasonStats = [
    "YEAR",
    "YEAR2",
    "TEAM",
    "G",
    "AB",
    "H",
    "2B",
    "3B",
    "HR",
    "R",
    "RBI",
    "SB",
    "HITTER_BB",
    "HITTER_K",
    "AVG",
    "OBP",
    "OBA",
    "SLG",
    "OPS",
    "E",
    "GP",
    "GS",
    "W",
    "L",
    "SV",
    "IP",
    "HA",
    "HRA",
    "BB",
    "K",
    "ERA",
    "WHIP",
  ];

  for (const stat of seasonStats) {
    tokens[`SEASON_${stat}`] = seasonStatValue(card, stat);
    tokens[`CAREER_${stat}`] = seasonStatValue(card, stat);
    for (let i = 1; i <= 29; i += 1) {
      tokens[`SEASON${i}_${stat}`] = "";
    }
  }

  tokens.CAREER_L = "—";
  tokens.SEASON_L = "—";
  tokens.CAREER_YEAR = String(card.season);
  return tokens;
}

export function resolveColorToken(raw: string, tokens: Record<string, string>): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^\[%([^\]]+)\]$/);
  if (!match) return trimmed;
  const key = canonicalTokenName(match[1] ?? "");
  return tokens[key] ?? trimmed;
}

export function substituteTokens(content: string, tokens: Record<string, string>): string {
  return content.replace(TOKEN, (_, raw: string) => {
    const key = canonicalTokenName(raw);
    if (Object.prototype.hasOwnProperty.call(tokens, key)) return tokens[key] ?? "";
    return "";
  });
}

export function normalizeCardText(raw: string, strLength: number | null): string {
  let text = raw.replace(/\\n/g, "\n");
  if (strLength !== null && strLength > 0) text = text.slice(0, strLength);
  return text.replace(/\n{2,}/g, "\n");
}

export function displayOrDash(value: string): string {
  return dash(value);
}
