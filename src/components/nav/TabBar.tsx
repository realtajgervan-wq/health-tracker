"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartLine, PersonStanding, Plus, Sun, Target, type LucideIcon } from "lucide-react";
import { useAddFlow } from "@/components/log/AddFlow";
import s from "./tabbar.module.css";

// Bottom tab bar (DESIGN-v2 §Navigation): Today, Trends, [+ Add], Body, Goals.
// The + opens the add sheet over whatever screen is showing (no navigation).
// A frosted capsule (backdrop blur #2 of 3) floating over the safe area, with
// the Log action as a raised accent circle. One icon set, one stroke width.
// Routes are unchanged; only the labels are new (PLAN §1).

const STROKE = 1.75;

interface Tab {
  href: string;
  label: string;
  Icon: LucideIcon;
}

const LEFT: Tab[] = [
  { href: "/", label: "Today", Icon: Sun },
  { href: "/progress", label: "Trends", Icon: ChartLine },
];
const RIGHT: Tab[] = [
  { href: "/biometrics", label: "Body", Icon: PersonStanding },
  { href: "/goals", label: "Goals", Icon: Target },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function TabLink({ tab, active }: { tab: Tab; active: boolean }) {
  const { href, label, Icon } = tab;
  return (
    <Link href={href} className={s.tab} aria-current={active ? "page" : undefined}>
      <span aria-hidden className={s.glow} />
      <Icon aria-hidden className={s.icon} size={20} strokeWidth={STROKE} />
      <span className={s.label}>{label}</span>
    </Link>
  );
}

/** Screens outside the signed-in app (auth, first run) have no tab bar. */
const NO_TABS = ["/sign-in", "/sign-up", "/auth", "/welcome", "/plan"];

export function TabBar() {
  const pathname = usePathname() ?? "/";
  const { openAdd } = useAddFlow();
  if (NO_TABS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  return (
    <nav aria-label="Main" className={s.shell}>
      <div className={`glass-blur ${s.bar}`}>
        {LEFT.map((tab) => (
          <TabLink key={tab.href} tab={tab} active={isActive(pathname, tab.href)} />
        ))}
        <div className={s.logSlot}>
          <button
            type="button"
            onClick={() => openAdd()}
            aria-label="Add food"
            aria-haspopup="dialog"
            className={s.log}
          >
            <Plus aria-hidden size={22} strokeWidth={STROKE} />
          </button>
        </div>
        {RIGHT.map((tab) => (
          <TabLink key={tab.href} tab={tab} active={isActive(pathname, tab.href)} />
        ))}
      </div>
    </nav>
  );
}
