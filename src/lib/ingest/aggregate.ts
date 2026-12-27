import { namesMatch } from "@/lib/ingest/names";
import type { RetroPerson } from "@/lib/ingest/retrosheet";
import type { ObservedPa } from "@/lib/ingest/observed";
import {
  blankFrequencies,
  blankSplits,
  finalizeCard,
  type Hand,
  type PlayerCard,
  type ThrowHand,
} from "@/lib/engine/types";

export function aggregateCard(
  identity: Omit<PlayerCard, "paCount" | "countFrequencies" | "splits">,
  pas: ObservedPa[],
): PlayerCard {
  const splits = blankSplits();
  for (const pa of pas) {
    const side = identity.role === "batter" ? pa.pitcherThrows : pa.batterStand;
    const bucket = side === "L" ? splits[pa.count].vsL : splits[pa.count].vsR;
    bucket[pa.event] += 1;
  }
  return finalizeCard({
    ...identity,
    paCount: 0,
    countFrequencies: blankFrequencies(),
    splits,
  });
}

export function matchRoster(
  roster: Iterable<RetroPerson>,
  person: { name: string; bats?: Hand; throws?: ThrowHand },
): RetroPerson[] {
  const named = [...roster].filter((candidate) => namesMatch(candidate.name, person.name));
  if (!person.bats && !person.throws) return named;
  const handed = named.filter((candidate) => {
    const batsOk = !person.bats || candidate.bats === person.bats;
    const throwsOk = !person.throws || candidate.throws === person.throws;
    return batsOk && throwsOk;
  });
  return handed.length > 0 ? handed : named;
}
