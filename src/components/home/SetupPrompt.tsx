"use client";

// A quiet invitation on Today for accounts that skipped (or never reached)
// the first-run questions: until a profile exists the targets are general
// adult defaults. Disappears once a profile is saved. Never blocks Today.

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useProfile } from "@/components/goals/hooks";

export function SetupPrompt({ className = "" }: { className?: string }) {
  const profile = useProfile();
  if (!profile.isSuccess || profile.data.profile !== null) return null;

  return (
    <Link
      href="/welcome"
      className={`flex min-h-14 items-center justify-between gap-3 rounded-full bg-white/[0.1] py-2 pl-5 pr-3 backdrop-blur-md transition-transform duration-150 active:scale-[0.98] ${className}`}
    >
      <span>
        <span className="block text-[15px] font-medium text-white">Fit your targets to you</span>
        <span className="block text-[13px] text-white/60">A few quick questions. About a minute.</span>
      </span>
      <ChevronRight aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-white/60" />
    </Link>
  );
}
