"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="board p-6">
      <h2 className="font-display text-4xl">The table hit a snag</h2>
      <p className="mt-2 max-w-xl">{error.message}</p>
      <button type="button" className="mt-4 min-h-11 rounded-full bg-ink px-4 font-bold text-cream" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
