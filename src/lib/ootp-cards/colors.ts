export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const HEX = /^#?[0-9a-fA-F]{3,8}$/;

/** Parse OOTP hex colors, including malformed values like `#11111`, `#00000`, `000000`. */
export function parseOotpColor(raw: string | null | undefined, fallback: RgbColor = { r: 17, g: 17, b: 17 }): RgbColor {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (!HEX.test(trimmed) && !/^#?[0-9a-fA-F]+$/.test(trimmed)) return fallback;

  let hex = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((ch) => ch + ch)
      .join("");
  } else if (hex.length === 4) {
    hex = hex
      .slice(0, 3)
      .split("")
      .map((ch) => ch + ch)
      .join("");
  } else if (hex.length === 5) {
    hex = hex.padEnd(6, hex[hex.length - 1] ?? "0");
  } else if (hex.length > 6) {
    hex = hex.slice(0, 6);
  } else if (hex.length < 6) {
    hex = hex.padEnd(6, "0");
  }

  const value = Number.parseInt(hex, 16);
  if (!Number.isFinite(value)) return fallback;
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

export function rgbToCss(color: RgbColor): string {
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
}

export function colorsEqual(left: RgbColor, right: RgbColor): boolean {
  return left.r === right.r && left.g === right.g && left.b === right.b;
}

export interface TeamPalette {
  name: string;
  nick: string;
  abbr: string;
  bg: string;
  text: string;
  jerseyMain: string;
  jerseySecondary: string;
  visor: string;
  leagueName: string;
  leagueAbbr: string;
  subLeagueName: string;
  subLeagueAbbr: string;
  leagueBg: string;
  leagueText: string;
}

const VINTAGE: TeamPalette = {
  name: "Historical",
  nick: "Club",
  abbr: "HC",
  bg: "#1d3f66",
  text: "#f4ecd9",
  jerseyMain: "#8f2d2d",
  jerseySecondary: "#c6a15b",
  visor: "#1c1612",
  leagueName: "Major League Baseball",
  leagueAbbr: "MLB",
  subLeagueName: "Major League",
  subLeagueAbbr: "ML",
  leagueBg: "#1d3f66",
  leagueText: "#f4ecd9",
};

const TEAMS: Record<string, TeamPalette> = {
  ATL: team("Atlanta", "Braves", "ATL", "#13274f", "#ffffff", "#ce1141", "#13274f", "#13274f", "NL", "National League"),
  BOS: team("Boston", "Red Sox", "BOS", "#0c2340", "#ffffff", "#bd3039", "#0c2340", "#0c2340", "AL", "American League"),
  SEA: team("Seattle", "Mariners", "SEA", "#0c2c56", "#ffffff", "#005c5c", "#0c2c56", "#0c2c56", "AL", "American League"),
  SFN: team("San Francisco", "Giants", "SF", "#fd5a1e", "#ffffff", "#000000", "#fd5a1e", "#000000", "NL", "National League"),
  SF: team("San Francisco", "Giants", "SF", "#fd5a1e", "#ffffff", "#000000", "#fd5a1e", "#000000", "NL", "National League"),
  NYY: team("New York", "Yankees", "NYY", "#0c2340", "#ffffff", "#0c2340", "#c4ced4", "#0c2340", "AL", "American League"),
  NYA: team("New York", "Yankees", "NYY", "#0c2340", "#ffffff", "#0c2340", "#c4ced4", "#0c2340", "AL", "American League"),
  LAD: team("Los Angeles", "Dodgers", "LAD", "#005a9c", "#ffffff", "#005a9c", "#ef3e42", "#ffffff", "NL", "National League"),
  LAN: team("Los Angeles", "Dodgers", "LAD", "#005a9c", "#ffffff", "#005a9c", "#ef3e42", "#ffffff", "NL", "National League"),
  CLE: team("Cleveland", "Guardians", "CLE", "#0c2340", "#ffffff", "#e31937", "#0c2340", "#0c2340", "AL", "American League"),
  DET: team("Detroit", "Tigers", "DET", "#0c2340", "#ffffff", "#0c2340", "#fa4616", "#0c2340", "AL", "American League"),
  PIT: team("Pittsburgh", "Pirates", "PIT", "#27251f", "#ffffff", "#fdb827", "#27251f", "#27251f", "NL", "National League"),
  CHC: team("Chicago", "Cubs", "CHC", "#0e3386", "#ffffff", "#0e3386", "#cc3433", "#0e3386", "NL", "National League"),
  CHA: team("Chicago", "White Sox", "CWS", "#27251f", "#ffffff", "#27251f", "#c4ced4", "#27251f", "AL", "American League"),
  CWS: team("Chicago", "White Sox", "CWS", "#27251f", "#ffffff", "#27251f", "#c4ced4", "#27251f", "AL", "American League"),
  HOU: team("Houston", "Astros", "HOU", "#002d62", "#ffffff", "#eb6e1f", "#002d62", "#002d62", "AL", "American League"),
  NYN: team("New York", "Mets", "NYM", "#002d72", "#ffffff", "#ff5910", "#002d72", "#002d72", "NL", "National League"),
  NYM: team("New York", "Mets", "NYM", "#002d72", "#ffffff", "#ff5910", "#002d72", "#002d72", "NL", "National League"),
  PHI: team("Philadelphia", "Phillies", "PHI", "#e81828", "#ffffff", "#e81828", "#002d72", "#002d72", "NL", "National League"),
  SDN: team("San Diego", "Padres", "SD", "#2f241d", "#ffffff", "#ffc425", "#2f241d", "#2f241d", "NL", "National League"),
  STL: team("St. Louis", "Cardinals", "STL", "#c41e3a", "#ffffff", "#c41e3a", "#0c2340", "#0c2340", "NL", "National League"),
  SLN: team("St. Louis", "Cardinals", "STL", "#c41e3a", "#ffffff", "#c41e3a", "#0c2340", "#0c2340", "NL", "National League"),
  TEX: team("Texas", "Rangers", "TEX", "#003278", "#ffffff", "#c0111f", "#003278", "#003278", "AL", "American League"),
  TOR: team("Toronto", "Blue Jays", "TOR", "#134a8e", "#ffffff", "#134a8e", "#1d2d5c", "#e8291c", "AL", "American League"),
  MIN: team("Minnesota", "Twins", "MIN", "#002b5c", "#ffffff", "#d31145", "#002b5c", "#002b5c", "AL", "American League"),
  BAL: team("Baltimore", "Orioles", "BAL", "#df4601", "#ffffff", "#000000", "#df4601", "#000000", "AL", "American League"),
  OAK: team("Oakland", "Athletics", "OAK", "#003831", "#ffffff", "#efb21e", "#003831", "#003831", "AL", "American League"),
  ANA: team("Anaheim", "Angels", "ANA", "#ba0021", "#ffffff", "#003263", "#ba0021", "#003263", "AL", "American League"),
  LAA: team("Los Angeles", "Angels", "LAA", "#ba0021", "#ffffff", "#003263", "#ba0021", "#003263", "AL", "American League"),
  ARI: team("Arizona", "Diamondbacks", "ARI", "#a71930", "#ffffff", "#e3d4ad", "#a71930", "#000000", "NL", "National League"),
  COL: team("Colorado", "Rockies", "COL", "#33006f", "#ffffff", "#c4ced4", "#33006f", "#000000", "NL", "National League"),
  MIA: team("Miami", "Marlins", "MIA", "#00a3e0", "#ffffff", "#ef3340", "#00a3e0", "#000000", "NL", "National League"),
  FLO: team("Florida", "Marlins", "FLO", "#00a3e0", "#ffffff", "#000000", "#00a3e0", "#000000", "NL", "National League"),
  MIL: team("Milwaukee", "Brewers", "MIL", "#12284b", "#ffffff", "#ffc52f", "#12284b", "#12284b", "NL", "National League"),
  CIN: team("Cincinnati", "Reds", "CIN", "#c6011f", "#ffffff", "#c6011f", "#000000", "#000000", "NL", "National League"),
  KCA: team("Kansas City", "Royals", "KC", "#004687", "#ffffff", "#004687", "#bd9b60", "#004687", "AL", "American League"),
  KC: team("Kansas City", "Royals", "KC", "#004687", "#ffffff", "#004687", "#bd9b60", "#004687", "AL", "American League"),
  TBA: team("Tampa Bay", "Rays", "TB", "#092c5c", "#ffffff", "#8fbce6", "#092c5c", "#092c5c", "AL", "American League"),
  TB: team("Tampa Bay", "Rays", "TB", "#092c5c", "#ffffff", "#8fbce6", "#092c5c", "#092c5c", "AL", "American League"),
  WAS: team("Washington", "Nationals", "WSH", "#ab0003", "#ffffff", "#14225a", "#ab0003", "#14225a", "NL", "National League"),
  WSN: team("Washington", "Nationals", "WSH", "#ab0003", "#ffffff", "#14225a", "#ab0003", "#14225a", "NL", "National League"),
};

function team(
  name: string,
  nick: string,
  abbr: string,
  bg: string,
  text: string,
  jerseyMain: string,
  jerseySecondary: string,
  visor: string,
  subAbbr: string,
  subName: string,
): TeamPalette {
  return {
    name,
    nick,
    abbr,
    bg,
    text,
    jerseyMain,
    jerseySecondary,
    visor,
    leagueName: "Major League Baseball",
    leagueAbbr: "MLB",
    subLeagueName: subName,
    subLeagueAbbr: subAbbr,
    leagueBg: subAbbr === "AL" ? "#041e42" : "#002d72",
    leagueText: "#ffffff",
  };
}

function normalizeTeamKey(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, " ");
}

export function paletteForTeam(teamName: string | undefined): TeamPalette {
  if (!teamName || !teamName.trim()) return VINTAGE;
  const raw = teamName.trim();
  const upper = raw.toUpperCase();
  if (TEAMS[upper]) return TEAMS[upper]!;

  const folded = normalizeTeamKey(raw);
  for (const palette of Object.values(TEAMS)) {
    const full = normalizeTeamKey(`${palette.name} ${palette.nick}`);
    if (folded === full || folded === normalizeTeamKey(palette.nick) || folded.endsWith(` ${normalizeTeamKey(palette.nick)}`)) {
      return palette;
    }
  }

  const parts = raw.split(/\s+/);
  const nick = parts.length > 1 ? parts[parts.length - 1]! : raw;
  const city = parts.length > 1 ? parts.slice(0, -1).join(" ") : raw;
  return {
    ...VINTAGE,
    name: city,
    nick,
    abbr: raw.slice(0, 3).toUpperCase(),
  };
}

export const VINTAGE_PALETTE = VINTAGE;
