import type { DiceRange } from "@/lib/engine/types";

/**
 * Turn Hamilton widths into inclusive dice ranges.
 * Zero-width rows are omitted so a range never has end < start.
 * Positive widths are contiguous from 0 and cover exactly `span` numbers.
 */
export function rangesFromWidths<T extends string>(
  keys: readonly T[],
  widths: readonly number[],
  raws: readonly number[],
): DiceRange<T>[] {
  if (keys.length !== widths.length || keys.length !== raws.length) {
    throw new Error("Range keys, widths, and raw counts must be the same length");
  }
  const ranges: DiceRange<T>[] = [];
  let cursor = 0;
  for (let index = 0; index < keys.length; index += 1) {
    const width = widths[index] ?? 0;
    const key = keys[index];
    if (key === undefined) continue;
    if (width <= 0) continue;
    const start = cursor;
    const end = cursor + width - 1;
    ranges.push({
      key,
      start,
      end,
      width,
      raw: raws[index] ?? 0,
    });
    cursor = end + 1;
  }
  return ranges;
}

export function coverageErrors<T extends string>(ranges: readonly DiceRange<T>[], span: number): string[] {
  const errors: string[] = [];
  if (span <= 0) errors.push("span must be positive");
  if (ranges.length === 0) errors.push("no ranges");
  let cursor = 0;
  for (const range of ranges) {
    if (range.width <= 0) errors.push(`nonpositive width for ${range.key}`);
    if (range.end < range.start) errors.push(`inverted range for ${range.key}`);
    if (range.end - range.start + 1 !== range.width) {
      errors.push(`width does not match endpoints for ${range.key}`);
    }
    if (range.start !== cursor) {
      errors.push(`gap or overlap before ${range.key}: expected ${cursor}, found ${range.start}`);
    }
    cursor = range.end + 1;
  }
  if (ranges.length > 0 && cursor !== span) {
    errors.push(`coverage ended at ${cursor - 1}, expected ${span - 1}`);
  }
  return errors;
}

export function assertCoverage<T extends string>(ranges: readonly DiceRange<T>[], span: number): void {
  const errors = coverageErrors(ranges, span);
  if (errors.length > 0) throw new Error(errors.join("; "));
}

export function findRange<T extends string>(ranges: readonly DiceRange<T>[], roll: number): DiceRange<T> {
  for (const range of ranges) {
    if (roll >= range.start && roll <= range.end) return range;
  }
  throw new Error(`Roll ${roll} is not covered by the table`);
}
