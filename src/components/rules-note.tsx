export function RulesNote() {
  return (
    <details className="board p-4">
      <summary className="cursor-pointer font-display text-2xl">How the dice work</summary>
      <div className="mt-3 grid gap-3 text-sm leading-6">
        <p>
          Roll 1 is three dice, 000–999, and picks the terminal count from the pitcher&apos;s plate-appearance
          frequencies. Roll 2 is two dice, 00–99, and picks the pitcher or batter card from the fixed count
          preference. Roll 3 is three dice, 000–999, and picks one of 13 outcomes from the winning card&apos;s
          handedness split.
        </p>
        <p>
          Integer widths use largest-remainder rounding so every table covers 000–999 exactly. A zero-width event
          is left off the dice. A count with no plate appearances falls back to that player&apos;s overall split,
          then the other card, then a league-average table. The note under the winning card says which one was used.
        </p>
        <p>
          Switch hitters stand opposite the pitcher. The pitcher card uses that side (vs LHB or vs RHB). The batter
          card uses the pitcher&apos;s hand (vs LHP or vs RHP).
        </p>
        <p>
          Statcast seasons from 2015 on read MLB play-by-play. Trajectory maps ground_ball to GB, popup to POP,
          fly_ball to FLY, and line_drive to LINE. A missing trajectory uses the description, then fielder location
          7–9 as a fly and 1–6 as a ground ball.
        </p>
        <p>
          Retrosheet seasons before 2015 map G and BG to GB, P and BP to POP, F and BF to FLY, and L and BL to LINE.
          An out with no trajectory uses the first fielder: 7–9 fly, otherwise ground ball.
        </p>
        <p>
          Say the rolls, or type them. Commands: undo, repeat, reset, roll for me, and switch mode. Keys R, U, and M
          do the same when you are not typing in a field.
        </p>
      </div>
    </details>
  );
}
