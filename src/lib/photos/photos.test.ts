import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cardEraForSeason } from "@/lib/photos/era";
import {
  isSafeNameStem,
  isSafePhotoSegment,
  photoFileCandidates,
  photoNameStems,
} from "@/lib/photos/filenames";
import { findLocalPhoto, resolveInsidePhotosRoot } from "@/lib/photos/resolve";

function writePhoto(root: string, relativePath: string, contents = "photo"): void {
  const absolute = path.join(root, relativePath);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, contents);
}

describe("photo filename candidates", () => {
  it("builds accent-stripped and space-separated name stems", () => {
    expect(photoNameStems("José Ramírez")).toEqual(
      expect.arrayContaining(["Jose_Ramirez", "Jose Ramirez", "José_Ramírez", "José Ramírez"]),
    );
    expect(photoNameStems("Ken Griffey Jr.")).toEqual(
      expect.arrayContaining(["Ken_Griffey_Jr", "Ken Griffey Jr", "Ken_Griffey", "Ken Griffey"]),
    );
  });

  it("lists year files before career files, ids before names", () => {
    const paths = photoFileCandidates({
      season: 1995,
      playerId: "maddg002",
      mlbamId: 118120,
      name: "Greg Maddux",
    }).map((candidate) => candidate.relativePath);

    const yearPlayer = paths.indexOf("1995/maddg002.jpg");
    const yearMlbam = paths.indexOf("1995/118120.jpg");
    const yearName = paths.indexOf("1995/Greg_Maddux.jpg");
    const careerPlayer = paths.indexOf("maddg002.jpg");
    const careerMlbam = paths.indexOf("118120.jpg");
    const careerName = paths.indexOf("Greg_Maddux.jpg");

    expect(yearPlayer).toBeGreaterThanOrEqual(0);
    expect(yearPlayer).toBeLessThan(yearMlbam);
    expect(yearMlbam).toBeLessThan(yearName);
    expect(yearName).toBeLessThan(careerPlayer);
    expect(careerPlayer).toBeLessThan(careerMlbam);
    expect(careerMlbam).toBeLessThan(careerName);
    expect(paths).toContain("1995/Greg Maddux.jpg");
    expect(paths).toContain("Greg_Maddux.webp");
  });
});

describe("path traversal safety", () => {
  it("rejects unsafe path segments and names", () => {
    expect(isSafePhotoSegment("maddg002")).toBe(true);
    expect(isSafePhotoSegment("../etc/passwd")).toBe(false);
    expect(isSafePhotoSegment("foo/bar")).toBe(false);
    expect(isSafePhotoSegment("..")).toBe(false);
    expect(isSafeNameStem("Ken Griffey Jr")).toBe(true);
    expect(isSafeNameStem("../secret")).toBe(false);
    expect(isSafeNameStem("foo/../../etc/passwd")).toBe(false);
  });

  it("keeps resolved files inside the photos root", () => {
    const root = mkdtempSync(path.join(tmpdir(), "player-photos-"));
    expect(resolveInsidePhotosRoot(root, "1995/Greg_Maddux.jpg")).toBe(
      path.resolve(root, "1995", "Greg_Maddux.jpg"),
    );
    expect(resolveInsidePhotosRoot(root, "../secret.jpg")).toBeNull();
    expect(resolveInsidePhotosRoot(root, "1995/../../etc/passwd.jpg")).toBeNull();
    expect(resolveInsidePhotosRoot(root, "/etc/passwd.jpg")).toBeNull();
    expect(resolveInsidePhotosRoot(root, "1995/foo/bar.jpg")).toBeNull();
  });

  it("ignores traversal attempts in lookup fields", () => {
    const root = mkdtempSync(path.join(tmpdir(), "player-photos-"));
    writePhoto(root, "Greg_Maddux.jpg");
    const found = findLocalPhoto(
      {
        season: 1995,
        playerId: "../Greg_Maddux",
        name: "../../Greg_Maddux",
      },
      root,
    );
    expect(found).toBeNull();
  });
});

describe("era frame selection", () => {
  it("maps seasons onto the five vintage frames", () => {
    expect(cardEraForSeason(1955)).toBe("classic-1950s");
    expect(cardEraForSeason(1959)).toBe("classic-1950s");
    expect(cardEraForSeason(1960)).toBe("vintage-60s-70s");
    expect(cardEraForSeason(1979)).toBe("vintage-60s-70s");
    expect(cardEraForSeason(1980)).toBe("woodgrain-1980s");
    expect(cardEraForSeason(1987)).toBe("woodgrain-1980s");
    expect(cardEraForSeason(1989)).toBe("woodgrain-1980s");
    expect(cardEraForSeason(1990)).toBe("foil-1990s");
    expect(cardEraForSeason(1995)).toBe("foil-1990s");
    expect(cardEraForSeason(2001)).toBe("foil-1990s");
    expect(cardEraForSeason(2004)).toBe("foil-1990s");
    expect(cardEraForSeason(2005)).toBe("modern");
    expect(cardEraForSeason(2024)).toBe("modern");
  });
});

describe("resolver priority order", () => {
  it("prefers year playerId, then mlbamId, then name, then career files", () => {
    const root = mkdtempSync(path.join(tmpdir(), "player-photos-"));
    const query = {
      season: 1995,
      playerId: "maddg002",
      mlbamId: 118120,
      name: "Greg Maddux",
    };

    writePhoto(root, "Greg_Maddux.jpg", "career-name");
    expect(findLocalPhoto(query, root)?.relativePath).toBe("Greg_Maddux.jpg");
    expect(findLocalPhoto(query, root)?.source).toBe("local-career");

    writePhoto(root, "118120.png", "career-mlbam");
    expect(findLocalPhoto(query, root)?.relativePath).toBe("118120.png");

    writePhoto(root, "maddg002.webp", "career-id");
    expect(findLocalPhoto(query, root)?.relativePath).toBe("maddg002.webp");

    writePhoto(root, "1995/Greg_Maddux.jpg", "year-name");
    expect(findLocalPhoto(query, root)?.relativePath).toBe("1995/Greg_Maddux.jpg");
    expect(findLocalPhoto(query, root)?.source).toBe("local-year");

    writePhoto(root, "1995/118120.jpeg", "year-mlbam");
    expect(findLocalPhoto(query, root)?.relativePath).toBe("1995/118120.jpeg");

    writePhoto(root, "1995/maddg002.jpg", "year-id");
    expect(findLocalPhoto(query, root)?.relativePath).toBe("1995/maddg002.jpg");
    expect(findLocalPhoto(query, root)?.source).toBe("local-year");
  });

  it("matches accent-stripped year-pack names", () => {
    const root = mkdtempSync(path.join(tmpdir(), "player-photos-"));
    writePhoto(root, "1997/Ken_Griffey_Jr.jpg", "griffey");
    const found = findLocalPhoto(
      { season: 1997, playerId: "grifk002", mlbamId: 115135, name: "Ken Griffey Jr." },
      root,
    );
    expect(found?.relativePath).toBe("1997/Ken_Griffey_Jr.jpg");
  });
});
