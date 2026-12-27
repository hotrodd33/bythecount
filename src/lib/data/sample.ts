import rawCards from "@/data/cards/index.json";
import { parsePlayerCard, type PlayerCard } from "@/lib/engine/types";

export const SAMPLE_CARDS: PlayerCard[] = (rawCards as unknown[]).map((card) => parsePlayerCard(card));

export function cardById(cards: readonly PlayerCard[], id: string): PlayerCard | null {
  return cards.find((card) => card.id === id) ?? null;
}
