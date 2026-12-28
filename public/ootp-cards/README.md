# Local OOTP baseball card templates

This folder is for **your own** Out of the Park Baseball card template pack. Do not commit OOTP XML or PNG files to this public repository. Everything in `public/ootp-cards/` is gitignored except this README and `.gitkeep`.

By the Count can render the OOTP 21 Historical Baseball Card Templates pack (1871–2018) on player plaques, the simulation header, and the **Player Statistics & Source** modal. If this folder has no XML templates installed, the app falls back to the built-in CSS/SVG card frames with no errors.

## Install the pack

Unzip your `ootp21/` folder contents **directly** into `public/ootp-cards/` so these paths sit at the root of this folder:

```
public/ootp-cards/default_1986.xml
public/ootp-cards/all_star_1986.xml
public/ootp-cards/SetsUsed.txt
public/ootp-cards/images/
public/ootp-cards/HOF/
```

Keep the original layout:

- Root `*.xml` templates (`default_YYYY.xml`, `all_star_YYYY.xml`, award variants, ranges such as `default_1871-1886.xml`)
- `public/ootp-cards/images/` for the card-frame PNGs referenced by those templates
- `public/ootp-cards/HOF/` for Hall of Fame templates (`hof_<year-or-range>.xml`)
- `SetsUsed.txt` when your pack includes it, so the picker can label a filename year with the printed set name (for example `1986` → `1987 Topps`)

Do **not** leave an extra nested `ootp21/` directory. The app looks for XML files in `public/ootp-cards/` and `public/ootp-cards/HOF/`, not in a subfolder named after the zip.

## After you add files

Restart is not required for `next dev`. Reload the matchup page. When a template exists for the loaded season, the plaque shows the OOTP card front. If several distinct designs exist for that year, a compact picker appears beside the card. Open the player name to see the card back in the statistics modal.

Turn **OOTP card templates** off on the matchup or simulation screen to keep using the built-in CSS frames even when a local pack is installed.

## Year matching

- Exact year: `default_1986.xml`
- Leading year with a space, underscore, or hyphen: `1986 Fleer_500_hr.xml`
- Inclusive range: `default_1871-1886.xml`
- Priority: exact year, then the narrowest matching range, then an undated `default.xml`
- Default lookup uses the player’s **season year**. From 1947 on, many historical packs name the file one year before the printed set (`default_1986.xml` = 1987 Topps). Use the **Printed set year** toggle to look up `season - 1` when you want the design printed for that season.
