export interface TeamPalette {
  primary: string;
  secondary: string;
  ink: string;
}

const DEFAULT_PALETTE: TeamPalette = {
  primary: "#1d3f66",
  secondary: "#8f2d2d",
  ink: "#f7f1e4",
};

const TEAM_PALETTES: Record<string, TeamPalette> = {
  ARI: { primary: "#a71930", secondary: "#e3d4ad", ink: "#f7f1e4" },
  ATL: { primary: "#13274f", secondary: "#ce1141", ink: "#f7f1e4" },
  BAL: { primary: "#df4601", secondary: "#000000", ink: "#f7f1e4" },
  BOS: { primary: "#bd3039", secondary: "#0c2340", ink: "#f7f1e4" },
  CAL: { primary: "#ba0021", secondary: "#003263", ink: "#f7f1e4" },
  ANA: { primary: "#ba0021", secondary: "#003263", ink: "#f7f1e4" },
  CHA: { primary: "#27251f", secondary: "#c4ced4", ink: "#f7f1e4" },
  CHN: { primary: "#0e3386", secondary: "#cc3433", ink: "#f7f1e4" },
  CIN: { primary: "#c6011f", secondary: "#000000", ink: "#f7f1e4" },
  CLE: { primary: "#0c2340", secondary: "#e31937", ink: "#f7f1e4" },
  COL: { primary: "#33006f", secondary: "#c4ced4", ink: "#f7f1e4" },
  DET: { primary: "#0c2340", secondary: "#fa4616", ink: "#f7f1e4" },
  FLO: { primary: "#00a3e0", secondary: "#ef3340", ink: "#041e42" },
  HOU: { primary: "#002d62", secondary: "#eb6e1f", ink: "#f7f1e4" },
  KCA: { primary: "#004687", secondary: "#bd9b60", ink: "#f7f1e4" },
  LAN: { primary: "#005a9c", secondary: "#ef3e42", ink: "#f7f1e4" },
  MIL: { primary: "#12284b", secondary: "#ffc52f", ink: "#f7f1e4" },
  MIN: { primary: "#002b5c", secondary: "#d31145", ink: "#f7f1e4" },
  MON: { primary: "#003087", secondary: "#e4002b", ink: "#f7f1e4" },
  NYA: { primary: "#0c2340", secondary: "#c4ced4", ink: "#f7f1e4" },
  NYN: { primary: "#002d72", secondary: "#ff5910", ink: "#f7f1e4" },
  OAK: { primary: "#003831", secondary: "#efb21e", ink: "#f7f1e4" },
  PHI: { primary: "#e81828", secondary: "#002d72", ink: "#f7f1e4" },
  PIT: { primary: "#27251f", secondary: "#fdb827", ink: "#f7f1e4" },
  SDN: { primary: "#2f241d", secondary: "#ffc425", ink: "#f7f1e4" },
  SEA: { primary: "#0c2c56", secondary: "#005c5c", ink: "#f7f1e4" },
  SFN: { primary: "#fd5a1e", secondary: "#27251f", ink: "#f7f1e4" },
  SLN: { primary: "#c41e3a", secondary: "#0c2340", ink: "#f7f1e4" },
  TBA: { primary: "#092c5c", secondary: "#8fbce6", ink: "#f7f1e4" },
  TEX: { primary: "#003278", secondary: "#c0111f", ink: "#f7f1e4" },
  TOR: { primary: "#134a8e", secondary: "#1d2d5c", ink: "#f7f1e4" },
  WAS: { primary: "#ab0003", secondary: "#14225a", ink: "#f7f1e4" },
};

const TEAM_NAME_KEYS: Array<[RegExp, string]> = [
  [/diamondback/i, "ARI"],
  [/brave/i, "ATL"],
  [/oriole/i, "BAL"],
  [/red sox/i, "BOS"],
  [/angel/i, "CAL"],
  [/white sox/i, "CHA"],
  [/cub/i, "CHN"],
  [/reds?\b/i, "CIN"],
  [/guardian|indian/i, "CLE"],
  [/rockie/i, "COL"],
  [/tiger/i, "DET"],
  [/marlin/i, "FLO"],
  [/astro/i, "HOU"],
  [/royal/i, "KCA"],
  [/dodger/i, "LAN"],
  [/brewer/i, "MIL"],
  [/twin/i, "MIN"],
  [/expo/i, "MON"],
  [/yankee/i, "NYA"],
  [/met/i, "NYN"],
  [/athletic/i, "OAK"],
  [/phillie/i, "PHI"],
  [/pirate/i, "PIT"],
  [/padre/i, "SDN"],
  [/mariner/i, "SEA"],
  [/giant/i, "SFN"],
  [/cardinal/i, "SLN"],
  [/ray/i, "TBA"],
  [/ranger/i, "TEX"],
  [/blue jay/i, "TOR"],
  [/national/i, "WAS"],
];

export function teamPalette(team?: string): TeamPalette {
  if (!team) return DEFAULT_PALETTE;
  const trimmed = team.trim();
  const direct = TEAM_PALETTES[trimmed.toUpperCase()];
  if (direct) return direct;
  for (const [pattern, key] of TEAM_NAME_KEYS) {
    if (pattern.test(trimmed)) {
      const palette = TEAM_PALETTES[key];
      if (palette) return palette;
    }
  }
  return DEFAULT_PALETTE;
}

export function teamBannerLabel(team: string | undefined, season: number): string {
  if (!team) return String(season);
  const trimmed = team.trim();
  if (trimmed.length <= 4) return trimmed.toUpperCase();
  const words = trimmed.split(/\s+/);
  const last = words[words.length - 1];
  return (last ?? trimmed).slice(0, 10).toUpperCase();
}
