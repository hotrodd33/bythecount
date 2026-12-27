/**
 * Largest-remainder (Hamilton) apportionment.
 *
 * Integer widths are exact: each quota is `count * target / total` using
 * integer division, and the leftover seats go to the largest remainders.
 * Equal remainders go to the earlier index. Event codes are passed in
 * canonical order, so a tie never dumps the extra seat onto HR just because
 * it is last.
 *
 * A zero count stays at width 0. Callers omit those rows instead of building
 * an inverted range.
 */
export function hamiltonAllocate(counts: readonly number[], target: number): number[] {
  if (!Number.isInteger(target) || target < 0) {
    throw new Error(`Hamilton target must be a non-negative integer, received ${target}`);
  }
  const widths = counts.map((count) => {
    if (!Number.isInteger(count) || count < 0) {
      throw new Error(`Hamilton counts must be non-negative integers, received ${count}`);
    }
    return 0;
  });
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total === 0 || target === 0) return widths;

  const remainders: { index: number; remainder: number }[] = [];
  let used = 0;
  for (let index = 0; index < counts.length; index += 1) {
    const count = counts[index] ?? 0;
    const product = count * target;
    widths[index] = Math.floor(product / total);
    used += widths[index] ?? 0;
    remainders.push({ index, remainder: product % total });
  }

  const leftover = target - used;
  remainders.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let seat = 0; seat < leftover; seat += 1) {
    const winner = remainders[seat];
    if (!winner) break;
    widths[winner.index] = (widths[winner.index] ?? 0) + 1;
  }
  return widths;
}
