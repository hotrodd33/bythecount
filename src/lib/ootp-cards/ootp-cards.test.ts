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
import { applyTrialpha, drawOotpCard } from "@/lib/ootp-cards/draw";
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
import type { OotpTemplateDescriptor } from "@/lib/ootp-cards/types";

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

interface FakeBitmap {
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
  pixels: Uint8ClampedArray;
}

interface DrawCall {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

class FakeCanvas {
  drawCalls: DrawCall[] = [];
  arcs: number[] = [];
  pixels: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(0);
  private _width = 0;
  private _height = 0;

  get width(): number {
    return this._width;
  }

  set width(value: number) {
    this._width = value;
    this.resetPixels();
  }

  get height(): number {
    return this._height;
  }

  set height(value: number) {
    this._height = value;
    this.resetPixels();
  }

  private resetPixels(): void {
    this.pixels = new Uint8ClampedArray(Math.max(1, this._width) * Math.max(1, this._height) * 4);
  }

  getContext(): CanvasRenderingContext2D {
    return createFakeContext(this);
  }

  resetPixelsIfNeeded(): void {
    const needed = Math.max(1, this._width) * Math.max(1, this._height) * 4;
    if (this.pixels.length !== needed) this.resetPixels();
  }
}

function createFakeContext(canvas: FakeCanvas): CanvasRenderingContext2D {
  const ctx = {
    canvas,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "12px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    drawImage(image: FakeBitmap | FakeCanvas, ...args: number[]) {
      let dx = 0;
      let dy = 0;
      let dw = "naturalWidth" in image ? image.naturalWidth : image.width;
      let dh = "naturalHeight" in image ? image.naturalHeight : image.height;
      if (args.length === 2) {
        dx = args[0] ?? 0;
        dy = args[1] ?? 0;
      } else if (args.length === 4) {
        dx = args[0] ?? 0;
        dy = args[1] ?? 0;
        dw = args[2] ?? dw;
        dh = args[3] ?? dh;
      } else if (args.length === 8) {
        dx = args[4] ?? 0;
        dy = args[5] ?? 0;
        dw = args[6] ?? dw;
        dh = args[7] ?? dh;
      }
      canvas.drawCalls.push({ dx, dy, dw, dh });
      const sourcePixels = "pixels" in image ? image.pixels : null;
      const sourceWidth = "naturalWidth" in image ? image.naturalWidth : image.width;
      const sourceHeight = "naturalHeight" in image ? image.naturalHeight : image.height;
      if (!sourcePixels || sourceWidth <= 0 || sourceHeight <= 0) return;
      canvas.resetPixelsIfNeeded();
      for (let y = 0; y < dh; y += 1) {
        for (let x = 0; x < dw; x += 1) {
          const sx = Math.min(sourceWidth - 1, Math.floor((x / Math.max(1, dw)) * sourceWidth));
          const sy = Math.min(sourceHeight - 1, Math.floor((y / Math.max(1, dh)) * sourceHeight));
          const si = (sy * sourceWidth + sx) * 4;
          const tx = Math.round(dx + x);
          const ty = Math.round(dy + y);
          if (tx < 0 || ty < 0 || tx >= canvas.width || ty >= canvas.height) continue;
          const di = (ty * canvas.width + tx) * 4;
          canvas.pixels[di] = sourcePixels[si] ?? 0;
          canvas.pixels[di + 1] = sourcePixels[si + 1] ?? 0;
          canvas.pixels[di + 2] = sourcePixels[si + 2] ?? 0;
          canvas.pixels[di + 3] = sourcePixels[si + 3] ?? 0;
        }
      }
    },
    getImageData(_x: number, _y: number, width: number, height: number) {
      canvas.resetPixelsIfNeeded();
      return { data: canvas.pixels, width, height };
    },
    putImageData(image: { data: Uint8ClampedArray }) {
      canvas.pixels = new Uint8ClampedArray(image.data);
    },
    clearRect() {},
    save() {},
    restore() {},
    translate() {},
    beginPath() {},
    rect() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {},
    fillText() {},
    scale() {},
    moveTo() {},
    quadraticCurveTo() {},
    closePath() {},
    arc(_x: number, _y: number, radius: number) {
      canvas.arcs.push(radius);
    },
    measureText(text: string) {
      return { width: text.length * 8 };
    },
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

function fakeBitmap(width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]): FakeBitmap {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = paint(x, y);
      const i = (y * width + x) * 4;
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = a;
    }
  }
  return { width, height, naturalWidth: width, naturalHeight: height, pixels };
}

function installCanvasMock(): () => void {
  const originalDocument = globalThis.document;
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement(tag: string) {
        if (tag === "canvas") return new FakeCanvas();
        throw new Error(`unexpected element ${tag}`);
      },
    },
  });
  return () => {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: originalDocument,
    });
  };
}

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

  it("keeps accurate 537x311 front and back crops when frame PNGs omit width and height", () => {
    const xml = `<PICTURE width="537" height="311">
      <ELEMENTS>
        <!-- Personal Data - Back -->
        <ELEMENT type="image" x="0" y="0" zorder="10" content="frame.png" />
        <ELEMENT type="image" x="12" y="28" width="198" height="220" content="PICTURE" zorder="0" />
        <ELEMENT type="image" x="21" y="235" zorder="50" align="center" content="TEAM_LOGO_60" />
        <ELEMENT type="text" x="10" y="270" width="200" height="24" content="[%PERSON_NAME]" zorder="5" />
        <ELEMENT type="text" x="240" y="40" width="280" height="80" content="[%SEASON_AB]" zorder="5" />
      </ELEMENTS>
    </PICTURE>`;
    const parsed = parseOotpXml(xml, "default_1995");
    expect(parsed.elements.find((element) => element.content === "frame.png")).toMatchObject({
      width: 0,
      height: 0,
    });
    expect(parsed.hasBack).toBe(true);
    expect(parsed.frontCrop.x).toBe(0);
    expect(parsed.frontCrop.width).toBeGreaterThanOrEqual(198);
    expect(parsed.frontCrop.width).toBeLessThanOrEqual(226);
    expect(parsed.backCrop).not.toBeNull();
    expect(parsed.backCrop?.x).toBeGreaterThanOrEqual(220);
    expect(parsed.frontCrop.height).toBeGreaterThan(200);
    expect(parsed.backCrop?.height).toBeGreaterThan(200);

    const withFrame = parseOotpXml(xml, "default_1995", { x: 0, y: 0, width: 537, height: 311 });
    expect(withFrame.hasBack).toBe(true);
    expect(withFrame.frontCrop.x).toBe(0);
    expect(withFrame.frontCrop.width).toBeGreaterThanOrEqual(198);
    expect(withFrame.frontCrop.width).toBeLessThanOrEqual(226);
    expect(withFrame.frontCrop.height).toBeGreaterThan(200);
    expect(withFrame.backCrop?.height).toBeGreaterThan(200);
    expect(withFrame.backCrop?.x).toBeGreaterThanOrEqual(220);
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
    expect(parseTemplateFilename("1986 Fleer_500_hr.xml", "1986 Fleer_500_hr.xml", false)).toMatchObject({
      prefix: "Fleer_500_hr",
      year: 1986,
      kind: "exact",
    });
  });

  it("does not leak space-separated 1986 Fleer templates into a 1995 season", () => {
    const root = fixtureRoot();
    writeXml(root, "default_1995.xml", SAMPLE_XML);
    writeXml(root, "1986 Fleer_500_hr.xml", SAMPLE_XML.replace("Front.PNG", "fleer-500.png"));
    writeXml(root, "1986 Fleer_3000_hits.xml", SAMPLE_XML.replace("Front.PNG", "fleer-hits.png"));
    writeXml(root, "1986 Fleer_300_wins.xml", SAMPLE_XML.replace("Front.PNG", "fleer-wins.png"));

    const season1995 = discoverTemplatesForSeason(1995, "season", root);
    expect(season1995.templates.some((template) => /Fleer/i.test(template.filename))).toBe(false);
    expect(season1995.templates.some((template) => template.filename === "default_1995.xml")).toBe(true);

    const season1986 = discoverTemplatesForSeason(1986, "season", root);
    expect(season1986.templates.some((template) => template.filename === "1986 Fleer_500_hr.xml")).toBe(true);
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

describe("card drawing for omitted sizes and trialpha", () => {
  it("draws a frame PNG with no width/height at the image natural dimensions", async () => {
    const restore = installCanvasMock();
    try {
      const xml = `<PICTURE width="223" height="311">
        <ELEMENTS>
          <ELEMENT type="image" x="0" y="0" zorder="10" content="frame.png" />
        </ELEMENTS>
      </PICTURE>`;
      const template = parseOotpXml(xml, "front_only") as OotpTemplateDescriptor;
      const canvas = new FakeCanvas();
      const frame = fakeBitmap(180, 250, () => [20, 40, 80, 255]);
      await drawOotpCard({
        canvas: canvas as unknown as HTMLCanvasElement,
        template,
        card: batter(),
        side: "front",
        photo: null,
        loadImage: async (filename) => (filename === "frame.png" ? (frame as unknown as CanvasImageSource) : null),
      });
      expect(canvas.drawCalls.some((call) => call.dw === 180 && call.dh === 250)).toBe(true);
    } finally {
      restore();
    }
  });

  it("draws TEAM_LOGO_60 with no width/height at 60x60", async () => {
    const restore = installCanvasMock();
    try {
      const xml = `<PICTURE width="223" height="311">
        <ELEMENTS>
          <ELEMENT type="image" x="21" y="235" zorder="50" content="TEAM_LOGO_60" />
        </ELEMENTS>
      </PICTURE>`;
      const template = parseOotpXml(xml, "logo_only");
      const canvas = new FakeCanvas();
      await drawOotpCard({
        canvas: canvas as unknown as HTMLCanvasElement,
        template,
        card: batter(),
        side: "front",
        photo: null,
        loadImage: async () => null,
      });
      expect(canvas.arcs.some((radius) => radius === 29)).toBe(true);
    } finally {
      restore();
    }
  });

  it("makes pure black multi-color trialpha pixels transparent and tints RGB channels", () => {
    const restore = installCanvasMock();
    try {
      const source = fakeBitmap(4, 1, (x) => {
        if (x === 0) return [0, 0, 0, 255];
        if (x === 1) return [255, 0, 0, 255];
        if (x === 2) return [0, 255, 0, 255];
        return [0, 0, 255, 255];
      });
      const tinted = applyTrialpha(
        source as unknown as CanvasImageSource,
        4,
        1,
        "#112233",
        "#445566",
        "#778899",
      ) as unknown as FakeCanvas;
      expect(tinted.pixels[3]).toBe(0);
      expect([tinted.pixels[4], tinted.pixels[5], tinted.pixels[6], tinted.pixels[7]]).toEqual([0x11, 0x22, 0x33, 255]);
      expect([tinted.pixels[8], tinted.pixels[9], tinted.pixels[10], tinted.pixels[11]]).toEqual([0x44, 0x55, 0x66, 255]);
      expect([tinted.pixels[12], tinted.pixels[13], tinted.pixels[14], tinted.pixels[15]]).toEqual([0x77, 0x88, 0x99, 255]);
    } finally {
      restore();
    }
  });
});
