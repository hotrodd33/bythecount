"use client";

import { useState, type FormEvent } from "react";
import { PlayerBaseballCard } from "@/components/player-baseball-card";
import type { Hand, PlayerCard, Role, ThrowHand } from "@/lib/engine/types";

interface SearchPerson {
  mlbId: number;
  name: string;
  bats: Hand;
  throws: ThrowHand;
  position?: string;
  debut?: string;
  birthDate?: string;
}

interface RosterCandidate {
  retroId: string;
  name: string;
  bats: Hand;
  throws: ThrowHand;
  teams: string[];
  position: string;
}

interface PlayerPlaqueProps {
  role: Role;
  cards: readonly PlayerCard[];
  selected: PlayerCard | null;
  onSelect: (id: string) => void;
  onCard: (card: PlayerCard) => void;
  onOpenStats: (card: PlayerCard) => void;
}

export function PlayerPlaque({ role, cards, selected, onSelect, onCard, onOpenStats }: PlayerPlaqueProps) {
  const [name, setName] = useState("");
  const [season, setSeason] = useState(role === "pitcher" ? "2024" : "2024");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [people, setPeople] = useState<SearchPerson[]>([]);
  const [pending, setPending] = useState<SearchPerson | null>(null);
  const [roster, setRoster] = useState<RosterCandidate[]>([]);
  const options = cards.filter((card) => card.role === role);
  const statcast = options.filter((card) => card.source === "statcast");
  const retrosheet = options.filter((card) => card.source === "retrosheet");

  async function loadCard(person: SearchPerson, retroId?: string) {
    setPending(person);
    setBusy(true);
    setStatus(
      Number(season) >= 2015
        ? "Building the card from MLB play-by-play. The first lookup can take a minute, then it stays cached."
        : "Reading the Retrosheet season file. The first lookup can take a minute, then it stays cached.",
    );
    setPeople([]);
    try {
      const params = new URLSearchParams({
        mlbId: String(person.mlbId),
        season,
        role,
      });
      if (retroId) params.set("retroId", retroId);
      const response = await fetch(`/api/cards?${params.toString()}`);
      const body = (await response.json()) as {
        card?: PlayerCard;
        candidates?: RosterCandidate[];
        error?: string;
      };
      if (!response.ok) {
        setStatus(body.error ?? "That card could not be built.");
        return;
      }
      if (body.candidates && body.candidates.length > 1) {
        setRoster(body.candidates);
        setStatus("More than one roster name matches. Pick the player.");
        return;
      }
      if (!body.card) {
        setStatus("That card came back empty.");
        return;
      }
      setRoster([]);
      setStatus(null);
      onCard(body.card);
    } catch {
      setStatus("The lookup could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = name.trim();
    if (query.length < 2) {
      setStatus("Enter at least 2 characters.");
      return;
    }
    setBusy(true);
    setRoster([]);
    setStatus("Searching players…");
    try {
      const response = await fetch(`/api/players/search?q=${encodeURIComponent(query)}`);
      const body = (await response.json()) as { players?: SearchPerson[]; error?: string };
      if (!response.ok) {
        setStatus(body.error ?? "Search failed.");
        setPeople([]);
        return;
      }
      const found = body.players ?? [];
      setPeople(found);
      if (found.length === 0) {
        setStatus("No matching MLB player.");
        return;
      }
      if (found.length === 1) {
        const only = found[0];
        if (only) await loadCard(only);
        return;
      }
      setStatus("Several players share that name. Pick one.");
    } catch {
      setStatus("The lookup could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="plaque p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {selected ? <PlayerBaseballCard card={selected} /> : null}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-[0.18em] text-muted uppercase">{role}</p>
          <h2 className="font-display text-4xl leading-none">
            {selected ? (
              <button
                type="button"
                className="player-name-link"
                aria-haspopup="dialog"
                aria-label={`View statistics and source for ${selected.name}`}
                onClick={() => onOpenStats(selected)}
              >
                {selected.name}
              </button>
            ) : (
              "Choose a player"
            )}
          </h2>
          {selected ? (
            <p className="mt-1 text-sm text-muted">Click the name for statistics and the statistical source.</p>
          ) : null}
          {selected ? (
            <p className="mt-2 flex flex-wrap gap-2">
              <span className="badge badge-hand">{selected.season}</span>
              <span className={selected.source === "statcast" ? "badge badge-statcast" : "badge badge-retrosheet"}>
                {selected.source === "statcast" ? "Statcast" : "Retrosheet"}
              </span>
              <span className="badge badge-hand">Bats {selected.bats}</span>
              <span className="badge badge-hand">Throws {selected.throws}</span>
              {selected.team ? <span className="badge badge-hand">{selected.team}</span> : null}
              <span className="badge badge-hand">{selected.paCount.toLocaleString()} PA</span>
            </p>
          ) : (
            <p className="mt-2 text-muted">Load a built-in card or look up a season.</p>
          )}
        </div>
      </div>
      <label className="mt-4 block text-sm font-bold" htmlFor={`${role}-card`}>
        Built-in {role} cards
      </label>
      <select
        id={`${role}-card`}
        className="mt-1 min-h-11 w-full rounded-lg border border-ink/20 bg-cream px-3"
        value={selected?.id ?? ""}
        onChange={(event) => onSelect(event.target.value)}
      >
        <optgroup label="Statcast">
          {statcast.map((card) => (
            <option key={card.id} value={card.id}>
              {card.name} {card.season}
            </option>
          ))}
        </optgroup>
        <optgroup label="Retrosheet">
          {retrosheet.map((card) => (
            <option key={card.id} value={card.id}>
              {card.name} {card.season}
            </option>
          ))}
        </optgroup>
      </select>
      <search>
        <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_7rem_auto]" onSubmit={onSearch}>
          <div>
            <label className="text-sm font-bold" htmlFor={`${role}-name`}>
              Look up a {role}
            </label>
            <input
              id={`${role}-name`}
              className="mt-1 min-h-11 w-full rounded-lg border border-ink/20 bg-white px-3"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              placeholder="José Ramírez"
            />
          </div>
          <div>
            <label className="text-sm font-bold" htmlFor={`${role}-season`}>
              Season
            </label>
            <input
              id={`${role}-season`}
              className="mt-1 min-h-11 w-full rounded-lg border border-ink/20 bg-white px-3"
              inputMode="numeric"
              min={1901}
              max={2026}
              type="number"
              value={season}
              onChange={(event) => setSeason(event.target.value)}
            />
          </div>
          <button
            type="submit"
            className="mt-6 min-h-11 rounded-full bg-ink px-4 font-bold text-cream disabled:opacity-60"
            disabled={busy}
          >
            {busy ? "Working…" : "Load"}
          </button>
        </form>
      </search>
      {status ? (
        <p className="mt-2 text-sm" role="status">
          {status}
        </p>
      ) : null}
      {people.length > 1 ? (
        <ul className="mt-2 grid gap-2">
          {people.map((person) => (
            <li key={person.mlbId}>
              <button
                type="button"
                className="min-h-11 w-full rounded-lg border border-ink/15 bg-white px-3 text-left"
                onClick={() => void loadCard(person)}
              >
                {person.name} · {person.position ?? "player"} · debut {person.debut ?? "unknown"} · bats {person.bats}{" "}
                throws {person.throws}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {roster.length > 1 ? (
        <ul className="mt-2 grid gap-2">
          {roster.map((candidate) => (
            <li key={candidate.retroId}>
              <button
                type="button"
                className="min-h-11 w-full rounded-lg border border-ink/15 bg-white px-3 text-left"
                onClick={() => {
                  if (pending) void loadCard(pending, candidate.retroId);
                }}
              >
                {candidate.name} · {candidate.teams.join("/")} · bats {candidate.bats} throws {candidate.throws} ·{" "}
                {candidate.retroId}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
