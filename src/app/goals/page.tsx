"use client";

// Goals: how far you've come (src/lib/journey), not a settings page. Reads
// the all-time aggregate the Trends charts use plus the goal row, and shows
// the journey on the scenery photo: days since you started, weight toward
// your target and its pace, showing up, then vs now, milestones. "Play your
// story" opens it as a Wrapped-style story. The editors that used to live
// here are in Settings (the profile button, top right).

import { useMemo, useState, useSyncExternalStore } from "react";
import { todayLocal } from "@/lib/date";
import { journey } from "@/lib/journey/journey";
import { useGoal } from "@/components/dashboard/hooks";
import { useProgress } from "@/components/progress/hooks";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProfileButton } from "@/components/nav/ProfileButton";
import { ErrorNote } from "@/components/goals/form";
import { JourneyView } from "@/components/goals/journey/JourneyView";
import { GoalStory } from "@/components/goals/journey/GoalStory";
import { UpdateGoalLink } from "@/components/goals/UpdateGoalLink";

/** All time: the aggregate starts at the first logged day it finds. */
const ALL_TIME_FROM = "2000-01-01";

// "Today" is decided on the client only (see the Today page): the route is
// prerendered, so the server renders the header alone.
const noSubscribe = () => () => {};

export default function GoalsPage() {
  const today = useSyncExternalStore(noSubscribe, todayLocal, () => null);
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-10">
      <PageHeader label="Goals" meta="How far you've come" right={<ProfileButton className="-mr-1.5" />} />
      {today && <Journey today={today} />}
      <UpdateGoalLink className="mt-10" />
    </main>
  );
}

function Journey({ today }: { today: string }) {
  const { agg, isLoading, isError } = useProgress(ALL_TIME_FROM, today);
  const goal = useGoal();
  const [story, setStory] = useState(false);

  const j = useMemo(
    () =>
      agg && goal.data
        ? journey(
            agg,
            {
              weightTargetKg: goal.data.weightTargetKg,
              mode: goal.data.mode,
              targetRate: goal.data.targetRate,
            },
            today,
          )
        : null,
    [agg, goal.data, today],
  );

  if (isError || goal.isError) {
    return (
      <ErrorNote className="mt-16 justify-center">
        Couldn&apos;t load your progress. Check the connection and try again.
      </ErrorNote>
    );
  }
  if (isLoading || !j) {
    return (
      <p className="mt-16 text-center text-[15px] text-white/40" aria-live="polite">
        Loading…
      </p>
    );
  }

  return (
    <>
      <JourneyView j={j} today={today} onPlay={() => setStory(true)} />
      {story && <GoalStory j={j} today={today} onClose={() => setStory(false)} />}
    </>
  );
}
