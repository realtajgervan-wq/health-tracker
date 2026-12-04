"use client";

// /log is no longer a screen of its own: the day's food lives on Today's
// timeline and adding is a sheet that opens anywhere. Old links and home-screen
// bookmarks (/log, /log?date=…, /log?add=1) land on Today for that day, with
// the add sheet open when asked.

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DAY_RE } from "@/lib/date";
import { useAddFlow } from "@/components/log/AddFlow";

export default function LogPage() {
  return (
    <Suspense fallback={null}>
      <ToToday />
    </Suspense>
  );
}

function ToToday() {
  const params = useSearchParams();
  const router = useRouter();
  const { openAdd } = useAddFlow();
  const raw = params.get("date");
  const date = raw && DAY_RE.test(raw) ? raw : null;
  const add = params.has("add");

  useEffect(() => {
    router.replace(date ? `/?date=${date}` : "/");
    if (add) openAdd(date ? { date } : undefined);
  }, [router, openAdd, date, add]);

  return null;
}
