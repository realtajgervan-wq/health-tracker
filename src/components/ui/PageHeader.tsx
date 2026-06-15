import Link from "next/link";
import type { ReactNode } from "react";

// Shared instrument header chrome: a tracked mono label on the left, an optional
// nav/link on the right, and an optional control row beneath (day nav, range
// selector, totals). Keeps every screen's top edge consistent.

export function PageHeader({
  label,
  right,
  children,
}: {
  label: string;
  right?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 -mx-4 border-b border-edge bg-base/90 px-4 pb-3 pt-5 backdrop-blur">
      <div className="flex items-center justify-between gap-4">
        <p className="font-mono text-label uppercase tracking-[0.22em] text-text-faint">
          {label}
        </p>
        {right}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </header>
  );
}

/** The standard back-to-dashboard link used by every sub-screen. */
export function DashboardLink() {
  return (
    <Link
      href="/"
      className="text-sm text-accent transition-colors hover:text-accent-press"
    >
      Dashboard →
    </Link>
  );
}
