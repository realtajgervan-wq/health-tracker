"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

// Shared screen header (DESIGN-v2): a calm Geist Sans title, an optional mono
// meta label (date, "Day locked"), an optional right slot and an optional
// control row beneath (day nav, range selector). It sits under the status bar
// via the safe-area inset, is transparent at the top of the page, and turns to
// frosted glass only once content scrolls under it, so its backdrop blur
// doesn't count against the budget until it's needed.

export function PageHeader({
  label,
  meta,
  right,
  children,
}: {
  /** Screen title. */
  label: string;
  /** Small tracked mono line under the title. */
  meta?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div ref={sentinel} aria-hidden className="-mb-px h-px" />
      <header
        className={`sticky top-0 z-10 -mx-4 border-b px-4 pb-3 pt-[calc(env(safe-area-inset-top)+16px)] transition-[background-color,border-color] duration-[var(--dur-fast)] ease-out ${
          scrolled ? "frost border-line" : "border-transparent bg-transparent"
        }`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-h1 font-medium tracking-tight text-text">{label}</h1>
            {meta && (
              <p className="mt-0.5 font-mono text-label uppercase tracking-[0.08em] text-text-muted">
                {meta}
              </p>
            )}
          </div>
          {right}
        </div>
        {children && <div className="mt-3">{children}</div>}
      </header>
    </>
  );
}

/** The standard back-to-dashboard link used by every sub-screen (until the
 *  tab bar replaces it). */
export function DashboardLink() {
  return (
    <Link
      href="/"
      className="-mr-2 inline-flex min-h-11 items-center rounded-control px-2 text-sm text-accent transition-colors hover:text-accent-press"
    >
      Dashboard
    </Link>
  );
}
