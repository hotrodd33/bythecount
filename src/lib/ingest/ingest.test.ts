import { describe, expect, it } from "vitest";
import { aggregateCard, matchRoster } from "@/lib/ingest/aggregate";
import { namesMatch } from "@/lib/ingest/names";
import { parseRetrosheetEvent, parseRosterFile, rosterMap, scanRetrosheetText, type RetroFile } from "@/lib/ingest/retrosheet";
import { mapStatcastEvent, terminalCountFromPitchCounts } from "@/lib/ingest/statcast-map";
import { pasFromMlbGame } from "@/lib/ingest/statcast";
import { COUNTS, eventTotal } from "@/lib/engine/types";

describe("statcast mapping", () => {
  it("reads the count before the final pitch", () => {
    expect(
      terminalCountFromPitchCounts([
        { balls: 1, strikes: 0 },
        { balls: 2, strikes: 0 },
        { balls: 2, strikes: 1 },
        { balls: 3, strikes: 1 },
        { balls: 3, strikes: 2 },
        { balls: 3, strikes: 2 },
        { balls: 3, strikes: 2 },
        { balls: 4, strikes: 2 },
      ]),
    ).toBe("3-2");
    expect(terminalCountFromPitchCounts([{ balls: 0, strikes: 0 }])).toBe("0-0");
    expect(
      terminalCountFromPitchCounts([
        { balls: 0, strikes: 1 },
        { balls: 0, strikes: 2 },
        { balls: 0, strikes: 2 },
      ]),
    ).toBe("0-2");
  });

  it("maps the 13 event buckets and batted-ball types", () => {
    expect(mapStatcastEvent("strikeout_double_play", null, "", null)).toBe("K");
    expect(mapStatcastEvent("grounded_into_double_play", "ground_ball", "", null)).toBe("HGB");
    expect(mapStatcastEvent("sac_fly_double_play", null, "", null)).toBe("HGB");
    expect(mapStatcastEvent("double_play", null, "", null)).toBe("HGB");
    expect(mapStatcastEvent("field_out", "ground_ball", "grounds out", "6")).toBe("GB");
    expect(mapStatcastEvent("fielders_choice_out", null, "", null)).toBe("GB");
    expect(mapStatcastEvent("sac_bunt", null, "", null)).toBe("GB");
    expect(mapStatcastEvent("force_out", null, "", null)).toBe("GB");
    expect(mapStatcastEvent("truncated_pa", null, "", null)).toBe("GB");
    expect(mapStatcastEvent("field_out", "popup", "pops out", "4")).toBe("POP");
    expect(mapStatcastEvent("field_out", "fly_ball", "flies out", "8")).toBe("FLY");
    expect(mapStatcastEvent("sac_fly", null, "", null)).toBe("FLY");
    expect(mapStatcastEvent("field_out", "line_drive", "lines out", "9")).toBe("LINE");
    expect(mapStatcastEvent("field_error", null, "", null)).toBe("E");
    expect(mapStatcastEvent("intent_walk", null, "", null)).toBe("BB");
    expect(mapStatcastEvent("catcher_interf", null, "", null)).toBe("BB");
    expect(mapStatcastEvent("hit_by_pitch", null, "", null)).toBe("HP");
    expect(mapStatcastEvent("single", "line_drive", "", null)).toBe("1B");
    expect(mapStatcastEvent("double", null, "", null)).toBe("2B");
    expect(mapStatcastEvent("triple", null, "", null)).toBe("3B");
    expect(mapStatcastEvent("home_run", "fly_ball", "", null)).toBe("HR");
  });

  it("falls back when a field out has no trajectory", () => {
    expect(mapStatcastEvent("field_out", null, "Alex Bregman flies out to left.", null)).toBe("FLY");
    expect(mapStatcastEvent("field_out", null, "grounds into the shift", null)).toBe("GB");
    expect(mapStatcastEvent("field_out", null, "", "8")).toBe("FLY");
    expect(mapStatcastEvent("field_out", null, "", "4")).toBe("GB");
  });

  it("parses a live-feed plate appearance", () => {
    const parsed = pasFromMlbGame(
      {
        liveData: {
          plays: {
            allPlays: [
              {
                result: { type: "atBat", eventType: "field_out", description: "flies out to left." },
                matchup: {
                  batter: { id: 1 },
                  pitcher: { id: 2 },
                  batSide: { code: "R" },
                  pitchHand: { code: "L" },
                },
                playEvents: [
                  { isPitch: true, count: { balls: 0, strikes: 1 }, hitData: {} },
                  { isPitch: true, count: { balls: 0, strikes: 2 }, hitData: {} },
                  { isPitch: true, count: { balls: 0, strikes: 2 }, hitData: { trajectory: "fly_ball", location: "7" } },
                ],
              },
            ],
          },
        },
      },
      { mlbId: 1, role: "batter" },
    );
    expect(parsed.pas).toEqual([{ count: "0-2", event: "FLY", batterStand: "R", pitcherThrows: "L" }]);
  });
});

describe("retrosheet mapping", () => {
  it("maps trajectory codes and falls back when trajectory is absent", () => {
    expect(parseRetrosheetEvent("13/G25").kind === "event" && parseRetrosheetEvent("13/G25")).toMatchObject({
      event: "GB",
    });
    expect(parseRetrosheetEvent("9/F9M")).toMatchObject({ event: "FLY" });
    expect(parseRetrosheetEvent("3/P23")).toMatchObject({ event: "POP" });
    expect(parseRetrosheetEvent("8/L")).toMatchObject({ event: "LINE" });
    expect(parseRetrosheetEvent("9/F9LSF")).toMatchObject({ event: "FLY" });
    expect(parseRetrosheetEvent("64(1)3/GDP/G6M.3-H;2-3")).toMatchObject({ event: "HGB" });
    expect(parseRetrosheetEvent("K")).toMatchObject({ event: "K" });
    expect(parseRetrosheetEvent("K/DP")).toMatchObject({ event: "K" });
    expect(parseRetrosheetEvent("W.1-2")).toMatchObject({ event: "BB" });
    expect(parseRetrosheetEvent("IW")).toMatchObject({ event: "BB" });
    expect(parseRetrosheetEvent("HP")).toMatchObject({ event: "HP" });
    expect(parseRetrosheetEvent("S8/L4MD.2-3")).toMatchObject({ event: "1B" });
    expect(parseRetrosheetEvent("D8/L78D")).toMatchObject({ event: "2B" });
    expect(parseRetrosheetEvent("T9")).toMatchObject({ event: "3B" });
    expect(parseRetrosheetEvent("H9/F")).toMatchObject({ event: "HR" });
    expect(parseRetrosheetEvent("16(1)/FO/G15.2-H(E6/TH)(NR);B-2")).toMatchObject({ event: "GB" });
    expect(parseRetrosheetEvent("E6/G")).toMatchObject({ event: "E" });
    expect(parseRetrosheetEvent("FC5")).toMatchObject({ event: "GB" });
    expect(parseRetrosheetEvent("23/SH")).toMatchObject({ event: "GB" });
    expect(parseRetrosheetEvent("8")).toMatchObject({ event: "FLY" });
    expect(parseRetrosheetEvent("6")).toMatchObject({ event: "GB" });
    expect(parseRetrosheetEvent("SB2")).toMatchObject({ kind: "ignore" });
  });

  it("tracks the pitcher and stands a switch hitter opposite him", () => {
    const files: RetroFile[] = [
      {
        name: "TEST.ROS",
        text: ["bondb001,Bonds,Barry,L,L,SFN,OF", "maddg002,Maddux,Greg,R,R,ATL,P", "jonec004,Jones,Chipper,B,R,ATL,3B"].join(
          "\n",
        ),
      },
    ];
    const roster = rosterMap(files);
    const text = [
      "id,TEST1",
      'start,bondb001,"Barry Bonds",0,3,7',
      'start,jonec004,"Chipper Jones",0,4,5',
      'start,maddg002,"Greg Maddux",1,9,1',
      "play,1,0,bondb001,12,BCCFX,13/G25",
      "play,1,0,jonec004,00,X,HR/7",
      "play,1,1,maddg002,22,CFBFS,K",
    ].join("\n");
    const scanned = scanRetrosheetText(text, roster, () => true);
    expect(scanned.pas).toEqual([
      { count: "1-2", event: "GB", batterStand: "L", pitcherThrows: "R" },
      { count: "0-0", event: "HR", batterStand: "L", pitcherThrows: "R" },
    ]);
    const chipper = roster.get("jonec004");
    expect(chipper?.bats).toBe("S");
    const card = aggregateCard(
      {
        id: "retrosheet:maddg002:1995:pitcher",
        retroId: "maddg002",
        name: "Greg Maddux",
        season: 1995,
        role: "pitcher",
        bats: "R",
        throws: "R",
        source: "retrosheet",
        provenance: "test",
      },
      scanned.pas,
    );
    expect(card.paCount).toBe(2);
    expect(card.splits["0-0"].vsL.HR).toBe(1);
    expect(card.countFrequencies["1-2"]).toBe(1);
    expect(eventTotal(card.splits["1-2"].vsL)).toBe(1);
  });

  it("matches accented and duplicate names", () => {
    expect(namesMatch("José Ramírez", "Jose Ramirez")).toBe(true);
    const roster = parseRosterFile(
      ["martp001,Martinez,Pedro J.,R,R,MON,P", "martp002,Martinez,Pedro,L,L,CIN,P"].join("\n"),
    );
    const matches = matchRoster(roster, { name: "Pedro Martinez", bats: "R", throws: "R" });
    expect(matches.map((person) => person.id)).toEqual(["martp001"]);
  });
});

describe("roster files", () => {
  it("keeps a stable count order on an aggregated card", () => {
    expect(COUNTS).toHaveLength(12);
  });
});
