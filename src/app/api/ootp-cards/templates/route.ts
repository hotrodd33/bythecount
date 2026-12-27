import { discoverTemplatesForSeason } from "@/lib/ootp-cards/discover";
import type { OotpYearMode } from "@/lib/ootp-cards/types";

function parseYearMode(raw: string | null): OotpYearMode {
  return raw === "printed" ? "printed" : "season";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const season = Number(url.searchParams.get("season"));
  if (!Number.isInteger(season) || season < 1871 || season > 2100) {
    return Response.json({ error: "Enter a season." }, { status: 400 });
  }
  const yearMode = parseYearMode(url.searchParams.get("yearMode"));
  const result = discoverTemplatesForSeason(season, yearMode);
  return Response.json({
    available: result.available,
    season,
    lookupYear: result.lookupYear,
    yearMode,
    templates: result.templates,
  });
}
