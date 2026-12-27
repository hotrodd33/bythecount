import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { lookupCard, twoStrikeStrikeoutShare } from "../src/lib/ingest/build-card";
import { slashFromEvents } from "../src/lib/engine/stats";
import { COUNTS, emptyEvents, EVENT_CODES, type PlayerCard, type Role } from "../src/lib/engine/types";

interface Job {
  label: string;
  season: number;
  role: Role;
  mlbId?: number;
  retroId?: string;
  displayName?: string;
}

const JOBS: Job[] = [
  { label: "Aaron Judge", mlbId: 592450, season: 2024, role: "batter" },
  { label: "Shohei Ohtani", mlbId: 660271, season: 2024, role: "batter" },
  { label: "José Ramírez", mlbId: 608070, season: 2024, role: "batter" },
  { label: "Tarik Skubal", mlbId: 669373, season: 2024, role: "pitcher" },
  { label: "Paul Skenes", mlbId: 694973, season: 2024, role: "pitcher" },
  { label: "Greg Maddux", retroId: "maddg002", season: 1995, role: "pitcher" },
  { label: "Ken Griffey Jr.", retroId: "grifk002", season: 1997, role: "batter", displayName: "Ken Griffey Jr." },
  { label: "Pedro Martínez", retroId: "martp001", season: 1999, role: "pitcher", displayName: "Pedro Martínez" },
  { label: "Barry Bonds", retroId: "bondb001", season: 2001, role: "batter" },
];

function seasonEvents(card: PlayerCard) {
  const events = emptyEvents();
  for (const count of COUNTS) {
    for (const code of EVENT_CODES) {
      events[code] += card.splits[count].vsL[code] + card.splits[count].vsR[code];
    }
  }
  return events;
}

async function main(): Promise<void> {
  const cards: PlayerCard[] = [];
  for (const job of JOBS) {
    console.log(`\nBuilding ${job.label} ${job.season} ${job.role}`);
    const result = await lookupCard({
      mlbId: job.mlbId,
      retroId: job.retroId,
      season: job.season,
      role: job.role,
      onProgress: (done, total) => {
        if (done === total || done % 40 === 0) console.log(`  games ${done}/${total}`);
      },
    });
    if (result.kind !== "card") {
      throw new Error(`${job.label} matched multiple roster rows: ${result.candidates.map((c) => c.retroId).join(", ")}`);
    }
    const { card, unknownEvents, skipped } = result.build;
    if (job.displayName) card.name = job.displayName;
    const line = slashFromEvents(seasonEvents(card));
    const strikeShare = twoStrikeStrikeoutShare(card);
    console.log(
      `  ${card.name} ${card.team ?? ""} PA ${card.paCount} BA ${line.ba?.toFixed(3)} OBP ${line.obp?.toFixed(3)} SLG ${line.slg?.toFixed(3)} K% ${((line.kRate ?? 0) * 100).toFixed(1)} BB% ${((line.bbRate ?? 0) * 100).toFixed(1)} HR ${line.hr}`,
    );
    console.log(`  two-strike strikeouts ${(strikeShare * 100).toFixed(1)}%  skipped ${skipped}`);
    const unknown = Object.entries(unknownEvents)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    if (unknown.length > 0) console.log(`  unknown ${unknown.map(([key, value]) => `${key}:${value}`).join(", ")}`);
    if (card.paCount < 200) throw new Error(`${card.name} produced only ${card.paCount} plate appearances`);
    if (strikeShare < 0.9) throw new Error(`${card.name} strikeouts are not landing on two-strike counts (${strikeShare})`);
    cards.push(card);
  }

  const directory = path.join(process.cwd(), "src/data/cards");
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, "index.json"), JSON.stringify(cards, null, 2));
  for (const card of cards) {
    const slug = card.id.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
    writeFileSync(path.join(directory, `${slug}.json`), JSON.stringify(card, null, 2));
  }
  console.log(`\nWrote ${cards.length} cards to src/data/cards`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
