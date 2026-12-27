"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Matchup" },
  { href: "/simulation", label: "Simulation" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-gold/40">
      <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-4 py-5">
        <div>
          <p className="text-xs font-bold tracking-[0.28em] text-gold-bright uppercase">Tabletop dice baseball</p>
          <h1 className="font-display text-5xl leading-none text-cream sm:text-6xl">By the Count</h1>
        </div>
        <nav aria-label="Sections">
          <ul className="flex gap-2">
            {LINKS.map((link) => {
              const current = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={`inline-flex min-h-11 items-center rounded-full px-4 font-bold ${
                      current ? "bg-gold-bright text-ink" : "bg-cream/10 text-cream"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
