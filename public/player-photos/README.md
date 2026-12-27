# Local player photos

This folder is for **your own** year-by-year or career photo packs. Do not commit player photos to this public repository. Everything in `public/player-photos/` is gitignored except this README and `.gitkeep`.

By the Count looks up a portrait in this order:

1. `public/player-photos/{season}/{playerId}.jpg` (also `.jpeg`, `.png`, `.webp`)
2. `public/player-photos/{season}/{mlbamId}.*` when an MLBAM id is known
3. `public/player-photos/{season}/{First_Last}.*`, including accent-stripped and space-separated names such as `Jose_Ramirez.jpg` and `Ken_Griffey_Jr.jpg`
4. `public/player-photos/{playerId}.*` for a single-folder pack
5. `public/player-photos/{mlbamId}.*`
6. `public/player-photos/{First_Last}.*`

If nothing local matches, the app can fall back to MLB's live headshot CDN when **MLB live photos** is on. Turn that toggle off to stay fully offline with local packs and the built-in silhouette.

## Year-by-year packs (OOTP / Action PC / Ceej-style)

Drop each season into its own folder named with the four-digit year:

```
public/player-photos/1995/Greg_Maddux.jpg
public/player-photos/1997/Ken_Griffey_Jr.jpg
public/player-photos/2001/Barry_Bonds.jpg
```

Ceej's 1947–2005 OOTP packs already use this `First_Last` layout. Copy a season folder so the files land at `public/player-photos/1995/...`.

Retrosheet ids and MLBAM ids also work:

```
public/player-photos/1995/maddg002.jpg
public/player-photos/1995/118120.jpg
```

## Single-folder Facepacks (tnfoto / Cinemaodyssey)

Career or undated packs can sit in the root of this folder:

```
public/player-photos/Greg_Maddux.jpg
public/player-photos/118120.jpg
public/player-photos/maddg002.jpg
```

A year-specific file always wins over a career file for that season.

## After you add files

Restart is not required for `next dev`. Reload the matchup page. The plaque card uses the season on the loaded player card, so 1995 Maddux looks in `1995/` first.
