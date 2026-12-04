"use client";

// Goals → "Update my goal": reopens the goal planner, prefilled. Existing
// accounts are never pushed through it; it's here when they want it.

import Link from "next/link";
import { ChevronRight, Target } from "lucide-react";

export function UpdateGoalLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/plan"
      className={`flex min-h-14 items-center gap-3 rounded-full bg-white/[0.1] py-2 pl-4 pr-3 backdrop-blur-md transition-transform duration-150 active:scale-[0.98] ${className}`}
    >
      <Target aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-white/75" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-white">Update my goal</span>
        <span className="block truncate text-[13px] text-white/60">Goal, pace and targets, recalculated</span>
      </span>
      <ChevronRight aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-white/60" />
    </Link>
  );
}
