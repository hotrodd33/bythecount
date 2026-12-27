import { describe, expect, it } from "vitest";
import { YEAR_CARD_YEARS, getCardDesign, yearCardDesigns } from "@/lib/photos/card-design";

describe("getCardDesign", () => {
  it("maps every season from 1980 through 1999 to its own year template", () => {
    const designs = YEAR_CARD_YEARS.map((season) => getCardDesign(season));
    const ids = designs.map((design) => design.id);
    const labels = designs.map((design) => design.label);

    expect(designs).toHaveLength(20);
    expect(new Set(ids).size).toBe(20);
    expect(new Set(labels).size).toBe(20);

    for (const season of YEAR_CARD_YEARS) {
      const design = getCardDesign(season);
      expect(design.season).toBe(season);
      expect(design.id).toBe(`y${season}`);
      expect(design.className).toBe(`player-card-y${season}`);
      expect(design.label.startsWith(`${season} `)).toBe(true);
    }

    expect(getCardDesign(1986).label).toBe("1986 Split");
    expect(getCardDesign(1987).label).toBe("1987 Woodgrain");
    expect(getCardDesign(1990).label).toBe("1990 Geometric");
  });

  it("keeps neighboring 1980s and 1990s years visually distinct", () => {
    for (let season = 1980; season < 1999; season += 1) {
      expect(getCardDesign(season).id).not.toBe(getCardDesign(season + 1).id);
    }
  });

  it("falls back to era frames before 1980 and after 1999", () => {
    expect(getCardDesign(1956)).toMatchObject({
      id: "classic-1950s",
      season: null,
      label: "1950s classic",
    });
    expect(getCardDesign(1972)).toMatchObject({
      id: "vintage-60s-70s",
      season: null,
      label: "1960s–70s vintage",
    });
    expect(getCardDesign(1979).id).toBe("vintage-60s-70s");
    expect(getCardDesign(2000).id).toBe("foil-1990s");
    expect(getCardDesign(2001).id).toBe("foil-1990s");
    expect(getCardDesign(2004).id).toBe("foil-1990s");
    expect(getCardDesign(2005).id).toBe("modern");
    expect(getCardDesign(2024).id).toBe("modern");
  });

  it("exports the full 1980–1999 registry", () => {
    expect(yearCardDesigns().map((design) => design.season)).toEqual([...YEAR_CARD_YEARS]);
  });
});
