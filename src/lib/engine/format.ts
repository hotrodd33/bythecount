export function formatRoll(value: number, digits: 2 | 3): string {
  return String(value).padStart(digits, "0");
}

export function formatSpan(start: number, end: number, digits: 2 | 3): string {
  return `${formatRoll(start, digits)}–${formatRoll(end, digits)}`;
}

export function formatAvg(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  const text = value.toFixed(3);
  return value >= 1 ? text : text.slice(1);
}

export function formatPercent(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

export function formatSignedPercentPoints(value: number): string {
  const points = value * 100;
  const sign = points > 0 ? "+" : "";
  return `${sign}${points.toFixed(1)}`;
}
