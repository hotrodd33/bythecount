import { colorsEqual, parseOotpColor, type RgbColor } from "@/lib/ootp-cards/colors";
import { resolveColorToken } from "@/lib/ootp-cards/tokens";

export { colorsEqual, parseOotpColor };
export type { RgbColor };

export function resolveColorFromTokens(raw: string, tokens: Record<string, string>): RgbColor {
  return parseOotpColor(resolveColorToken(raw, tokens));
}
