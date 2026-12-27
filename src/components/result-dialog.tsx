"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { formatRoll } from "@/lib/engine/format";
import { EVENT_LABELS, type PaResolution } from "@/lib/engine/types";

export function ResultDialog({ resolution, openKey }: { resolution: PaResolution | null; openKey: number }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opened = useRef({ key: 0, at: 0 });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!resolution || openKey === 0) {
      if (dialog.open) dialog.close();
      return;
    }
    const now = performance.now();
    const sameResult = opened.current.key === openKey;
    const strictModeReplay = sameResult && now - opened.current.at < 80;
    if (sameResult && !strictModeReplay) return;
    opened.current = { key: openKey, at: now };
    if (!dialog.open) dialog.showModal();
  }, [openKey, resolution]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      dialog?.close();
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const outside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    const onDown = (event: PointerEvent) => {
      pressedOutside = outside(event);
    };
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && outside(event)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const card = resolution?.winner === "pitcher" ? "Pitcher" : "Batter";
  return (
    <dialog ref={dialogRef} aria-labelledby="pa-result-title" closedby="any">
      <p className="text-xs font-bold tracking-[0.18em] text-muted uppercase">Plate appearance</p>
      <h2 id="pa-result-title" className="font-display text-5xl">
        {resolution ? EVENT_LABELS[resolution.event] : "Plate appearance"}
      </h2>
      {resolution ? (
        <>
          <ol className="mt-3 grid gap-2 text-lg">
            <li>
              Roll 1 <strong>{formatRoll(resolution.roll1, 3)}</strong> → {resolution.count} count
            </li>
            <li>
              Roll 2 <strong>{formatRoll(resolution.roll2, 2)}</strong> → {card} card
            </li>
            <li>
              Roll 3 <strong>{formatRoll(resolution.roll3, 3)}</strong> → {EVENT_LABELS[resolution.event]} (
              {formatRoll(resolution.eventStart, 3)}–{formatRoll(resolution.eventEnd, 3)})
            </li>
          </ol>
          {resolution.fallbackNote ? <p className="mt-3 font-bold">{resolution.fallbackNote}</p> : null}
          {resolution.countUsedPrior ? <p className="mt-2 text-sm">Roll 1 used the league-average count table.</p> : null}
        </>
      ) : (
        <p>This plate appearance is still on the table.</p>
      )}
      <form method="dialog" className="mt-4">
        <button type="submit" className="min-h-11 rounded-full bg-ink px-4 font-bold text-cream" autoFocus>
          Keep going
        </button>
      </form>
    </dialog>
  );
}
