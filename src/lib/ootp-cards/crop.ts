import type { AlphaBounds } from "@/lib/ootp-cards/png-bounds";
import { logoTokenSize } from "@/lib/ootp-cards/tokens";
import type { CropRect, OotpElement } from "@/lib/ootp-cards/types";

export interface CropInput {
  width: number;
  height: number;
  elements: readonly OotpElement[];
  comments: readonly string[];
  frameBounds?: AlphaBounds | null;
}

function clampRect(rect: CropRect, width: number, height: number): CropRect {
  const x = Math.max(0, Math.min(width - 1, Math.round(rect.x)));
  const y = Math.max(0, Math.min(height - 1, Math.round(rect.y)));
  const right = Math.max(x + 1, Math.min(width, Math.round(rect.x + rect.width)));
  const bottom = Math.max(y + 1, Math.min(height, Math.round(rect.y + rect.height)));
  return { x, y, width: right - x, height: bottom - y };
}

function unionRects(rects: CropRect[]): CropRect | null {
  if (rects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const rect of rects) {
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function resolvedElementSize(element: OotpElement): { width: number; height: number } {
  if (element.width > 0 && element.height > 0) {
    return { width: element.width, height: element.height };
  }
  if (element.type === "image") {
    const logoSize = logoTokenSize(element.content);
    if (logoSize) {
      return {
        width: element.width > 0 ? element.width : logoSize,
        height: element.height > 0 ? element.height : logoSize,
      };
    }
  }
  return { width: element.width, height: element.height };
}

function elementRect(element: OotpElement): CropRect | null {
  const size = resolvedElementSize(element);
  // Unsized frame PNGs should not collapse crop bounds to a 1×1 rect.
  if (size.width <= 0 || size.height <= 0) return null;
  return {
    x: element.x,
    y: element.y,
    width: size.width,
    height: size.height,
  };
}

function elementCenterX(element: OotpElement): number {
  const size = resolvedElementSize(element);
  return element.x + Math.max(0, size.width) / 2;
}

function rectsFor(elements: readonly OotpElement[]): CropRect[] {
  return elements.map(elementRect).filter((rect): rect is CropRect => rect !== null);
}

function commentSuggestsBack(comments: readonly string[]): boolean {
  return comments.some((comment) => /\bback\b/i.test(comment));
}

function defaultSplit(width: number): number {
  if (width >= 520 && width <= 560) return 226;
  return Math.round(width / 2);
}

export function computeCardCrops(input: CropInput): {
  frontCrop: CropRect;
  backCrop: CropRect | null;
  hasBack: boolean;
} {
  const { width, height, elements, comments, frameBounds } = input;
  const full: CropRect = { x: 0, y: 0, width, height };

  if (width < 380) {
    return { frontCrop: full, backCrop: null, hasBack: false };
  }

  const split = defaultSplit(width);
  const frontElements = elements.filter((element) => elementCenterX(element) < split);
  const backElements = elements.filter((element) => elementCenterX(element) >= split);
  const hasRightHalf = backElements.length > 0 || commentSuggestsBack(comments);

  if (!hasRightHalf) {
    const frontUnion = unionRects(rectsFor(frontElements));
    return {
      frontCrop: clampRect(frontUnion ?? full, width, height),
      backCrop: null,
      hasBack: false,
    };
  }

  let frontCrop = unionRects(rectsFor(frontElements)) ?? { x: 0, y: 0, width: split, height };
  let backCrop = unionRects(rectsFor(backElements)) ?? {
    x: split,
    y: 0,
    width: width - split,
    height,
  };

  if (frameBounds) {
    const mid = split;
    if (frameBounds.x < mid && frameBounds.x + frameBounds.width > mid) {
      const frameFront: CropRect = {
        x: frameBounds.x,
        y: frameBounds.y,
        width: Math.max(1, mid - frameBounds.x),
        height: frameBounds.height,
      };
      const frameBack: CropRect = {
        x: mid,
        y: frameBounds.y,
        width: Math.max(1, frameBounds.x + frameBounds.width - mid),
        height: frameBounds.height,
      };
      frontCrop = unionRects([frontCrop, frameFront]) ?? frontCrop;
      backCrop = unionRects([backCrop, frameBack]) ?? backCrop;
    }
  }

  if (width >= 520 && width <= 560) {
    frontCrop = {
      x: Math.min(frontCrop.x, 0),
      y: Math.min(frontCrop.y, 0),
      width: Math.max(frontCrop.width, Math.min(223, split)),
      height: Math.max(frontCrop.height, height - Math.min(frontCrop.y, 0)),
    };
    if (backCrop.x > split) backCrop = { ...backCrop, x: split, width: backCrop.width + (backCrop.x - split) };
    backCrop = {
      ...backCrop,
      y: Math.min(backCrop.y, 0),
      height: Math.max(backCrop.height, height - Math.min(backCrop.y, 0)),
    };
  }

  return {
    frontCrop: clampRect(frontCrop, width, height),
    backCrop: clampRect(backCrop, width, height),
    hasBack: true,
  };
}

export function cropContainsPoint(crop: CropRect, x: number, y: number): boolean {
  return x >= crop.x && y >= crop.y && x < crop.x + crop.width && y < crop.y + crop.height;
}

export function elementIntersectsCrop(element: OotpElement, crop: CropRect): boolean {
  const size = resolvedElementSize(element);
  const width = size.width > 0 ? size.width : 1;
  const height = size.height > 0 ? size.height : 1;
  return !(
    element.x + width <= crop.x ||
    element.y + height <= crop.y ||
    element.x >= crop.x + crop.width ||
    element.y >= crop.y + crop.height
  );
}
