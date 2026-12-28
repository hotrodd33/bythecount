import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { decodeOotpXmlBytes } from "@/lib/ootp-cards/decode";
import { parseOotpXml } from "@/lib/ootp-cards/parse";
import { ootpCardsRoot, resolveInsideRoot, templateIdFromRelativePath } from "@/lib/ootp-cards/paths";
import type {
  OotpTemplateSummary,
  OotpYearMode,
  ParsedTemplateName,
} from "@/lib/ootp-cards/types";

const STANDARD_PREFIXES = [
  "default",
  "all_star",
  "most_valuable_player_award",
  "cy_young_award",
  "gold_glove_award",
  "defense_award",
  "hitter_award",
  "pitcher_award",
  "rookie_of_the_year_award",
  "rookie_award",
  "manager_award",
  "hof",
] as const;

const PREFIX_LABELS: Record<string, string> = {
  default: "Default",
  all_star: "All-Star",
  most_valuable_player_award: "MVP",
  cy_young_award: "Cy Young",
  gold_glove_award: "Gold Glove",
  defense_award: "Defense",
  hitter_award: "Hitter",
  pitcher_award: "Pitcher",
  rookie_of_the_year_award: "Rookie of the Year",
  rookie_award: "Rookie",
  manager_award: "Manager",
  hof: "Hall of Fame",
};

const PREFIX_RANK: Record<string, number> = Object.fromEntries(
  STANDARD_PREFIXES.map((prefix, index) => [prefix, index]),
);

export function parseSetsUsed(text: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const match =
      line.match(/^(\d{4})\s*[=:\t,-]\s*(.+)$/) ??
      line.match(/^(\d{4})\s+(.+)$/) ??
      line.match(/^(?:default_)?(\d{4})(?:\.xml)?\s*[=:\t,-]\s*(.+)$/i);
    if (!match) continue;
    const year = Number(match[1]);
    const name = (match[2] ?? "").trim();
    if (Number.isInteger(year) && name) map.set(year, name);
  }
  return map;
}

export function parseTemplateFilename(filename: string, relativePath: string, inHofFolder: boolean): ParsedTemplateName | null {
  if (!filename.toLowerCase().endsWith(".xml")) return null;
  const stem = filename.replace(/\.xml$/i, "");
  const range = stem.match(/^(.*?)[_-]?(\d{4})-(\d{4})$/);
  if (range) {
    const prefix = (range[1] ?? "default").replace(/[_-]+$/, "") || "default";
    return {
      filename,
      relativePath,
      prefix,
      year: null,
      yearStart: Number(range[2]),
      yearEnd: Number(range[3]),
      kind: "range",
      inHofFolder,
    };
  }
  const exact = stem.match(/^(.*?)[_-]?(\d{4})$/);
  if (exact) {
    const prefix = (exact[1] ?? "default").replace(/[_-]+$/, "") || "default";
    return {
      filename,
      relativePath,
      prefix,
      year: Number(exact[2]),
      yearStart: Number(exact[2]),
      yearEnd: Number(exact[2]),
      kind: "exact",
      inHofFolder,
    };
  }
  const leadingYear = stem.match(/^(\d{4})[\s_-]+(.+)$/);
  if (leadingYear) {
    return {
      filename,
      relativePath,
      prefix: leadingYear[2] ?? stem,
      year: Number(leadingYear[1]),
      yearStart: Number(leadingYear[1]),
      yearEnd: Number(leadingYear[1]),
      kind: "exact",
      inHofFolder,
    };
  }
  return {
    filename,
    relativePath,
    prefix: stem,
    year: null,
    yearStart: null,
    yearEnd: null,
    kind: "undated",
    inHofFolder,
  };
}

function listXmlFiles(root: string): ParsedTemplateName[] {
  const found: ParsedTemplateName[] = [];
  const hofNames = new Set<string>();

  const hofDir = path.join(root, "HOF");
  if (existsSync(/* turbopackIgnore: true */ hofDir)) {
    try {
      for (const name of readdirSync(/* turbopackIgnore: true */ hofDir)) {
        const parsed = parseTemplateFilename(name, `HOF/${name}`, true);
        if (!parsed) continue;
        found.push(parsed);
        hofNames.add(name.toLowerCase());
      }
    } catch {
      // Ignore unreadable HOF folders and keep scanning the root.
    }
  }

  if (!existsSync(/* turbopackIgnore: true */ root)) return found;
  try {
    for (const name of readdirSync(/* turbopackIgnore: true */ root)) {
      const absolute = path.join(root, name);
      try {
        if (!statSync(/* turbopackIgnore: true */ absolute).isFile()) continue;
      } catch {
        continue;
      }
      if (hofNames.size > 0 && name.toLowerCase().startsWith("hof")) continue;
      const parsed = parseTemplateFilename(name, name, false);
      if (parsed) found.push(parsed);
    }
  } catch {
    return found;
  }

  return found;
}

function prefixKey(prefix: string): string {
  return prefix.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function labelForPrefix(prefix: string): string {
  const key = prefixKey(prefix);
  if (PREFIX_LABELS[key]) return PREFIX_LABELS[key]!;
  if (key.startsWith("mlb_")) return prefix.replace(/^mlb[_-]?/i, "MLB ").replace(/_/g, " ");
  if (key.startsWith("team_")) return prefix.replace(/^team[_-]?/i, "Team ").replace(/_/g, " ");
  return prefix.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim() || "Default";
}

function cleanlinessRank(parsed: ParsedTemplateName): number {
  const key = prefixKey(parsed.prefix);
  if (parsed.inHofFolder || key === "hof" || key.startsWith("hof")) return PREFIX_RANK.hof ?? 11;
  if (PREFIX_RANK[key] !== undefined) return PREFIX_RANK[key]!;
  if (key.startsWith("mlb_") || key.startsWith("team_")) return 40;
  return 30;
}

function matchesYear(parsed: ParsedTemplateName, year: number): boolean {
  if (parsed.kind === "exact") return parsed.year === year;
  if (parsed.kind === "range") {
    return parsed.yearStart !== null && parsed.yearEnd !== null && year >= parsed.yearStart && year <= parsed.yearEnd;
  }
  return true;
}

function rangeWidth(parsed: ParsedTemplateName): number {
  if (parsed.kind === "exact") return 0;
  if (parsed.kind === "range" && parsed.yearStart !== null && parsed.yearEnd !== null) {
    return parsed.yearEnd - parsed.yearStart;
  }
  return 10_000;
}

function betterMatch(candidate: ParsedTemplateName, current: ParsedTemplateName | null): boolean {
  if (!current) return true;
  const candidateRank = candidate.kind === "exact" ? 0 : candidate.kind === "range" ? 1 : 2;
  const currentRank = current.kind === "exact" ? 0 : current.kind === "range" ? 1 : 2;
  if (candidateRank !== currentRank) return candidateRank < currentRank;
  if (candidate.kind === "range" && current.kind === "range") {
    return rangeWidth(candidate) < rangeWidth(current);
  }
  return false;
}

export function lookupYearForSeason(season: number, yearMode: OotpYearMode): number {
  if (yearMode === "printed" && season >= 1948) return season - 1;
  return season;
}

export function packHasTemplates(root = ootpCardsRoot()): boolean {
  return listXmlFiles(root).length > 0;
}

function readSetsUsed(root: string): Map<number, string> {
  const file = path.join(root, "SetsUsed.txt");
  if (!existsSync(/* turbopackIgnore: true */ file)) return new Map();
  try {
    const bytes = readFileSync(/* turbopackIgnore: true */ file);
    return parseSetsUsed(decodeOotpXmlBytes(bytes));
  } catch {
    return new Map();
  }
}

function xmlHash(root: string, relativePath: string): string | null {
  const absolute = resolveInsideRoot(root, relativePath);
  if (!absolute) return null;
  try {
    const bytes = readFileSync(/* turbopackIgnore: true */ absolute);
    return createHash("sha1").update(bytes).digest("hex");
  } catch {
    return null;
  }
}

function summaryFor(
  parsed: ParsedTemplateName,
  sets: Map<number, string>,
  lookupYear: number,
  root: string,
): OotpTemplateSummary {
  const setYear = parsed.year ?? lookupYear;
  const setName = sets.get(setYear) ?? sets.get(lookupYear) ?? null;
  const baseLabel = labelForPrefix(parsed.prefix);
  const label = setName && prefixKey(parsed.prefix) === "default" ? `${baseLabel} (${setName})` : setName ? `${baseLabel} · ${setName}` : baseLabel;
  let hasBack = false;
  const absolute = resolveInsideRoot(root, parsed.relativePath);
  if (absolute) {
    try {
      const xml = decodeOotpXmlBytes(readFileSync(/* turbopackIgnore: true */ absolute));
      hasBack = parseOotpXml(xml, templateIdFromRelativePath(parsed.relativePath)).hasBack;
    } catch {
      hasBack = false;
    }
  }
  return {
    id: templateIdFromRelativePath(parsed.relativePath),
    filename: parsed.filename,
    prefix: parsed.prefix,
    label,
    setName,
    year: parsed.year,
    yearStart: parsed.yearStart,
    yearEnd: parsed.yearEnd,
    kind: parsed.kind,
    hasBack,
  };
}

export function discoverTemplatesForSeason(
  season: number,
  yearMode: OotpYearMode = "season",
  root = ootpCardsRoot(),
): { available: boolean; lookupYear: number; templates: OotpTemplateSummary[] } {
  const files = listXmlFiles(root);
  const available = files.length > 0;
  const lookupYear = lookupYearForSeason(season, yearMode);
  if (!available) return { available: false, lookupYear, templates: [] };

  const sets = readSetsUsed(root);
  const matching = files.filter((file) => matchesYear(file, lookupYear));

  const bestByPrefix = new Map<string, ParsedTemplateName>();
  for (const file of matching) {
    const key = `${file.inHofFolder ? "hof:" : ""}${prefixKey(file.prefix)}`;
    const current = bestByPrefix.get(key) ?? null;
    if (betterMatch(file, current)) bestByPrefix.set(key, file);
  }

  const uniqueByHash = new Map<string, ParsedTemplateName>();
  for (const file of bestByPrefix.values()) {
    const hash = xmlHash(root, file.relativePath) ?? file.relativePath;
    const existing = uniqueByHash.get(hash);
    if (!existing || cleanlinessRank(file) < cleanlinessRank(existing)) {
      uniqueByHash.set(hash, file);
    }
  }

  const templates = [...uniqueByHash.values()]
    .map((file) => summaryFor(file, sets, lookupYear, root))
    .sort((left, right) => {
      const rank = cleanlinessRank({
        filename: left.filename,
        relativePath: left.id,
        prefix: left.prefix,
        year: left.year,
        yearStart: left.yearStart,
        yearEnd: left.yearEnd,
        kind: left.kind,
        inHofFolder: left.id.startsWith("HOF/"),
      }) - cleanlinessRank({
        filename: right.filename,
        relativePath: right.id,
        prefix: right.prefix,
        year: right.year,
        yearStart: right.yearStart,
        yearEnd: right.yearEnd,
        kind: right.kind,
        inHofFolder: right.id.startsWith("HOF/"),
      });
      if (rank !== 0) return rank;
      return left.label.localeCompare(right.label);
    });

  return { available: true, lookupYear, templates };
}

export function readTemplateXml(id: string, root = ootpCardsRoot()): { xml: string; relativePath: string } | null {
  const relativePath = id.toLowerCase().endsWith(".xml") ? id : `${id}.xml`;
  const absolute = resolveInsideRoot(root, relativePath);
  if (!absolute || !existsSync(/* turbopackIgnore: true */ absolute)) return null;
  try {
    if (!statSync(/* turbopackIgnore: true */ absolute).isFile()) return null;
    const xml = decodeOotpXmlBytes(readFileSync(/* turbopackIgnore: true */ absolute));
    return { xml, relativePath };
  } catch {
    return null;
  }
}
