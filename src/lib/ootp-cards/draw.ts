import type { PlayerCard } from "@/lib/engine/types";
import { colorsEqual, parseOotpColor } from "@/lib/ootp-cards/draw-colors";
import { paletteForTeam } from "@/lib/ootp-cards/colors";
import { mapOotpFont, safeFontSizes } from "@/lib/ootp-cards/fonts";
import {
  buildTokenMap,
  LOGO_TOKEN,
  logoTokenSize,
  normalizeCardText,
  resolveColorToken,
  substituteTokens,
  textReferencesIncompatibleStats,
} from "@/lib/ootp-cards/tokens";
import type {
  CropRect,
  OotpCardSide,
  OotpElement,
  OotpImageElement,
  OotpTemplateDescriptor,
  OotpTextElement,
} from "@/lib/ootp-cards/types";
import { assertNever } from "@/lib/engine/types";

export interface DrawCardOptions {
  canvas: HTMLCanvasElement;
  template: OotpTemplateDescriptor;
  card: PlayerCard;
  side: OotpCardSide;
  photo: CanvasImageSource | null;
  loadImage: (filename: string) => Promise<CanvasImageSource | null>;
}

function cropForSide(template: OotpTemplateDescriptor, side: OotpCardSide): CropRect {
  if (side === "back" && template.backCrop) return template.backCrop;
  return template.frontCrop;
}

function shouldShowHasTeam(element: OotpElement, hasTeam: boolean): boolean {
  if (element.hasTeam === null) return true;
  return element.hasTeam === hasTeam;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export async function defaultLoadCardImage(filename: string): Promise<CanvasImageSource | null> {
  const encoded = filename
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return loadHtmlImage(`/api/ootp-cards/image/${encoded}`);
}

export function sourceWidth(source: CanvasImageSource): number {
  if ("naturalWidth" in source && Number(source.naturalWidth) > 0) return Number(source.naturalWidth);
  if ("width" in source) return Number(source.width) || 0;
  return 0;
}

export function sourceHeight(source: CanvasImageSource): number {
  if ("naturalHeight" in source && Number(source.naturalHeight) > 0) return Number(source.naturalHeight);
  if ("height" in source) return Number(source.height) || 0;
  return 0;
}

function resolveDrawSize(
  element: OotpImageElement,
  content: string,
  image: CanvasImageSource | null,
): { width: number; height: number } {
  const logoSize = logoTokenSize(content);
  const fallbackWidth = logoSize ?? (image ? sourceWidth(image) : 0);
  const fallbackHeight = logoSize ?? (image ? sourceHeight(image) : 0);
  return {
    width: element.width > 0 ? element.width : fallbackWidth,
    height: element.height > 0 ? element.height : fallbackHeight,
  };
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const sw = sourceWidth(source) || dw;
  const sh = sourceHeight(source) || dh;
  if (!sw || !sh || dw <= 0 || dh <= 0) return;
  const scale = Math.max(dw / sw, dh / sh);
  const cw = dw / scale;
  const ch = dh / scale;
  const sx = Math.max(0, (sw - cw) / 2);
  const sy = Math.max(0, (sh - ch) / 2);
  ctx.drawImage(source, sx, sy, cw, ch, dx, dy, dw, dh);
}

function drawSilhouette(ctx: CanvasRenderingContext2D, card: PlayerCard, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "#d9c9a3";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#3b3228";
  const cx = x + w / 2;
  ctx.beginPath();
  ctx.arc(cx, y + h * 0.28, Math.min(w, h) * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + w * 0.28, y + h * 0.48);
  ctx.quadraticCurveTo(cx, y + h * 0.38, x + w * 0.72, y + h * 0.48);
  ctx.lineTo(x + w * 0.78, y + h * 0.92);
  ctx.lineTo(x + w * 0.22, y + h * 0.92);
  ctx.closePath();
  ctx.fill();
  if (card.role === "pitcher") {
    ctx.beginPath();
    ctx.arc(x + w * 0.78, y + h * 0.5, Math.min(w, h) * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLogoBadge(
  ctx: CanvasRenderingContext2D,
  card: PlayerCard,
  x: number,
  y: number,
  w: number,
  h: number,
  league: boolean,
): void {
  const palette = paletteForTeam(card.team);
  const size = Math.min(w, h);
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, size / 2 - 1, 0, Math.PI * 2);
  ctx.fillStyle = league ? palette.leagueBg : palette.bg;
  ctx.fill();
  ctx.lineWidth = Math.max(1, size * 0.06);
  ctx.strokeStyle = league ? palette.leagueText : palette.jerseySecondary;
  ctx.stroke();
  ctx.fillStyle = league ? palette.leagueText : palette.text;
  ctx.font = `700 ${Math.max(8, size * 0.32)}px "Source Sans 3", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(league ? palette.leagueAbbr : palette.abbr, cx, cy + 0.5);
  ctx.restore();
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function applyTrialpha(
  source: CanvasImageSource,
  width: number,
  height: number,
  red: string,
  green: string,
  blue: string,
): HTMLCanvasElement {
  const offscreen = document.createElement("canvas");
  offscreen.width = Math.max(1, Math.round(width));
  offscreen.height = Math.max(1, Math.round(height));
  const ctx = offscreen.getContext("2d");
  if (!ctx) return offscreen;
  ctx.drawImage(source, 0, 0, offscreen.width, offscreen.height);
  const image = ctx.getImageData(0, 0, offscreen.width, offscreen.height);
  const data = image.data;
  const tintR = parseOotpColor(red);
  const tintG = parseOotpColor(green);
  const tintB = parseOotpColor(blue);
  const same = colorsEqual(tintR, tintG) && colorsEqual(tintG, tintB);

  for (let i = 0; i < data.length; i += 4) {
    const sr = data[i] ?? 0;
    const sg = data[i + 1] ?? 0;
    const sb = data[i + 2] ?? 0;
    const sa = data[i + 3] ?? 0;
    if (sa === 0) continue;
    if (same) {
      const mask = Math.max(sr, sg, sb) / 255;
      data[i] = tintR.r;
      data[i + 1] = tintR.g;
      data[i + 2] = tintR.b;
      data[i + 3] = Math.round(sa * mask);
    } else {
      const ar = sr / 255;
      const ag = sg / 255;
      const ab = sb / 255;
      const coverage = Math.min(1, ar + ag + ab);
      if (coverage <= 0) {
        data[i + 3] = 0;
      } else {
        data[i] = clampByte((tintR.r * ar + tintG.r * ag + tintB.r * ab) / coverage);
        data[i + 1] = clampByte((tintR.g * ar + tintG.g * ag + tintB.g * ab) / coverage);
        data[i + 2] = clampByte((tintR.b * ar + tintG.b * ag + tintB.b * ab) / coverage);
        data[i + 3] = Math.round(sa * coverage);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  return offscreen;
}

async function drawImageElement(
  ctx: CanvasRenderingContext2D,
  element: OotpImageElement,
  card: PlayerCard,
  photo: CanvasImageSource | null,
  tokens: Record<string, string>,
  loadImage: (filename: string) => Promise<CanvasImageSource | null>,
): Promise<void> {
  const content = substituteTokens(element.content, tokens).trim();
  if (!content || content.includes("[%")) return;

  if (/^PICTURE$/i.test(content)) {
    const pictureSize = resolveDrawSize(element, content, photo);
    if (photo) drawCover(ctx, photo, element.x, element.y, pictureSize.width, pictureSize.height);
    else drawSilhouette(ctx, card, element.x, element.y, pictureSize.width, pictureSize.height);
    return;
  }

  if (LOGO_TOKEN.test(content)) {
    const logoSize = resolveDrawSize(element, content, null);
    drawLogoBadge(ctx, card, element.x, element.y, logoSize.width, logoSize.height, /^LEAGUE_LOGO/i.test(content));
    return;
  }

  const image = await loadImage(content);
  if (!image) return;

  const drawSize = resolveDrawSize(element, content, image);
  if (drawSize.width <= 0 || drawSize.height <= 0) return;

  const hasTrialpha = Boolean(element.trialphaRed || element.trialphaGreen || element.trialphaBlue);
  if (hasTrialpha) {
    const red = resolveColorToken(element.trialphaRed ?? "#000000", tokens);
    const green = resolveColorToken(element.trialphaGreen ?? "#000000", tokens);
    const blue = resolveColorToken(element.trialphaBlue ?? "#000000", tokens);
    const tinted = applyTrialpha(image, drawSize.width, drawSize.height, red, green, blue);
    ctx.drawImage(tinted, element.x, element.y, drawSize.width, drawSize.height);
    return;
  }
  ctx.drawImage(image, element.x, element.y, drawSize.width, drawSize.height);
}

function drawTextElement(
  ctx: CanvasRenderingContext2D,
  element: OotpTextElement,
  card: PlayerCard,
  tokens: Record<string, string>,
): void {
  if (textReferencesIncompatibleStats(element.content, card.role)) return;
  const substituted = substituteTokens(element.content, tokens);
  const text = normalizeCardText(substituted, element.strLength);
  if (!text.trim()) return;

  const sizes = safeFontSizes(element.fontXSize, element.fontYSize);
  const font = mapOotpFont(element.font);
  const color = parseOotpColor(resolveColorToken(element.fontColor, tokens));
  const lines = text.split("\n");

  ctx.save();
  ctx.beginPath();
  ctx.rect(element.x, element.y, Math.max(1, element.width), Math.max(1, element.height));
  ctx.clip();

  if (element.fontBgColor) {
    const bg = parseOotpColor(resolveColorToken(element.fontBgColor, tokens));
    ctx.fillStyle = `rgb(${bg.r} ${bg.g} ${bg.b})`;
    ctx.fillRect(element.x, element.y, element.width, element.height);
  }

  let fontY = sizes.y;
  const scaleX = sizes.x / sizes.y;
  ctx.font = `${font.style} ${font.weight} ${fontY}px ${font.family}`;
  ctx.textBaseline = "alphabetic";

  const measure = () => Math.max(...lines.map((line) => ctx.measureText(line).width * scaleX), 0);
  let textWidth = measure();
  const textHeight = lines.length * fontY * 1.05;
  if ((element.align === "fit" || element.align === "shrink") && textWidth > element.width && textWidth > 0) {
    fontY = Math.max(6, fontY * (element.width / textWidth));
    ctx.font = `${font.style} ${font.weight} ${fontY}px ${font.family}`;
    textWidth = measure();
  }
  if (element.align === "shrink" && textHeight > element.height && textHeight > 0) {
    fontY = Math.max(6, fontY * (element.height / textHeight));
    ctx.font = `${font.style} ${font.weight} ${fontY}px ${font.family}`;
  }

  const lineHeight = fontY * 1.05;
  const blockHeight = lines.length * lineHeight;
  let top = element.y;
  if (element.valign === "middle") top = element.y + (element.height - blockHeight) / 2;
  if (element.valign === "bottom") top = element.y + element.height - blockHeight;

  ctx.fillStyle = `rgb(${color.r} ${color.g} ${color.b})`;
  lines.forEach((line, index) => {
    const y = top + (index + 0.8) * lineHeight;
    const x = element.x;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, 1);
    const localWidth = ctx.measureText(line).width;
    let dx = 0;
    if (element.align === "center" || element.align === "fit" || element.align === "shrink") {
      dx = (element.width / scaleX - localWidth) / 2;
    } else if (element.align === "right") {
      dx = element.width / scaleX - localWidth;
    }
    if (element.shadowed) {
      ctx.fillStyle = "rgb(0 0 0 / 0.45)";
      ctx.fillText(line, dx + 1, 1);
      ctx.fillStyle = `rgb(${color.r} ${color.g} ${color.b})`;
    }
    ctx.fillText(line, dx, 0);
    ctx.restore();
  });
  ctx.restore();
}

export async function drawOotpCard(options: DrawCardOptions): Promise<void> {
  const { canvas, template, card, side, photo, loadImage } = options;
  const crop = cropForSide(template, side);
  canvas.width = Math.max(1, crop.width);
  canvas.height = Math.max(1, crop.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-crop.x, -crop.y);
  ctx.beginPath();
  ctx.rect(crop.x, crop.y, crop.width, crop.height);
  ctx.clip();

  const tokens = buildTokenMap(card);
  const hasTeam = Boolean(card.team && card.team.trim());

  for (const element of template.elements) {
    if (!shouldShowHasTeam(element, hasTeam)) continue;
    switch (element.type) {
      case "image":
        await drawImageElement(ctx, element, card, photo, tokens, loadImage);
        break;
      case "text":
        drawTextElement(ctx, element, card, tokens);
        break;
      default: {
        const unreachable: never = element;
        assertNever(unreachable);
      }
    }
  }

  ctx.restore();
}
