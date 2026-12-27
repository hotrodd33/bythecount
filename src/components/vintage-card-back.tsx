import { cardStatSheet } from "@/lib/engine/card-stats";
import { formatAvg } from "@/lib/engine/format";
import type { PlayerCard } from "@/lib/engine/types";

export function VintageCardBack({ card }: { card: PlayerCard }) {
  const sheet = cardStatSheet(card);
  const line = sheet.overall;
  const rows =
    card.role === "pitcher"
      ? [
          ["HA", String(line.h)],
          ["HR", String(line.hr)],
          ["BB", String(line.bb)],
          ["K", String(line.k)],
          ["BAA", formatAvg(line.ba)],
        ]
      : [
          ["AB", String(line.ab)],
          ["H", String(line.h)],
          ["HR", String(line.hr)],
          ["BB", String(line.bb)],
          ["AVG", formatAvg(line.ba)],
          ["OPS", formatAvg(line.ops)],
        ];

  return (
    <figure className="vintage-card-back" aria-label={`${card.name} ${card.season} card back`}>
      <figcaption>
        <strong>{card.name}</strong>
        <span>
          {card.season}
          {card.team ? ` · ${card.team}` : ""}
        </span>
      </figcaption>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p>Season line from this card&apos;s plate appearances. Unavailable counting stats stay blank on OOTP backs.</p>
    </figure>
  );
}
