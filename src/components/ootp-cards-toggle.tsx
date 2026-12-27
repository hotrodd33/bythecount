"use client";

import { useEffect, useState } from "react";
import {
  useOotpCardsEnabled,
  useOotpYearMode,
  writeOotpCardsEnabled,
  writeOotpYearMode,
} from "@/lib/ootp-cards/preference";
import { fetchOotpTemplates } from "@/lib/ootp-cards/client";

export function OotpCardsToggle() {
  const enabled = useOotpCardsEnabled();
  const yearMode = useOotpYearMode();
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchOotpTemplates(1986, "season").then((result) => {
      if (!cancelled) setAvailable(result.available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!available) return null;

  return (
    <div className="ootp-toggle-group">
      <label className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => writeOotpCardsEnabled(event.target.checked)}
        />
        OOTP card templates
      </label>
      {enabled ? (
        <label className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
          <span className="sr-only">Template year matching</span>
          <select
            className="min-h-11 rounded-lg border border-ink/20 bg-cream px-2 text-sm font-bold text-ink"
            value={yearMode}
            onChange={(event) => writeOotpYearMode(event.target.value === "printed" ? "printed" : "season")}
          >
            <option value="season">Season year</option>
            <option value="printed">Printed set year</option>
          </select>
        </label>
      ) : null}
    </div>
  );
}
