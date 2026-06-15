"use client";

// Gentle one-tap weigh-in on the dashboard: shown only when today's weight
// isn't logged yet, and it disappears the moment it is (the log mutation
// invalidates ["biometrics","weight"], which this query lives under). An entry
// point, not a nag — so it renders nothing while loading or once logged, and
// never for a past day being browsed.

import { todayLocal } from "@/lib/date";
import { lbToKg } from "@/lib/weight";
import { useTodayValue } from "@/components/biometrics/hooks";
import { LogValueForm } from "@/components/biometrics/LogValueForm";

export function WeighInPrompt({ date }: { date: string }) {
  const today = useTodayValue("weight", date);

  // Only nudge for the actual current day, and only once we know it's missing.
  if (date !== todayLocal() || !today.isSuccess || today.data != null) {
    return null;
  }

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
          Weigh-in
        </h2>
        <span className="text-xs text-text-faint">not logged today</span>
      </div>
      <LogValueForm type="weight" date={date} unit="lb" placeholder="Today's weight" cta="Weigh in" toStorage={lbToKg} />
    </section>
  );
}
