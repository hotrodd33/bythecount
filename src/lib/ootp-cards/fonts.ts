export interface FontMapping {
  family: string;
  weight: string;
  style: string;
  stretch: string;
}

const SANS = '"Source Sans 3", "Avenir Next", "Segoe UI", sans-serif';
const SERIF = 'Fraunces, "Iowan Old Style", Palatino, Georgia, serif';
const CONDENSED = '"Arial Narrow", "Roboto Condensed", "Source Sans 3", sans-serif';
const GOTHIC = '"Arial Black", Impact, Haettenschweiler, sans-serif';

export function mapOotpFont(font: string | null | undefined): FontMapping {
  const key = (font ?? "vera").trim().toLowerCase().replace(/\.ttf$/i, "");
  switch (key) {
    case "bold":
    case "verabd":
    case "ver bold":
      return { family: SANS, weight: "700", style: "normal", stretch: "normal" };
    case "italic":
    case "verait":
      return { family: SANS, weight: "400", style: "italic", stretch: "normal" };
    case "light":
      return { family: SANS, weight: "300", style: "normal", stretch: "normal" };
    case "medium":
      return { family: SANS, weight: "500", style: "normal", stretch: "normal" };
    case "condensed":
    case "narrow":
      return { family: CONDENSED, weight: "700", style: "normal", stretch: "condensed" };
    case "gothic":
    case "erasbd":
    case "eras":
      return { family: GOTHIC, weight: "800", style: "normal", stretch: "normal" };
    case "college":
    case "l_college":
    case "lcollege":
      return { family: SERIF, weight: "700", style: "normal", stretch: "normal" };
    case "vera":
    case "regular":
    case "":
      return { family: SANS, weight: "400", style: "normal", stretch: "normal" };
    default:
      if (key.includes("bold")) return { family: SANS, weight: "700", style: "normal", stretch: "normal" };
      if (key.includes("italic")) return { family: SANS, weight: "400", style: "italic", stretch: "normal" };
      if (key.includes("college")) return { family: SERIF, weight: "700", style: "normal", stretch: "normal" };
      if (key.includes("condens") || key.includes("narrow")) {
        return { family: CONDENSED, weight: "700", style: "normal", stretch: "condensed" };
      }
      if (key.includes("gothic") || key.includes("black")) {
        return { family: GOTHIC, weight: "800", style: "normal", stretch: "normal" };
      }
      return { family: SANS, weight: "400", style: "normal", stretch: "normal" };
  }
}

/** Guard extreme OOTP sizes such as font_x_size="1". */
export function safeFontSizes(fontXSize: number, fontYSize: number): { x: number; y: number } {
  const y = Number.isFinite(fontYSize) && fontYSize > 0 ? Math.min(Math.max(fontYSize, 6), 160) : 12;
  let x = Number.isFinite(fontXSize) && fontXSize > 0 ? fontXSize : y;
  if (x <= 2 || x / y < 0.25 || x / y > 4) x = y;
  x = Math.min(Math.max(x, 4), 200);
  return { x, y };
}
