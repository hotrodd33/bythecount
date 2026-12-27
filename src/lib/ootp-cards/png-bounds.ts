import { inflateSync } from "node:zlib";

export interface AlphaBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readU32(buf: Buffer, offset: number): number {
  return buf.readUInt32BE(offset);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilter(data: Buffer, width: number, height: number, bpp: number): Buffer | null {
  const stride = width * bpp;
  const expected = (stride + 1) * height;
  if (data.length < expected) return null;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = data[y * (stride + 1)] ?? 0;
    const src = y * (stride + 1) + 1;
    const dest = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const raw = data[src + x] ?? 0;
      const left = x >= bpp ? (out[dest + x - bpp] ?? 0) : 0;
      const up = y > 0 ? (out[dest - stride + x] ?? 0) : 0;
      const upLeft = y > 0 && x >= bpp ? (out[dest - stride + x - bpp] ?? 0) : 0;
      let value = raw;
      switch (filter) {
        case 0:
          value = raw;
          break;
        case 1:
          value = (raw + left) & 255;
          break;
        case 2:
          value = (raw + up) & 255;
          break;
        case 3:
          value = (raw + Math.floor((left + up) / 2)) & 255;
          break;
        case 4:
          value = (raw + paeth(left, up, upLeft)) & 255;
          break;
        default:
          return null;
      }
      out[dest + x] = value;
    }
  }
  return out;
}

/** Return opaque-pixel bounds for an 8-bit RGB/RGBA PNG, or null if decoding fails. */
export function pngAlphaBounds(bytes: Uint8Array, alphaThreshold = 16): AlphaBounds | null {
  const buf = Buffer.from(bytes);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) return null;

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat: Buffer[] = [];

  while (offset + 8 <= buf.length) {
    const length = readU32(buf, offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) return null;
    const data = buf.subarray(dataStart, dataEnd);
    if (type === "IHDR") {
      width = readU32(data, 0);
      height = readU32(data, 4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
    } else if (type === "IDAT") {
      idat.push(Buffer.from(data));
    } else if (type === "IEND") {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width <= 0 || height <= 0 || bitDepth !== 8) return null;
  if (colorType !== 2 && colorType !== 6) return null;
  const bpp = colorType === 6 ? 4 : 3;

  let inflated: Buffer;
  try {
    inflated = inflateSync(Buffer.concat(idat));
  } catch {
    return null;
  }
  const pixels = unfilter(inflated, width, height, bpp);
  if (!pixels) return null;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * bpp;
      const alpha = bpp === 4 ? (pixels[i + 3] ?? 0) : 255;
      if (alpha < alphaThreshold) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export function splitAlphaBounds(bounds: AlphaBounds, canvasWidth: number): { front: AlphaBounds; back: AlphaBounds | null } {
  const mid = Math.round(canvasWidth / 2);
  if (bounds.x + bounds.width <= mid + 8) {
    return { front: bounds, back: null };
  }
  if (bounds.x >= mid - 8) {
    return {
      front: { x: 0, y: 0, width: Math.min(mid, canvasWidth), height: bounds.height },
      back: bounds,
    };
  }
  const frontWidth = Math.max(1, mid - bounds.x);
  return {
    front: { x: bounds.x, y: bounds.y, width: frontWidth, height: bounds.height },
    back: {
      x: mid,
      y: bounds.y,
      width: Math.max(1, bounds.x + bounds.width - mid),
      height: bounds.height,
    },
  };
}
