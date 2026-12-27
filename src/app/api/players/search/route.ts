import { cacheLife } from "next/cache";
import { foldName } from "@/lib/ingest/names";
import { searchPeople } from "@/lib/ingest/remote";

async function searchPlayers(query: string) {
  "use cache";
  cacheLife("days");
  const direct = await searchPeople(query);
  const folded = foldName(query);
  if (direct.length > 0 || folded === query.toLowerCase()) return direct;
  return searchPeople(folded);
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return Response.json({ players: [], error: "Enter at least 2 characters." }, { status: 400 });
  }
  try {
    const players = await searchPlayers(query);
    return Response.json(
      { players },
      { headers: { "Cache-Control": "public, max-age=86400" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Player search failed.";
    return Response.json({ players: [], error: message }, { status: 502 });
  }
}
