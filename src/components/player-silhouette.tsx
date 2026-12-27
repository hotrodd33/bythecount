import type { Role } from "@/lib/engine/types";

export function PlayerSilhouette({ role, name }: { role: Role; name: string }) {
  const label = role === "pitcher" ? `${name} pitcher silhouette` : `${name} batter silhouette`;
  return (
    <svg className="player-silhouette" viewBox="0 0 120 150" role="img" aria-label={label}>
      <rect width="120" height="150" fill="#d9c9a3" />
      <ellipse cx="60" cy="148" rx="46" ry="10" fill="#c4b089" />
      {role === "pitcher" ? <PitcherMark /> : <BatterMark />}
    </svg>
  );
}

function BatterMark() {
  return (
    <g fill="#3b3228">
      <circle cx="60" cy="38" r="16" />
      <path d="M38 62c4-10 14-16 22-16s18 6 22 16l8 46H30z" />
      <path d="M86 58c10 2 18 12 16 22-8-2-14-8-18-14z" />
      <rect x="90" y="28" width="6" height="52" rx="2" transform="rotate(18 93 54)" />
      <path d="M34 108h18l-4 28H30z" />
      <path d="M68 108h18l6 28H72z" />
    </g>
  );
}

function PitcherMark() {
  return (
    <g fill="#3b3228">
      <circle cx="58" cy="36" r="16" />
      <path d="M36 60c5-10 14-15 22-15s18 6 22 16l6 44H32z" />
      <path d="M78 52c14-8 26-4 30 8-10 2-20 0-28-4z" />
      <circle cx="108" cy="62" r="5" />
      <path d="M40 104h16l-2 30H36z" />
      <path d="M64 104h18l8 30H70z" />
    </g>
  );
}
