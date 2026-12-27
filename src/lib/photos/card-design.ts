import { cardEraForSeason, cardEraLabel, type CardEra } from "@/lib/photos/era";

export const YEAR_CARD_YEARS = [
  1980, 1981, 1982, 1983, 1984, 1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996,
  1997, 1998, 1999,
] as const;

export type YearCardYear = (typeof YEAR_CARD_YEARS)[number];

export type YearCardDesignId = `y${YearCardYear}`;

export type CardDesignId = YearCardDesignId | CardEra;

export interface CardDesign {
  id: CardDesignId;
  season: number | null;
  label: string;
  className: string;
}

const YEAR_LABELS: Record<YearCardYear, string> = {
  1980: "1980 Pennant",
  1981: "1981 Cap",
  1982: "1982 Hockey Stick",
  1983: "1983 Circle",
  1984: "1984 Side Bar",
  1985: "1985 Diagonal",
  1986: "1986 Split",
  1987: "1987 Woodgrain",
  1988: "1988 Corner Slash",
  1989: "1989 Ribbon",
  1990: "1990 Geometric",
  1991: "1991 Pennant",
  1992: "1992 Confetti",
  1993: "1993 Gold Bar",
  1994: "1994 Color Wedges",
  1995: "1995 Stepped",
  1996: "1996 Rounded",
  1997: "1997 Gold Trim",
  1998: "1998 Silver Slash",
  1999: "1999 Diamond",
};

function isYearCardYear(season: number): season is YearCardYear {
  return Number.isInteger(season) && season >= 1980 && season <= 1999;
}

function yearDesignId(season: YearCardYear): YearCardDesignId {
  return `y${season}`;
}

export function getCardDesign(season: number): CardDesign {
  if (isYearCardYear(season)) {
    const id = yearDesignId(season);
    return {
      id,
      season,
      label: YEAR_LABELS[season],
      className: `player-card-${id}`,
    };
  }

  const era = cardEraForSeason(season);
  return {
    id: era,
    season: null,
    label: cardEraLabel(era),
    className: `player-card-${era}`,
  };
}

export function yearCardDesigns(): CardDesign[] {
  return YEAR_CARD_YEARS.map((season) => getCardDesign(season));
}
