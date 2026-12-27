import { describe, expect, it } from "vitest";
import { parseVoice } from "@/lib/voice/parse";

describe("parseVoice", () => {
  it("reads a comma-separated one-shot call", () => {
    expect(parseVoice("412, 68, 805", "oneshot")).toEqual({
      kind: "oneshot",
      rolls: [412, 68, 805],
    });
  });

  it("reads spoken dice, including four twelve and eight oh five", () => {
    expect(parseVoice("four twelve, sixty-eight, eight oh five", "oneshot")).toEqual({
      kind: "oneshot",
      rolls: [412, 68, 805],
    });
    expect(parseVoice("four hundred twelve sixty eight eight hundred five", "oneshot")).toEqual({
      kind: "oneshot",
      rolls: [412, 68, 805],
    });
    expect(parseVoice("412 68 805", "oneshot")).toEqual({
      kind: "oneshot",
      rolls: [412, 68, 805],
    });
  });

  it("reads one step roll, including leading zeros", () => {
    expect(parseVoice("eight oh five", "step")).toEqual({ kind: "step", roll: 805 });
    expect(parseVoice("sixty eight", "step")).toEqual({ kind: "step", roll: 68 });
    expect(parseVoice("00", "step")).toEqual({ kind: "step", roll: 0 });
    expect(parseVoice("999", "step")).toEqual({ kind: "step", roll: 999 });
  });

  it("recognizes table commands before numbers", () => {
    expect(parseVoice("undo", "step")).toEqual({ kind: "command", command: "undo" });
    expect(parseVoice("repeat", "oneshot")).toEqual({ kind: "command", command: "repeat" });
    expect(parseVoice("reset", "step")).toEqual({ kind: "command", command: "reset" });
    expect(parseVoice("roll for me", "oneshot")).toEqual({ kind: "command", command: "roll" });
    expect(parseVoice("switch mode", "step")).toEqual({ kind: "command", command: "switch" });
  });

  it("does not treat a numbered roll as a command", () => {
    expect(parseVoice("roll 412", "step")).toEqual({ kind: "step", roll: 412 });
  });

  it("rejects a card roll above 99 when it is the middle one-shot number", () => {
    expect(parseVoice("412, 100, 805", "oneshot").kind).toBe("invalid");
  });
});
