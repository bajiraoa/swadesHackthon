"use client";
import Link from "next/link";

import { ModeToggle } from "./mode-toggle";

export default function Header() {
  const links = [
    { to: "/", label: "Transcribe" },
  ] as const;

  return (
    <div>
      <div className="flex flex-row items-center justify-between border-b border-border/70 px-4 py-3">
        <div className="flex flex-col">
          <span className="text-sm font-semibold tracking-[0.18em] uppercase">Swades Transcript</span>
          <span className="text-xs text-muted-foreground">Next.js UI + Hono API</span>
        </div>
        <nav className="flex gap-4 text-sm">
          {links.map(({ to, label }) => {
            return (
              <Link className="text-muted-foreground transition hover:text-foreground" key={to} href={to}>
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          <ModeToggle />
        </div>
      </div>
    </div>
  );
}
