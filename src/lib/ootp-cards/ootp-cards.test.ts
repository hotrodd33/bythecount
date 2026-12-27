import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { SAMPLE_CARDS } from "@/lib/data/sample";
import { computeCardCrops } from "@/lib/ootp-cards/crop";
import { decodeOotpXmlBytes } from "@/lib/ootp-cards/decode";
import {
  discoverTemplatesForSeason,
  lookupYearForSeason,
  parseSetsUsed,
  parseTemplateFilename,
} from "@/lib/ootp-cards/discover";
import { resolveOotpImage, resetImageIndexCache } from "@/lib/ootp-cards/images";
import { parseOotpXml, sortOotpElements } from "@/lib/ootp-cards/parse";
import {
  isSafeTemplateId,
  resolveInsideRoot,
  templateIdFromRelativePath,
} from "@/lib/ootp-cards/paths";
import { pngAlphaBounds } from "@/lib/ootp-cards/png-bounds";
import {
  buildTokenMap,
  deterministicRandomDigit,
  normalizeCardText,
  substituteTokens,
  textReferencesIncompatibleStats,
} from "@/lib/ootp-cards/tokens";
import type { PlayerCard } from "@/lib/engine/types";

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([length, typeBuf, data, crc]);
}

function writeRgbaPng(filePath: string, width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]): void {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = paint(x, y);
      const i = y * (width * 4 + 1) + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(filePath, png);
}

function fixtureRoot(): string {
  return mkdtempSync(path.join(tmpdir(), "ootp-cards-"));
}

function writeXml(root: string, relativePath: string, xml: string | Buffer): void {
  const absolute = path.join(root, relativePath);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, xml);
}

const SAMPLE_XML = `<?xml version="1.0" encoding="ISO-8859-1"?>
<PICTURE width="537" height="311">
  <ELEMENTS>
    <!-- Personal Data - Back -->
    <ELEMENT type="image" x="0" y="0" width="223" height="311" content="Front.PNG" zorder="1" />
    <ELEMENT type="image" x="12" y="28" width="198" height="220" content="PICTURE" zorder="0" />
    <element type="text" x="10" y="270" width="200" height="24" content="[%PERSON_NAME]" font="vera" font_y_size="14" font_x_size="12" zorder="5" has_team="1" />
    <ELEMENT type="image" x="226" y="0" width="311" height="311" content="Back.png" zorder="1" />
    <ELEMENT type="text" x="240" y="40" width="280" height="80" content="[%SEASON_AB]\\n[%SEASON_AVG]" zorder="5" />
    <ELEMENT type="text" x="240" y="140" width="280" height="80" content="[%SEASON_ERA]\\n[%SEASON_WHIP]" zorder="6" has_team="0" />
  </ELEMENTS>
</PICTURE>
`;

function batter(): PlayerCard {
  const card = SAMPLE_CARDS.find((item) => item.role === "batter");
  if (!card) throw new Error("missing batter sample");
  return card;
}

function pitcher(): PlayerCard {
  const card = SAMPLE_CARDS.find((item) => item.role === "pitcher");
  if (!card) throw new Error("missing pitcher sample");
  return card;
}

describe("OOTP XML decoding and parsing", () => {
  it("decodes valid UTF-8 and falls back to Latin-1", () => {
    const utf8 = Buffer.from("José Peña", "utf8");
    expect(decodeOotpXmlBytes(utf8)).toBe("José Peña");
    const latin1 = Buffer.from([0x4a, 0x6f, 0x73, 0xe9]);
    expect(decodeOotpXmlBytes(latin1)).toBe("José");
  });

  it("parses lowercase element tags, has_team, and zorder sorting", () => {
    const parsed = parseOotpXml(SAMPLE_XML, "default_1986");
    expect(parsed.width).toBe(537);
    expect(parsed.height).toBe(311);
    expect(parsed.elements).toHaveLength(6);
    expect(parsed.elements[0]?.content).toBe("PICTURE");
    expect(parsed.elements[0]?.zorder).toBe(0);
    const named = parsed.elements.find((element) => element.type === "text" && element.content.includes("PERSON_NAME"));
    expect(named?.type).toBe("text");
    if (named?.type === "text") expect(named.hasTeam).toBe(true);
    const pitcherBlock = parsed.elements.find((element) => element.content.includes("SEASON_ERA"));
    expect(pitcherBlock?.hasTeam).toBe(false);
    expect(parsed.comments.some((comment) => /back/i.test(comment))).toBe(true);
  });

  it("keeps document order when zorder ties", () => {
    const sorted = sortOotpElements([
      {
        type: "text",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        zorder: 2,
        documentOrder: 3,
        content: "b",
        hasTeam: null,
        font: "vera",
        fontColor: "#000",
        fontBgColor: null,
        fontXSize: 10,
        fontYSize: 10,
        align: "left",
        valign: "top",
        strLength: null,
        shadowed: false,
      },
      {
        type: "text",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        zorder: 2,
        documentOrder: 1,
        content: "a",
        hasTeam: null,
        font: "vera",
        fontColor: "#000",
        fontBgColor: null,
        fontXSize: 10,
        fontYSize: 10,
        align: "left",
        valign: "top",
        strLength: null,
        shadowed: false,
      },
    ]);
    expect(sorted.map((element) => element.content)).toEqual(["a", "b"]);
  });
});

describe("front and back crop computation", () => {
  it("splits a 537x311 canvas into left front and right back", () => {
    const parsed = parseOotpXml(SAMPLE_XML, "default_1986");
    expect(parsed.hasBack).toBe(true);
    expect(parsed.frontCrop.x).toBe(0);
    expect(parsed.frontCrop.width).toBeGreaterThanOrEqual(198);
    expect(parsed.frontCrop.width).toBeLessThanOrEqual(226);
    expect(parsed.backCrop).not.toBeNull();
    expect(parsed.backCrop?.x).toBeGreaterThanOrEqual(220);
  });

  it("treats narrow canvases as front-only", () => {
    const xml = `<PICTURE width="333" height="230"><ELEMENTS>
      <ELEMENT type="image" x="0" y="0" width="333" height="230" content="front.png" zorder="0" />
    </ELEMENTS></PICTURE>`;
    const parsed = parseOotpXml(xml, "default_1955");
    expect(parsed.hasBack).toBe(false);
    expect(parsed.backCrop).toBeNull();
    expect(parsed.frontCrop).toEqual({ x: 0, y: 0, width: 333, height: 230 });
  });

  it("uses PNG alpha bounds when a frame image is available", () => {
    const root = fixtureRoot();
    const pngPath = path.join(root, "frame.png");
    writeRgbaPng(pngPath, 20, 10, (x) => (x < 8 || x > 12 ? [20, 40, 80, 255] : [0, 0, 0, 0]));
    const bounds = pngAlphaBounds(readFileSync(pngPath));
    expect(bounds).toEqual({ x: 0, y: 0, width: 20, height: 10 });
    const crops = computeCardCrops({
      width: 537,
      height: 311,
      elements: parseOotpXml(SAMPLE_XML, "x").elements,
      comments: ["Personal Data - Back"],
      frameBounds: { x: 0, y: 10, width: 537, height: 280 },
    });
    expect(crops.hasBack).toBe(true);
    expect(crops.backCrop?.height).toBeGreaterThan(200);
  });
});

describe("year resolution and SetsUsed labeling", () => {
  it("parses exact years, ranges, and undated names", () => {
    expect(parseTemplateFilename("default_1986.xml", "default_1986.xml", false)).toMatchObject({
      prefix: "default",
      year: 1986,
      kind: "exact",
    });
    expect(parseTemplateFilename("default_1871-1886.xml", "default_1871-1886.xml", false)).toMatchObject({
      kind: "range",
      yearStart: 1871,
      yearEnd: 1886,
    });
    expect(parseTemplateFilename("default.xml", "default.xml", false)?.kind).toBe("undated");
  });

  it("reads SetsUsed.txt labels and prefers exact year over the narrowest range", () => {
    const root = fixtureRoot();
    writeXml(root, "default_1871-1886.xml", SAMPLE_XML);
    writeXml(root, "default_1880-1886.xml", SAMPLE_XML.replace("Front.PNG", "range-narrow.png"));
    writeXml(root, "default_1986.xml", SAMPLE_XML.replace("Front.PNG", "exact.png"));
    writeXml(root, "default.xml", SAMPLE_XML.replace("Front.PNG", "undated.png"));
    writeFileSync(path.join(root, "SetsUsed.txt"), "1986 1987 Topps\n1987: 1988 Score\n");

    const sets = parseSetsUsed("1986 1987 Topps\n1987: 1988 Score\n");
    expect(sets.get(1986)).toBe("1987 Topps");
    expect(sets.get(1987)).toBe("1988 Score");

    const exact = discoverTemplatesForSeason(1986, "season", root);
    expect(exact.available).toBe(true);
    expect(exact.templates[0]?.filename).toBe("default_1986.xml");
    expect(exact.templates[0]?.label).toContain("1987 Topps");

    const range = discoverTemplatesForSeason(1884, "season", root);
    expect(range.templates[0]?.filename).toBe("default_1880-1886.xml");
  });

  it("dedupes byte-identical variants and prefers HOF folder files", () => {
    const root = fixtureRoot();
    writeXml(root, "default_1986.xml", SAMPLE_XML);
    writeXml(root, "all_star_1986.xml", SAMPLE_XML);
    writeXml(root, "cy_young_award_1986.xml", SAMPLE_XML.replace("PICTURE", "PICTURE"));
    writeXml(root, "1986 Fleer_1986.xml", SAMPLE_XML.replace("Front.PNG", "fleer.png"));
    writeXml(root, "hof_1986.xml", SAMPLE_XML.replace("Front.PNG", "root-hof.png"));
    mkdirSync(path.join(root, "HOF"), { recursive: true });
    writeXml(root, "HOF/hof_1986.xml", SAMPLE_XML.replace("Front.PNG", "hof-folder.png"));

    const result = discoverTemplatesForSeason(1986, "season", root);
    const labels = result.templates.map((template) => template.label);
    expect(labels.some((label) => label.startsWith("Default"))).toBe(true);
    expect(result.templates.filter((template) => template.filename === "all_star_1986.xml")).toHaveLength(0);
    expect(result.templates.some((template) => template.id === "HOF/hof_1986")).toBe(true);
    expect(result.templates.some((template) => template.id === "hof_1986")).toBe(false);
    expect(result.templates.some((template) => /Fleer/i.test(template.label) || /Fleer/i.test(template.prefix))).toBe(true);
  });

  it("supports printed-set year lookup as season minus one from 1948 on", () => {
    expect(lookupYearForSeason(1987, "season")).toBe(1987);
    expect(lookupYearForSeason(1987, "printed")).toBe(1986);
    expect(lookupYearForSeason(1947, "printed")).toBe(1947);
  });
});

describe("token substitution and stat hiding", () => {
  it("fills computable batter stats and leaves unavailable counting stats dashed", () => {
    const tokens = buildTokenMap(batter());
    expect(tokens.PERSON_NAME).toBe(batter().name);
    expect(tokens.SEASON_AB).not.toBe("—");
    expect(tokens.SEASON_AVG).toMatch(/^\.\d{3}$|^1\.\d{3}$/);
    expect(tokens.SEASON_R).toBe("—");
    expect(tokens.SEASON_RBI).toBe("—");
    expect(tokens.SEASON_SB).toBe("—");
    expect(tokens.SEASON1_G).toBe("");
    expect(tokens.RANDOM_NUMBER).toBe(deterministicRandomDigit(batter().id, batter().season));
  });

  it("aliases pack typos and hides incompatible hitter/pitcher blocks", () => {
    const tokens = buildTokenMap(pitcher());
    expect(substituteTokens("[%CAREER-L] [%TEAM__BALLCAPS_VISOR_COLOR] [%SEASON_YEAR22]", tokens)).toContain("—");
    expect(textReferencesIncompatibleStats("[%SEASON_ERA] [%SEASON_WHIP]", "batter")).toBe(true);
    expect(textReferencesIncompatibleStats("[%SEASON_AB] [%SEASON_AVG]", "pitcher")).toBe(true);
    expect(textReferencesIncompatibleStats("[%SEASON_HA] [%SEASON_K]", "pitcher")).toBe(false);
    expect(textReferencesIncompatibleStats("[%PERSON_NAME]", "batter")).toBe(false);
  });

  it("collapses consecutive empty line breaks", () => {
    expect(normalizeCardText("A\\n\\nB", null)).toBe("A\nB");
    expect(normalizeCardText("A\\n \\nB", null)).toBe("A\n \nB");
  });

  it("returns the same random digit for the same player and season", () => {
    expect(deterministicRandomDigit("abc", 1995)).toBe(deterministicRandomDigit("abc", 1995));
    expect(deterministicRandomDigit("abc", 1995)).toMatch(/^[0-9]$/);
  });
});

describe("path traversal and case-insensitive images", () => {
  it("rejects unsafe template ids and resolved paths", () => {
    const root = fixtureRoot();
    expect(isSafeTemplateId("default_1986")).toBe(true);
    expect(isSafeTemplateId("HOF/hof_1986")).toBe(true);
    expect(isSafeTemplateId("../secret")).toBe(false);
    expect(isSafeTemplateId("HOF/../../etc/passwd")).toBe(false);
    expect(resolveInsideRoot(root, "../secret.xml")).toBeNull();
    expect(resolveInsideRoot(root, "/etc/passwd")).toBeNull();
    expect(templateIdFromRelativePath("HOF/hof_1986.xml")).toBe("HOF/hof_1986");
  });

  it("resolves image filenames case-insensitively and blocks traversal", () => {
    const root = fixtureRoot();
    const images = path.join(root, "images");
    mkdirSync(images, { recursive: true });
    writeFileSync(path.join(images, "Front.PNG"), "png");
    resetImageIndexCache();
    expect(resolveOotpImage("front.png", images)).toBe(path.resolve(images, "Front.PNG"));
    expect(resolveOotpImage("../Front.PNG", images)).toBeNull();
    expect(resolveOotpImage("missing.png", images)).toBeNull();
  });
});
