"use client";

// "Play your story": the Goals journey as a Wrapped-style story, reusing the
// Weekly Wrapped viewer and its living backdrop (src/components/progress/story). Presentation only:
// every number comes from the same Journey the tab shows. Wins first; weight
// slides are neutral facts toward the user's own target.

import { shortDay } from "@/lib/date";
import { kgToLb } from "@/lib/weight";
import { paceWords, type Journey } from "@/lib/journey/journey";
import { fmt } from "@/components/log/format";
import { StoryViewer, type StorySlide } from "@/components/progress/story/StoryViewer";
import { CountUp, Rise, SlideHeading, Unit } from "@/components/progress/story/parts";
import { WIDE } from "@/components/progress/story/World";
import { PaceSlide } from "@/components/progress/story/templates/Moments";

const pct = (v: number) => Math.round(v * 100);

export function GoalStory({
  j,
  today,
  onClose,
}: {
  j: Journey;
  today: string;
  onClose: () => void;
}) {
  return <StoryViewer title="Your goals so far" slides={slides(j, Number(today.slice(0, 4)), onClose)} onClose={onClose} />;
}

function slides(j: Journey, year: number, onClose: () => void): StorySlide[] {
  const out: StorySlide[] = [];
  if (!j.startedOn) return out;

  out.push({
    key: "opener",
    name: "Your goals so far",
    duration: 6500,
    body: (
      <div>
        <SlideHeading kicker="Your goals so far" title={`Since ${shortDay(j.startedOn, year)}`} />
        <Rise i={1} className="mt-14">
          <p className="num text-[5.5rem] font-extralight leading-none tracking-tight text-white">
            <CountUp value={j.dayNumber} />
          </p>
          <p className="mt-3 text-h2 font-light text-white/70">days in</p>
        </Rise>
        <Rise i={3} className="mt-16">
          <p className="text-label text-white/45">Tap or swipe to step through.</p>
        </Rise>
      </div>
    ),
  });

  out.push({
    key: "showing-up",
    name: "Showing up",
    duration: 6500,
    body: (
      <div>
        <SlideHeading kicker="Showing up" title="You kept coming back" />
        <div className="mt-12 space-y-9">
          <Rise i={1}>
            <p className="num text-[3.5rem] font-extralight leading-none text-white">
              <CountUp value={j.daysLogged} />
              <Unit>days logged</Unit>
            </p>
          </Rise>
          <Rise i={2}>
            <p className="num text-[3.5rem] font-extralight leading-none text-white">
              <CountUp value={j.longestStreak} />
              <Unit>longest streak</Unit>
            </p>
          </Rise>
          <Rise i={3}>
            <p className="num text-[3.5rem] font-extralight leading-none text-white">
              <CountUp value={j.daysLocked} />
              <Unit>days locked</Unit>
            </p>
          </Rise>
        </div>
      </div>
    ),
  });

  const protein = j.thenNow?.protein;
  if (protein) {
    out.push({
      key: "then-now",
      name: "Then and now",
      duration: 6500,
      body: (
        <div>
          <SlideHeading kicker="Then and now" title="Protein, month one vs this month" />
          <Rise i={1} className="mt-12">
            <p className="num text-[1.75rem] font-light text-white/50">{pct(protein.then)}% of days</p>
            <p className="mt-1 text-label text-white/45">your first month</p>
          </Rise>
          <Rise i={2} className="mt-8">
            <p className="num text-[5rem] font-extralight leading-none text-white">
              <CountUp value={pct(protein.now)} />%
            </p>
            <p className="mt-2 text-label text-white/60">of days this month</p>
          </Rise>
        </div>
      ),
    });
  }

  const w = j.weight;
  if (w && w.totalKg > 0) {
    out.push({
      key: "weight",
      name: "Toward your target",
      duration: 7500,
      body: (
        <PaceSlide
          year={year}
          m={{
            type: "pace",
            topic: "weight",
            template: "pace",
            priority: 0,
            neutral: true,
            kicker: "Toward your target",
            title: w.reached ? "You're at your target weight" : w.pace ? paceWords(w.pace.status) : `${fmt(kgToLb(w.goalKg), 1)} lb`,
            pace: w,
            teaser: "",
            chip: "",
          }}
        />
      ),
    });
  }

  out.push({
    key: "next",
    name: "What's next",
    camera: WIDE,
    body: (
      <div>
        <SlideHeading kicker="What's next" title={j.next ? j.next.label : "Keep going"} />
        {j.next && (
          <Rise i={1} className="mt-12">
            <p className="text-[1.5rem] font-light text-white">{j.next.remaining}</p>
          </Rise>
        )}
        <Rise i={2} className="mt-16">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-12 items-center rounded-full bg-white px-7 text-[15px] font-medium text-[#0b0f14] active:scale-[0.97]"
          >
            Done
          </button>
        </Rise>
      </div>
    ),
  });

  return out;
}
