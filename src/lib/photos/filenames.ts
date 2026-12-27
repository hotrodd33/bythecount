export const PHOTO_EXTENSIONS = ["jpg", "jpeg", "png", "webp"] as const;

export type PhotoExtension = (typeof PHOTO_EXTENSIONS)[number];

export type LocalPhotoSource = "local-year" | "local-career";

export interface PhotoLookupInput {
  season: number;
  playerId?: string;
  mlbamId?: number;
  name?: string;
}

export interface PhotoCandidate {
  relativePath: string;
  source: LocalPhotoSource;
  stem: string;
}

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SAFE_NAME_STEM = /^[\p{L}\p{N}][\p{L}\p{N} ._'-]*$/u;

export function isSafePhotoSegment(value: string): boolean {
  if (!value || value.length > 80) return false;
  if (value.includes("\0") || value.includes("..") || value.includes("/") || value.includes("\\")) {
    return false;
  }
  return SAFE_SEGMENT.test(value);
}

export function isSafeNameStem(value: string): boolean {
  if (!value || value.length > 80) return false;
  if (value.includes("\0") || value.includes("..") || value.includes("/") || value.includes("\\")) {
    return false;
  }
  return SAFE_NAME_STEM.test(value);
}

export function isValidSeason(season: number): boolean {
  return Number.isInteger(season) && season >= 1871 && season <= 2100;
}

export function isValidMlbamId(value: number): boolean {
  return Number.isInteger(value) && value > 0 && value <= 9_999_999;
}

export function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

function titleCaseToken(token: string): string {
  if (!token) return token;
  return token.charAt(0).toUpperCase() + token.slice(1);
}

function uniquePush(target: string[], value: string): void {
  if (!value) return;
  if (!target.includes(value)) target.push(value);
}

function nameTokens(name: string): string[] {
  return name
    .replace(/[.,]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

/** Filename stems used by OOTP / Action PC year packs and single-folder face packs. */
export function photoNameStems(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return [];

  const originalTokens = nameTokens(trimmed);
  if (originalTokens.length === 0) return [];

  const strippedTokens = originalTokens.map((token) => stripAccents(token));
  const titledOriginal = originalTokens.map(titleCaseToken);
  const titledStripped = strippedTokens.map(titleCaseToken);
  const stems: string[] = [];

  const variants = [titledStripped, strippedTokens, titledOriginal, originalTokens];
  for (const tokens of variants) {
    uniquePush(stems, tokens.join("_"));
    uniquePush(stems, tokens.join(" "));
    if (tokens.length > 2) {
      uniquePush(stems, tokens.slice(0, -1).join("_"));
      uniquePush(stems, tokens.slice(0, -1).join(" "));
    }
  }

  return stems.filter((stem) => isSafeNameStem(stem));
}

function filesForStem(stem: string, folder: string | null, source: LocalPhotoSource): PhotoCandidate[] {
  return PHOTO_EXTENSIONS.map((extension) => ({
    relativePath: folder ? `${folder}/${stem}.${extension}` : `${stem}.${extension}`,
    source,
    stem,
  }));
}

function idStems(playerId: string | undefined, mlbamId: number | undefined): string[] {
  const stems: string[] = [];
  if (playerId && isSafePhotoSegment(playerId)) uniquePush(stems, playerId);
  if (mlbamId !== undefined && isValidMlbamId(mlbamId)) uniquePush(stems, String(mlbamId));
  return stems;
}

/**
 * Candidate files in resolver priority order:
 * 1. {season}/{playerId}
 * 2. {season}/{mlbamId}
 * 3. {season}/{First_Last} and accent/space variants
 * 4. {playerId}
 * 5. {mlbamId}
 * 6. {First_Last} and accent/space variants
 */
export function photoFileCandidates(input: PhotoLookupInput): PhotoCandidate[] {
  if (!isValidSeason(input.season)) return [];

  const seasonFolder = String(input.season);
  const yearIds: string[] = [];
  if (input.playerId && isSafePhotoSegment(input.playerId)) uniquePush(yearIds, input.playerId);
  if (input.mlbamId !== undefined && isValidMlbamId(input.mlbamId)) {
    uniquePush(yearIds, String(input.mlbamId));
  }

  const nameStems = input.name ? photoNameStems(input.name) : [];
  const careerIds = idStems(input.playerId, input.mlbamId);
  const candidates: PhotoCandidate[] = [];

  for (const stem of yearIds) {
    candidates.push(...filesForStem(stem, seasonFolder, "local-year"));
  }
  for (const stem of nameStems) {
    candidates.push(...filesForStem(stem, seasonFolder, "local-year"));
  }
  for (const stem of careerIds) {
    candidates.push(...filesForStem(stem, null, "local-career"));
  }
  for (const stem of nameStems) {
    candidates.push(...filesForStem(stem, null, "local-career"));
  }

  return candidates;
}

export function contentTypeForPhoto(filePath: string): string | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return null;
}

export function mlbHeadshotUrl(mlbamId: number): string {
  return `https://img.mlbstatic.com/mlb-photos/image/upload/w_213,d_people:generic:headshot:silo:current.png,q_auto:best,f_auto/v1/people/${mlbamId}/headshot/silo/current`;
}

export function photoPlayerId(card: { id: string; mlbId?: number; retroId?: string }): string {
  if (card.retroId && isSafePhotoSegment(card.retroId)) return card.retroId;
  if (card.mlbId !== undefined && isValidMlbamId(card.mlbId)) return String(card.mlbId);
  const compact = card.id.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return isSafePhotoSegment(compact) ? compact : "player";
}
