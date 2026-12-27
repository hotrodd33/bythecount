const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

export function foldName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export interface FoldedName {
  first: string;
  last: string;
  suffix: string | null;
  folded: string;
}

export function foldPerson(value: string): FoldedName {
  const folded = foldName(value);
  const tokens = folded.split(" ").filter(Boolean);
  let suffix: string | null = null;
  if (tokens.length > 1 && SUFFIXES.has(tokens[tokens.length - 1] ?? "")) {
    suffix = tokens.pop() ?? null;
  }
  return {
    first: tokens[0] ?? "",
    last: tokens[tokens.length - 1] ?? "",
    suffix,
    folded,
  };
}

export function namesMatch(left: string, right: string): boolean {
  const a = foldPerson(left);
  const b = foldPerson(right);
  if (a.folded === b.folded) return true;
  if (!a.first || !b.first || !a.last || !b.last) return false;
  if (a.first !== b.first || a.last !== b.last) return false;
  if (a.suffix && b.suffix && a.suffix !== b.suffix) return false;
  return true;
}
