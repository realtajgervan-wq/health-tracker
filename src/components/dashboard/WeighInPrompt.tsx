"use client";

// Gentle, optional one-tap weigh-in on Today (fake glass, neutral copy: weight
// is data, never judged): shown only when today's weight
// isn't logged yet, and it disappears the moment it is (the log mutation
// invalidates ["biometrics","weight"], which this query lives under). An entry
// point, not a nag — so it renders nothing while loading or once logged, and
// never for a past day being browsed.

import { todayLocal } from "@/lib/date";
import { lbToKg } from "@/lib/weight";
import { useTodayValue } from "@/components/biometrics/hooks";
import { LogValueForm } from "@/components/biometrics/LogValueForm";
import { GlassCard } from "@/components/ui/Glass";

export function WeighInPrompt({ date, className = "" }: { date: string; className?: string }) {
  const today = useTodayValue("weight", date);

  // Only nudge for the actual current day, and only once we know it's missing.
  if (date !== todayLocal() || !today.isSuccess || today.data != null) {
    return null;
  }

  return (
    <GlassCard as="section" aria-labelledby="weigh-in-title" className={className}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="weigh-in-title" className="text-body font-medium text-text">
          Weigh-in
        </h2>
        <span className="text-label text-text-faint">Optional</span>
      </div>
      <LogValueForm type="weight" date={date} unit="lb" placeholder="Today's weight" cta="Log weight" toStorage={lbToKg} />
    </GlassCard>
  );
}
