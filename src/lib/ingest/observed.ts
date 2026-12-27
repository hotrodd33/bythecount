import type { Count, EventCode, Side, ThrowHand } from "@/lib/engine/types";

export interface ObservedPa {
  count: Count;
  event: EventCode;
  batterStand: Side;
  pitcherThrows: ThrowHand;
}
