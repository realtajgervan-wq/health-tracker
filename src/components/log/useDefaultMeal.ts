"use client";

import { useSyncExternalStore } from "react";
import { defaultMeal } from "@/lib/log/defaultMeal";
import type { Meal } from "@/lib/log/types";

// The time-of-day meal, computed on the CLIENT only: the server snapshot is
// null, so SSR and hydration agree and the real meal appears right after
// hydration (no server-hour mismatch). Re-checked once a minute.

function subscribe(onChange: () => void) {
  const t = setInterval(onChange, 60_000);
  return () => clearInterval(t);
}

const clientMeal = (): Meal => defaultMeal();
const serverMeal = (): Meal | null => null;

export function useDefaultMeal(): Meal | null {
  return useSyncExternalStore(subscribe, clientMeal, serverMeal);
}
