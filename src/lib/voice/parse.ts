export type VoiceCommand = "undo" | "repeat" | "reset" | "roll" | "switch";

export type VoiceParse =
  | { kind: "command"; command: VoiceCommand }
  | { kind: "oneshot"; rolls: [number, number, number] }
  | { kind: "step"; roll: number }
  | { kind: "empty" }
  | { kind: "invalid"; message: string };

const ONES: Record<string, number> = {
  zero: 0,
  oh: 0,
  o: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

const TEENS: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const FILLER = new Set([
  "a",
  "an",
  "the",
  "and",
  "uh",
  "um",
  "please",
  "roll",
  "dice",
  "die",
  "for",
  "result",
  "count",
  "card",
  "its",
  "it's",
  "thats",
  "that's",
  "is",
  "was",
  "on",
  "my",
  "i",
  "got",
  "have",
  "we",
  "get",
  "number",
  "numbers",
]);

export function normalizeTranscript(input: string): string {
  return input
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[–—]/g, " ")
    .replace(/[,;]/g, " , ")
    .replace(/[^a-z0-9,\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchCommand(text: string): VoiceCommand | null {
  const cleaned = text
    .replace(/\b(please|the|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const table: [string, VoiceCommand][] = [
    ["roll for me", "roll"],
    ["roll dice", "roll"],
    ["roll the dice", "roll"],
    ["roll them", "roll"],
    ["switch mode", "switch"],
    ["change mode", "switch"],
    ["other mode", "switch"],
    ["toggle mode", "switch"],
    ["say again", "repeat"],
    ["repeat that", "repeat"],
    ["what was that", "repeat"],
    ["go back", "undo"],
    ["back up", "undo"],
    ["start over", "reset"],
    ["clear board", "reset"],
    ["undo", "undo"],
    ["repeat", "repeat"],
    ["reset", "reset"],
    ["clear", "reset"],
    ["roll", "roll"],
  ];
  for (const [phrase, command] of table) {
    if (cleaned === phrase) return command;
  }
  return null;
}

function singleDigit(token: string | undefined): number | null {
  if (!token) return null;
  if (/^\d$/.test(token)) return Number(token);
  return token in ONES ? ONES[token]! : null;
}

function parseTwo(tokens: string[], index: number): { value: number; next: number } | null {
  const token = tokens[index];
  if (!token) return null;
  if (/^\d{1,2}$/.test(token)) return { value: Number(token), next: index + 1 };
  if (token in TEENS) return { value: TEENS[token]!, next: index + 1 };
  if (token in TENS) {
    const ones = singleDigit(tokens[index + 1]);
    if (ones !== null) return { value: TENS[token]! + ones, next: index + 2 };
    return { value: TENS[token]!, next: index + 1 };
  }
  const first = singleDigit(token);
  if (first === null) return null;
  const second = singleDigit(tokens[index + 1]);
  if (second !== null) return { value: first * 10 + second, next: index + 2 };
  return { value: first, next: index + 1 };
}

function parseHundred(tokens: string[], index: number): { value: number; next: number } | null {
  const hundreds = singleDigit(tokens[index]);
  if (hundreds === null || tokens[index + 1] !== "hundred") return null;
  let value = hundreds * 100;
  let next = index + 2;
  const rest = parseTwo(tokens, next);
  if (rest && rest.value <= 99 && rest.next > next) {
    value += rest.value;
    next = rest.next;
  }
  return value <= 999 ? { value, next } : null;
}

function parseSlot(tokens: string[], index: number, width: 2 | 3): { value: number; next: number } | null {
  const token = tokens[index];
  if (!token) return null;
  if (width === 3 && /^\d{3}$/.test(token)) return { value: Number(token), next: index + 1 };
  if (width === 2 && /^\d{3}$/.test(token)) return null;
  if (width === 2 && /^\d{1,2}$/.test(token)) return { value: Number(token), next: index + 1 };

  if (width === 3) {
    const hundred = parseHundred(tokens, index);
    if (hundred) return hundred;
    const d1 = singleDigit(token);
    const d2 = singleDigit(tokens[index + 1]);
    const d3 = singleDigit(tokens[index + 2]);
    if (d1 !== null && d2 !== null && d3 !== null) {
      return { value: d1 * 100 + d2 * 10 + d3, next: index + 3 };
    }
    const nextToken = tokens[index + 1];
    if (d1 !== null && nextToken && !/^\d+$/.test(nextToken)) {
      const rest = parseTwo(tokens, index + 1);
      if (rest && rest.value >= 10 && rest.next === index + 2) {
        return { value: d1 * 100 + rest.value, next: rest.next };
      }
    }
  }

  if (width === 2) {
    const two = parseTwo(tokens, index);
    if (!two || two.value > 99) return null;
    return two;
  }

  if (/^\d{1,3}$/.test(token)) return { value: Number(token), next: index + 1 };
  const two = parseTwo(tokens, index);
  if (two && two.value <= 999) return two;
  return null;
}

function meaningfulTokens(text: string): string[] {
  return text
    .split(" ")
    .filter((token) => token.length > 0 && token !== "," && !FILLER.has(token));
}

function invalid(message: string): VoiceParse {
  return { kind: "invalid", message };
}

export function parseVoice(transcript: string, mode: "oneshot" | "step"): VoiceParse {
  const normalized = normalizeTranscript(transcript);
  if (!normalized) return { kind: "empty" };
  const commandText = normalized.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const command = matchCommand(commandText);
  if (command) return { kind: "command", command };

  const parts = normalized
    .split(",")
    .map((part) => meaningfulTokens(part))
    .filter((part) => part.length > 0);

  if (mode === "oneshot" && parts.length === 3) {
    const parsed = [
      parseSlot(parts[0] ?? [], 0, 3),
      parseSlot(parts[1] ?? [], 0, 2),
      parseSlot(parts[2] ?? [], 0, 3),
    ] as const;
    if (parsed.some((item) => !item)) {
      return invalid("Couldn't read those three rolls. Try 412, 68, 805.");
    }
    const rolls = parsed.map((item, index) => {
      const slot = item!;
      const tokens = parts[index] ?? [];
      if (slot.next !== tokens.length) return null;
      return slot.value;
    });
    if (rolls.some((roll) => roll === null)) {
      return invalid("Couldn't read those three rolls. Try 412, 68, 805.");
    }
    const [roll1, roll2, roll3] = rolls as [number, number, number];
    if (roll2 > 99) return invalid("The card roll has to be from 00 to 99.");
    return { kind: "oneshot", rolls: [roll1, roll2, roll3] };
  }

  if (mode === "step" && parts.length > 1) {
    return invalid("That's more than one roll. Say just this die, or switch mode for all three.");
  }

  const tokens = meaningfulTokens(normalized.replace(/,/g, " "));
  if (tokens.length === 0) return { kind: "empty" };

  if (mode === "oneshot") {
    const first = parseSlot(tokens, 0, 3);
    const second = first ? parseSlot(tokens, first.next, 2) : null;
    const third = second ? parseSlot(tokens, second.next, 3) : null;
    if (!first || !second || !third || third.next !== tokens.length) {
      return invalid("Say all three rolls, like 412, 68, 805.");
    }
    if (second.value > 99) return invalid("The card roll has to be from 00 to 99.");
    return { kind: "oneshot", rolls: [first.value, second.value, third.value] };
  }

  const slot = parseSlot(tokens, 0, 3);
  const narrow = parseSlot(tokens, 0, 2);
  const chosen = slot && slot.next === tokens.length ? slot : narrow && narrow.next === tokens.length ? narrow : null;
  if (!chosen) return invalid("Say one roll from 000 to 999, or 00 to 99 for the card.");
  return { kind: "step", roll: chosen.value };
}
