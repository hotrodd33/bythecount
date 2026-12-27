import { describe, expect, it } from "vitest";
import { teamBannerLabel, teamPalette } from "@/lib/photos/team-palette";

describe("team palette", () => {
  it("resolves Retrosheet abbreviations and club names", () => {
    expect(teamPalette("ATL").primary).toBe("#13274f");
    expect(teamPalette("SEA").primary).toBe("#0c2c56");
    expect(teamPalette("New York Yankees").primary).toBe("#0c2340");
    expect(teamPalette("Atlanta Braves").secondary).toBe("#ce1141");
  });

  it("builds a short banner label from team or season", () => {
    expect(teamBannerLabel("ATL", 1995)).toBe("ATL");
    expect(teamBannerLabel("Seattle Mariners", 1997)).toBe("MARINERS");
    expect(teamBannerLabel(undefined, 1987)).toBe("1987");
  });
});
