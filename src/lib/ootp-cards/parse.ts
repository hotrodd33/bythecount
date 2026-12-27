import { decodeXmlEntities } from "@/lib/ootp-cards/decode";
import { computeCardCrops } from "@/lib/ootp-cards/crop";
import type { AlphaBounds } from "@/lib/ootp-cards/png-bounds";
import type {
  OotpAlign,
  OotpElement,
  OotpImageElement,
  OotpTemplateDescriptor,
  OotpTextElement,
  OotpValign,
} from "@/lib/ootp-cards/types";
import { assertNever } from "@/lib/engine/types";

const ATTR = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  ATTR.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTR.exec(tag))) {
    const key = match[1]?.toLowerCase();
    const value = match[3] ?? match[4] ?? "";
    if (key) attrs[key] = decodeXmlEntities(value);
  }
  return attrs;
}

function num(attrs: Record<string, string>, key: string, fallback = 0): number {
  const raw = attrs[key];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function parseHasTeam(raw: string | undefined): boolean | null {
  if (raw === undefined || raw.trim() === "") return null;
  if (raw.trim() === "0" || raw.trim().toLowerCase() === "false") return false;
  if (raw.trim() === "1" || raw.trim().toLowerCase() === "true") return true;
  return null;
}

function parseAlign(raw: string | undefined): OotpAlign {
  const value = (raw ?? "center").trim().toLowerCase();
  switch (value) {
    case "left":
    case "center":
    case "right":
    case "fit":
    case "shrink":
      return value;
    default:
      return "center";
  }
}

function parseValign(raw: string | undefined): OotpValign {
  const value = (raw ?? "middle").trim().toLowerCase();
  switch (value) {
    case "top":
      return "top";
    case "bottom":
      return "bottom";
    case "middle":
    case "center":
    case "middel":
      return "middle";
    default:
      return "middle";
  }
}

function optional(attrs: Record<string, string>, key: string): string | null {
  const value = attrs[key];
  return value && value.trim() ? value.trim() : null;
}

function parseElement(attrs: Record<string, string>, documentOrder: number): OotpElement | null {
  const type = (attrs.type ?? "").trim().toLowerCase();
  const base = {
    x: num(attrs, "x"),
    y: num(attrs, "y"),
    width: Math.max(0, num(attrs, "width")),
    height: Math.max(0, num(attrs, "height")),
    zorder: num(attrs, "zorder", num(attrs, "z_order", 0)),
    documentOrder,
    content: attrs.content ?? "",
    hasTeam: parseHasTeam(attrs.has_team),
  };

  if (type === "image") {
    const image: OotpImageElement = {
      type: "image",
      ...base,
      trialphaRed: optional(attrs, "trialpha_red"),
      trialphaGreen: optional(attrs, "trialpha_green"),
      trialphaBlue: optional(attrs, "trialpha_blue"),
    };
    return image;
  }

  if (type === "text") {
    const strLengthRaw = attrs.str_length;
    const strLength = strLengthRaw && Number.isFinite(Number(strLengthRaw)) ? Number(strLengthRaw) : null;
    const text: OotpTextElement = {
      type: "text",
      ...base,
      font: attrs.font_name ?? attrs.font ?? "vera",
      fontColor: attrs.font_color ?? attrs.color ?? "#111111",
      fontBgColor: optional(attrs, "font_bg_color"),
      fontXSize: num(attrs, "font_x_size", num(attrs, "font_y_size", 12)),
      fontYSize: num(attrs, "font_y_size", num(attrs, "font_x_size", 12)),
      align: parseAlign(attrs.align),
      valign: parseValign(attrs.valign),
      strLength,
      shadowed: attrs.shadowed === "1" || attrs.shadowed?.toLowerCase() === "true",
    };
    return text;
  }

  return null;
}

export function sortOotpElements(elements: readonly OotpElement[]): OotpElement[] {
  return [...elements].sort((left, right) => {
    if (left.zorder !== right.zorder) return left.zorder - right.zorder;
    return left.documentOrder - right.documentOrder;
  });
}

export function parseOotpXml(
  xml: string,
  id: string,
  frameBounds?: AlphaBounds | null,
): OotpTemplateDescriptor {
  const comments = [...xml.matchAll(/<!--([\s\S]*?)-->/g)].map((match) => match[1] ?? "");
  const pictureMatch = xml.match(/<picture\b([^>]*)>/i);
  const pictureAttrs = pictureMatch ? parseAttributes(pictureMatch[1] ?? "") : {};
  const width = Math.max(1, num(pictureAttrs, "width", 537));
  const height = Math.max(1, num(pictureAttrs, "height", 311));

  const elements: OotpElement[] = [];
  const elementRe = /<element\b([^>]*)\/?\s*>/gi;
  let match: RegExpExecArray | null;
  let documentOrder = 0;
  while ((match = elementRe.exec(xml))) {
    const parsed = parseElement(parseAttributes(match[1] ?? ""), documentOrder);
    documentOrder += 1;
    if (parsed) elements.push(parsed);
  }

  const sorted = sortOotpElements(elements);
  const crops = computeCardCrops({ width, height, elements: sorted, comments, frameBounds });
  return {
    id,
    width,
    height,
    elements: sorted,
    comments,
    frontCrop: crops.frontCrop,
    backCrop: crops.backCrop,
    hasBack: crops.hasBack,
  };
}

export function elementKindLabel(element: OotpElement): string {
  switch (element.type) {
    case "image":
      return "image";
    case "text":
      return "text";
    default: {
      const unreachable: never = element;
      return assertNever(unreachable);
    }
  }
}
