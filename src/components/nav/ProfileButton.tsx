import Link from "next/link";
import { UserRound } from "lucide-react";
import { ICON_STROKE } from "@/components/goals/form";

// The way into Settings (profile, targets, goal, sound): a small flat circle
// at the top right of every tab. 36px visual inside a 44px target; no glow.

export function ProfileButton({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/settings"
      aria-label="Profile and settings"
      className={`group grid h-11 w-11 shrink-0 place-items-center rounded-full ${className}`}
    >
      <span className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.12] text-white/85 shadow-[0_6px_20px_-8px_rgb(0_0_0/0.5)] transition-transform duration-150 ease-out group-active:scale-[0.94] motion-reduce:transition-none motion-reduce:group-active:scale-100">
        <UserRound aria-hidden size={18} strokeWidth={ICON_STROKE} />
      </span>
    </Link>
  );
}
