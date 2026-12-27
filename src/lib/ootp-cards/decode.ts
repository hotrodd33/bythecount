/** Decode OOTP XML bytes: UTF-8 when valid, otherwise Latin-1 (ISO-8859-1). */
export function decodeOotpXmlBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("latin1").decode(bytes);
  }
}

export function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const point = Number(code);
      return Number.isInteger(point) ? String.fromCodePoint(point) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code: string) => {
      const point = Number.parseInt(code, 16);
      return Number.isInteger(point) ? String.fromCodePoint(point) : _;
    })
    .replace(/&amp;/g, "&");
}
