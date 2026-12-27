import { describe, expect, it } from "vitest";
import {
  cardStatSheet,
  countDistribution,
  eventsForSide,
  eventShareRows,
  lineFromEvents,
  playerIdLabel,
  playerSourceLinks,
} from "@/lib/engine/card-stats";
import { SAMPLE_CARDS } from "@/lib/data/sample";
import {
  blankFrequencies,
  blankSplits,
  emptyEvents,
  eventTotal,
  finalizeCard,
  type EventCounts,
  type PlayerCard,
} from "@/lib/engine/types";

function paint(events: Partial<EventCounts>): EventCounts {
  return { ...emptyEvents(), ...events };
}

function makeCard(paintCard: (card: PlayerCard) => void, extras: Partial<PlayerCard> = {}): PlayerCard {
  const card: PlayerCard = {
    id: "test-card",
    name: "Test Player",
    season: 2024,
    role: "batter",
    bats: "R",
    throws: "R",
    source: "statcast",
    paCount: 0,
    countFrequencies: blankFrequencies(),
    splits: blankSplits(),
    provenance: "test",
    ...extras,
  };
  paintCard(card);
  return finalizeCard(card);
}

describe("lineFromEvents", () => {
  it("computes the overall slash line from event counts", () => {
    const line = lineFromEvents(
      paint({
        K: 20,
        GB: 15,
        FLY: 10,
        BB: 8,
        HP: 2,
        "1B": 18,
        "2B": 6,
        "3B": 1,
        HR: 5,
        E: 1,
      }),
    );
    expect(line.pa).toBe(86);
    expect(line.ab).toBe(76);
    expect(line.h).toBe(30);
    expect(line.singles).toBe(18);
    expect(line.doubles).toBe(6);
    expect(line.triples).toBe(1);
    expect(line.hr).toBe(5);
    expect(line.bb).toBe(8);
    expect(line.hp).toBe(2);
    expect(line.k).toBe(20);
    expect(line.tb).toBe(18 + 12 + 3 + 20);
    expect(line.ba).toBeCloseTo(30 / 76);
    expect(line.obp).toBeCloseTo((30 + 8 + 2) / 86);
    expect(line.slg).toBeCloseTo(53 / 76);
    expect(line.ops).toBeCloseTo((30 + 8 + 2) / 86 + 53 / 76);
    expect(line.iso).toBeCloseTo(53 / 76 - 30 / 76);
    expect(line.kRate).toBeCloseTo(20 / 86);
    expect(line.bbRate).toBeCloseTo(8 / 86);
    expect(line.hrRate).toBeCloseTo(5 / 86);
    expect(line.babip).toBeCloseTo((30 - 5) / (76 - 20 - 5));
    expect(line.battedBallOuts).toBe(25);
    expect(line.gbRate).toBeCloseTo(15 / 25);
    expect(line.fbRate).toBeCloseTo(10 / 25);
  });

  it("returns null rate stats when there are no at-bats", () => {
    const walks = lineFromEvents(paint({ BB: 4, HP: 1 }));
    expect(walks.pa).toBe(5);
    expect(walks.ab).toBe(0);
    expect(walks.ba).toBeNull();
    expect(walks.slg).toBeNull();
    expect(walks.ops).toBeNull();
    expect(walks.iso).toBeNull();
    expect(walks.babip).toBeNull();
    expect(walks.obp).toBe(1);
    expect(walks.bbRate).toBeCloseTo(4 / 5);
  });

  it("returns null rates when there are no plate appearances", () => {
    const empty = lineFromEvents(emptyEvents());
    expect(empty.pa).toBe(0);
    expect(empty.ab).toBe(0);
    expect(empty.ba).toBeNull();
    expect(empty.obp).toBeNull();
    expect(empty.slg).toBeNull();
    expect(empty.ops).toBeNull();
    expect(empty.kRate).toBeNull();
    expect(empty.bbRate).toBeNull();
    expect(empty.hrRate).toBeNull();
    expect(empty.babip).toBeNull();
    expect(empty.gbRate).toBeNull();
    expect(empty.fbRate).toBeNull();
  });

  it("leaves BABIP null when every at-bat is a strikeout or home run", () => {
    const line = lineFromEvents(paint({ K: 7, HR: 3 }));
    expect(line.ab).toBe(10);
    expect(line.babip).toBeNull();
    expect(line.ba).toBeCloseTo(0.3);
  });
});

describe("cardStatSheet", () => {
  it("splits vs left and vs right and keeps overall as the sum", () => {
    const card = makeCard((draft) => {
      draft.splits["0-0"].vsL = paint({ "1B": 4, BB: 1, K: 2 });
      draft.splits["1-2"].vsL = paint({ HR: 1, FLY: 2 });
      draft.splits["0-1"].vsR = paint({ "2B": 3, GB: 5, BB: 2 });
      draft.splits["3-2"].vsR = paint({ K: 4, HP: 1 });
    });
    const sheet = cardStatSheet(card);
    expect(sheet.vsL.pa).toBe(10);
    expect(sheet.vsR.pa).toBe(15);
    expect(sheet.overall.pa).toBe(25);
    expect(sheet.overall.pa).toBe(card.paCount);
    expect(sheet.vsL.h).toBe(5);
    expect(sheet.vsR.h).toBe(3);
    expect(sheet.overall.h).toBe(8);
    expect(sheet.vsL.hr).toBe(1);
    expect(sheet.vsR.doubles).toBe(3);
    expect(eventTotal(eventsForSide(card, "overall"))).toBe(25);
    expect(sheet.vsL.ba).toBeCloseTo(5 / 9);
    expect(sheet.vsR.ab).toBe(12);
  });

  it("keeps an empty handedness split at zero without inventing rates", () => {
    const card = makeCard((draft) => {
      draft.splits["2-2"].vsR = paint({ K: 3, "1B": 2 });
    });
    const sheet = cardStatSheet(card);
    expect(sheet.vsL.pa).toBe(0);
    expect(sheet.vsL.ba).toBeNull();
    expect(sheet.vsL.obp).toBeNull();
    expect(sheet.vsR.pa).toBe(5);
    expect(sheet.overall.pa).toBe(5);
  });
});

describe("source tables", () => {
  it("reports count shares that sum to the card PA total", () => {
    const card = makeCard((draft) => {
      draft.splits["0-0"].vsL = paint({ BB: 2 });
      draft.splits["3-2"].vsR = paint({ K: 6 });
    });
    const rows = countDistribution(card);
    expect(rows).toHaveLength(12);
    expect(rows.reduce((sum, row) => sum + row.pa, 0)).toBe(8);
    expect(rows.find((row) => row.count === "0-0")?.share).toBeCloseTo(2 / 8);
    expect(rows.find((row) => row.count === "1-1")?.pa).toBe(0);
    expect(rows.find((row) => row.count === "1-1")?.share).toBe(0);
  });

  it("lists all 13 events with vs L / vs R counts and percentages", () => {
    const card = makeCard((draft) => {
      draft.splits["0-0"].vsL = paint({ K: 1, HR: 1 });
      draft.splits["0-0"].vsR = paint({ K: 2, BB: 2 });
    });
    const rows = eventShareRows(cardStatSheet(card));
    expect(rows).toHaveLength(13);
    const strikeouts = rows.find((row) => row.code === "K");
    expect(strikeouts?.vsL).toBe(1);
    expect(strikeouts?.vsR).toBe(2);
    expect(strikeouts?.overall).toBe(3);
    expect(strikeouts?.vsLShare).toBeCloseTo(1 / 2);
    expect(strikeouts?.overallShare).toBeCloseTo(3 / 6);
  });
});

describe("shipped cards", () => {
  it("rebuilds every sample card from its split tables", () => {
    for (const card of SAMPLE_CARDS) {
      const sheet = cardStatSheet(card);
      expect(sheet.overall.pa).toBe(card.paCount);
      expect(sheet.vsL.pa + sheet.vsR.pa).toBe(card.paCount);
      expect(sheet.overall.ab).toBe(sheet.overall.pa - sheet.overall.bb - sheet.overall.hp);
      expect(sheet.overall.h).toBe(sheet.overall.singles + sheet.overall.doubles + sheet.overall.triples + sheet.overall.hr);
      if (sheet.overall.ab > 0) {
        expect(sheet.overall.ba).toBeCloseTo(sheet.overall.h / sheet.overall.ab);
      }
    }
  });

  it("matches Aaron Judge 2024 counting totals from the Statcast card", () => {
    const judge = SAMPLE_CARDS.find((card) => card.id === "statcast:592450:2024:batter");
    if (!judge) throw new Error("missing Judge card");
    const sheet = cardStatSheet(judge);
    expect(sheet.overall.pa).toBe(688);
    expect(sheet.vsL.pa).toBe(176);
    expect(sheet.vsR.pa).toBe(512);
    expect(sheet.overall.h).toBe(180);
    expect(sheet.overall.hr).toBe(58);
    expect(sheet.overall.bb).toBe(118);
    expect(sheet.overall.k).toBe(171);
    expect(sheet.overall.ba).toBeCloseTo(180 / 561);
  });
});

describe("player source links", () => {
  it("builds Savant and Baseball-Reference links from an MLBAM id", () => {
    const card = makeCard(() => undefined, { mlbId: 592450, retroId: "judga001" });
    expect(playerSourceLinks(card)).toEqual([
      { label: "Baseball Savant", href: "https://baseballsavant.mlb.com/savant-player/592450" },
      {
        label: "Baseball-Reference",
        href: "https://www.baseball-reference.com/redirect.fcgi?player=1&mlb_ID=592450",
      },
    ]);
    expect(playerIdLabel(card)).toBe("MLB 592450 · Retrosheet judga001");
  });

  it("omits external links when no MLBAM id is present", () => {
    const card = makeCard(() => undefined, { source: "retrosheet", retroId: "bondb001" });
    expect(playerSourceLinks(card)).toEqual([]);
    expect(playerIdLabel(card)).toBe("Retrosheet bondb001");
  });
});
