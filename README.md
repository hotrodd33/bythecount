# By the Count Baseball

Phase 1 is a plate-appearance simulator for physical dice. Pick a pitcher and a batter, roll three times, and the app reads the count, the winning card, and the play.

## Run

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm start
```

`npm run dev` starts the local app. Built-in cards need no API key. A live lookup for another player uses the public MLB Stats API (2015–present) or Retrosheet event files (earlier seasons) and caches the finished card under `.cache/`.

## The three rolls

1. **Roll 1, 000–999.** The pitcher's terminal-count frequencies, overall, not split by hand. Only the final pitch of each plate appearance counts.
2. **Roll 2, 00–99.** Fixed card preference. The pitcher wins `00` through `pitcherPct - 1`. The batter wins `pitcherPct` through `99`.
   - 0-0 52/48, 0-1 65/35, 0-2 85/15, 1-0 45/55, 1-1 55/45, 1-2 78/22
   - 2-0 35/65, 2-1 42/58, 2-2 60/40, 3-0 20/80, 3-1 30/70, 3-2 48/52
3. **Roll 3, 000–999.** The winning card's handedness table for that count. Batter cards split by the pitcher's hand (vs LHP / vs RHP). Pitcher cards split by the side the batter stands on (vs LHB / vs RHB). Switch hitters stand opposite the pitcher.

Widths are largest-remainder (Hamilton) integers that sum to 1,000. Ties go to the earlier event, so leftover probability is never dumped onto home runs. A zero count stays off the dice. An empty count falls back to that player's combined hands, then the other card, then a league-average table. The screen says which fallback was used.

## Where the cards come from

Statcast seasons (2015–present) come from MLB Stats API play-by-play. The terminal count is the count before the last pitch. Batted-ball outs use trajectory: `ground_ball` → GB, `popup` → POP, `fly_ball` → FLY, `line_drive` → LINE. If trajectory is missing, the description is checked, then fielder location 7–9 is a fly and 1–6 is a ground ball.

Retrosheet seasons use the event file's count field, which is the count before the final pitch. Trajectory modifiers map `G`/`BG` → GB, `P`/`BP` → POP, `F`/`BF` → FLY, and `L`/`BL` → LINE. An out with no trajectory uses the first fielder: 7–9 fly, otherwise ground ball.

The shipped cards are 2024 Aaron Judge, Shohei Ohtani, José Ramírez, Tarik Skubal, and Paul Skenes, plus 1995 Greg Maddux, 1997 Ken Griffey Jr., 1999 Pedro Martínez, and 2001 Barry Bonds.

## OOTP baseball card templates

Plaques can render a locally installed OOTP 21 Historical Baseball Card Templates pack from `public/ootp-cards/`. Unzip the pack so `default_1986.xml`, `images/`, `HOF/`, and `SetsUsed.txt` sit directly in that folder. Those XML/PNG files stay gitignored. When no pack is installed, the app keeps the built-in CSS/SVG card frames. See `public/ootp-cards/README.md`.

## Player photos

Plaques show an era-matched baseball-card frame for the loaded season. Portraits come from optional local packs in `public/player-photos/` (year folders such as `1995/Greg_Maddux.jpg`, or a single-folder Facepack). Those image files stay gitignored. If no local file is found and **MLB live photos** is on, the app can use MLB's headshot CDN; otherwise it draws a built-in batter or pitcher silhouette. See `public/player-photos/README.md`.

## Slash line

On `/simulation`, AB = PA − BB − HP. OBP = (H + BB + HP) / PA. Sac flies and sac bunts stay inside out buckets, so they remain in at-bats. Reached on error is not a hit and is not on base. Catcher interference is grouped with walks. That is the dice engine's line, and it will sit a little off a published MLB slash line for that reason.
