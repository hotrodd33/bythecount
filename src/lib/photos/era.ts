export const CARD_ERAS = [
  "classic-1950s",
  "vintage-60s-70s",
  "woodgrain-1980s",
  "foil-1990s",
  "modern",
] as const;

export type CardEra = (typeof CARD_ERAS)[number];

/** Coarse fallback frames. Seasons 1980–1999 use year-specific layouts from getCardDesign. */
export function cardEraForSeason(season: number): CardEra {
  if (season < 1960) return "classic-1950s";
  if (season <= 1979) return "vintage-60s-70s";
  if (season <= 1989) return "woodgrain-1980s";
  if (season <= 2004) return "foil-1990s";
  return "modern";
}

export function cardEraLabel(era: CardEra): string {
  switch (era) {
    case "classic-1950s":
      return "1950s classic";
    case "vintage-60s-70s":
      return "1960s–70s vintage";
    case "woodgrain-1980s":
      return "1980s woodgrain";
    case "foil-1990s":
      return "1990s foil";
    case "modern":
      return "Modern";
    default: {
      const unreachable: never = era;
      return unreachable;
    }
  }
}
