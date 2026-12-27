import type { Hand, Side, ThrowHand } from "@/lib/engine/types";

/**
 * Switch hitters bat opposite the pitcher's throwing hand.
 * A right-handed pitcher sees them as a left-handed batter, and the reverse.
 */
export function batterStand(bats: Hand, throws: ThrowHand): Side {
  if (bats === "S") return throws === "R" ? "L" : "R";
  return bats;
}

/** Batter cards are split by the pitcher's throwing hand. */
export function splitForBatterCard(throws: ThrowHand): Side {
  return throws;
}

/** Pitcher cards are split by the side the batter is standing on. */
export function splitForPitcherCard(bats: Hand, throws: ThrowHand): Side {
  return batterStand(bats, throws);
}

export function sideLabel(side: Side, role: "batter" | "pitcher"): string {
  if (role === "batter") return side === "L" ? "vs LHP" : "vs RHP";
  return side === "L" ? "vs LHB" : "vs RHB";
}

export function standPhrase(bats: Hand, throws: ThrowHand): string {
  const stand = batterStand(bats, throws);
  if (bats === "S") {
    return stand === "L" ? "Switch hitter, batting left" : "Switch hitter, batting right";
  }
  return stand === "L" ? "Bats left" : "Bats right";
}
