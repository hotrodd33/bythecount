import type { PlayerCard } from "@/lib/engine/types";
import type { CardDesignId } from "@/lib/photos/card-design";
import { teamBannerLabel } from "@/lib/photos/team-palette";

interface CardOrnamentsProps {
  designId: CardDesignId;
  card: PlayerCard;
}

function roleWord(card: PlayerCard): string {
  return card.role === "pitcher" ? "PITCHER" : "BATTER";
}

function BaseballBadge({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14.5" fill="#f7f1e4" stroke="#1c1612" strokeWidth="1.4" />
      <path
        d="M8 7.5c3.4 3.2 4.6 7.2 4.4 12.8M24 7.5c-3.4 3.2-4.6 7.2-4.4 12.8"
        fill="none"
        stroke="#8f2d2d"
        strokeWidth="1.3"
      />
    </svg>
  );
}

function CapBadge({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 40 28" aria-hidden="true">
      <path d="M6 18c1-9 8-15 16-15 7 0 13 4 15 11H8c-2 0-3 2-2 4z" fill="currentColor" />
      <path d="M4 18h34c1 3-2 6-8 6H10c-5 0-8-3-6-6z" fill="#1c1612" />
      <circle cx="22" cy="10" r="2.2" fill="#f7f1e4" />
    </svg>
  );
}

export function CardOrnaments({ designId, card }: CardOrnamentsProps) {
  const banner = teamBannerLabel(card.team, card.season);
  const role = roleWord(card);

  switch (designId) {
    case "classic-1950s":
      return <span className="player-card-year">{card.season}</span>;
    case "vintage-60s-70s":
      return <span className="player-card-corner">{card.role === "pitcher" ? "P" : "BAT"}</span>;
    case "woodgrain-1980s":
      return <span className="player-card-ribbon">{card.season}</span>;
    case "foil-1990s":
      return null;
    case "modern":
      return <span className="player-card-pill">{card.season}</span>;
    case "y1980":
      return (
        <>
          <span className="card-pennant card-pennant-1980">
            <span>{banner}</span>
            <span>{card.season}</span>
          </span>
          <BaseballBadge className="card-ball-1980" />
        </>
      );
    case "y1981":
      return (
        <>
          <CapBadge className="card-cap-1981" />
          <span className="card-chip-1981">{card.season}</span>
        </>
      );
    case "y1982":
      return <span className="card-stick-1982">{banner}</span>;
    case "y1983":
      return (
        <>
          <span className="card-trim-1983" />
          <span className="card-circle-1983">{banner.slice(0, 3)}</span>
        </>
      );
    case "y1984":
      return (
        <>
          <span className="card-sidebar-1984">
            {card.season} {banner}
          </span>
          <span className="card-square-1984">{role.slice(0, 1)}</span>
        </>
      );
    case "y1985":
      return (
        <>
          <span className="card-ribbon-1985">
            {card.season} · {role}
          </span>
        </>
      );
    case "y1986":
      return <span className="card-header-1986">{banner}</span>;
    case "y1987":
      return (
        <span className="card-ribbon-1987">
          {card.season} {role.slice(0, 1)}
        </span>
      );
    case "y1988":
      return (
        <>
          <span className="card-slash-1988" />
          <span className="card-topname-1988">{card.name}</span>
        </>
      );
    case "y1989":
      return (
        <>
          <span className="card-triangle-1989" />
          <span className="card-ribbon-1989">{banner}</span>
        </>
      );
    case "y1990":
      return <span className="card-keyline-1990" />;
    case "y1991":
      return <span className="card-arch-1991">{banner}</span>;
    case "y1992":
      return (
        <>
          <span className="card-confetti-1992 card-confetti-tl" />
          <span className="card-confetti-1992 card-confetti-br" />
        </>
      );
    case "y1993":
      return <span className="card-goldrule-1993" />;
    case "y1994":
      return (
        <>
          <span className="card-wedge-1994 card-wedge-tl" />
          <span className="card-wedge-1994 card-wedge-br" />
        </>
      );
    case "y1995":
      return <span className="card-metalrule-1995" />;
    case "y1996":
      return <span className="card-sidetab-1996">{card.season}</span>;
    case "y1997":
      return <span className="card-badge-1997">{banner.slice(0, 3)}</span>;
    case "y1998":
      return <span className="card-geo-1998" />;
    case "y1999":
      return (
        <span className="card-diamond-1999">
          <span>{card.season}</span>
        </span>
      );
    default: {
      const unreachable: never = designId;
      return unreachable;
    }
  }
}
