"use client";

// "Why these numbers": each piece of the plan in plain words, tagged as
// research (with a checked citation and link), common coaching guidance, or
// how this app works. Shown in a sheet, one tap from the plan.

import type { Experience, Plan } from "@/lib/goals/plan";
import { NOT_MEDICAL, SOURCE_LABEL, whyTheseNumbers } from "@/lib/goals/planCopy";
import { Sheet } from "@/components/ui/Sheet";
import p from "./plan.module.css";

export function WhyList({ plan, experience }: { plan: Plan; experience: Experience }) {
  const items = whyTheseNumbers(plan, experience);
  return (
    <div className="space-y-5">
      {items.map((item) => (
        <section key={item.id} aria-labelledby={`why-${item.id}`}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={`why-${item.id}`} className="text-[15px] font-medium text-white">
              {item.title}
            </h3>
            <span className={p.tag} data-kind={item.source.kind}>
              {SOURCE_LABEL[item.source.kind]}
            </span>
          </div>
          <p className="mt-1.5 text-[14px] leading-relaxed text-white/72">{item.body}</p>
          {item.source.kind === "research" && (
            <p className="mt-1.5 text-[12px] leading-relaxed text-white/50">
              <a href={item.source.url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">
                {item.source.cite}
              </a>
            </p>
          )}
        </section>
      ))}
      <p className="text-[12px] leading-relaxed text-white/45">{NOT_MEDICAL}</p>
    </div>
  );
}

export function WhySheet({
  open,
  onClose,
  plan,
  experience,
}: {
  open: boolean;
  onClose: () => void;
  plan: Plan;
  experience: Experience;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Why these numbers">
      <WhyList plan={plan} experience={experience} />
    </Sheet>
  );
}
