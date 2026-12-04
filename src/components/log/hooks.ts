"use client";

// TanStack Query hooks for the logging UI. The day query ["log", date] is the
// single source of truth for the day view. Every log mutation also refreshes
// ["progress"] (week strip, trends) and ["log-recent"] (Recent chips).

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "@/lib/fetch-json";
import type { CachedFood, NutrientKey } from "@/lib/food";
import type { RecentFood } from "@/lib/log/recent";
import type { LogEntryDTO } from "@/lib/log/types";
import { dayOf } from "@/lib/log/time";
import { useRewards } from "@/components/motion/RewardProvider";
import { playTick } from "@/components/motion/sound";
import { entryDelta } from "./feedback";
import { markFresh } from "./fresh";
import { rememberServing } from "./lastServing";

export const RECENT_KEY = ["log-recent"] as const;

/** Refresh everything a log change can affect. */
function invalidateLog(qc: QueryClient, date: string) {
  void qc.invalidateQueries({ queryKey: ["log", date] });
  void qc.invalidateQueries({ queryKey: ["progress"] });
  void qc.invalidateQueries({ queryKey: RECENT_KEY });
}

export function useDayLog(date: string) {
  return useQuery({
    queryKey: ["log", date],
    queryFn: () =>
      api<{ entries: LogEntryDTO[] }>(`/api/log?date=${date}`).then((r) => r.entries),
  });
}

/** Recently logged foods, one per food, newest first (Recent chips). */
export function useRecentFoods(limit = 30) {
  return useQuery({
    queryKey: [...RECENT_KEY, limit],
    queryFn: () =>
      api<{ recent: RecentFood[] }>(`/api/log/recent?limit=${limit}`).then((r) => r.recent),
    staleTime: 60_000,
  });
}

export function useFoodSearch(query: string) {
  const debounced = useDebounced(query.trim(), 350);
  return {
    query: debounced,
    result: useQuery({
      queryKey: ["food-search", debounced],
      queryFn: () =>
        api<{ foods: CachedFood[] }>(
          `/api/foods/search?q=${encodeURIComponent(debounced)}`,
        ).then((r) => r.foods.filter((f) => f.id !== null)),
      enabled: debounced.length >= 2,
      staleTime: 5 * 60_000, // results are server-cached; don't re-hit USDA
    }),
  };
}

export interface CustomFoodPayload {
  name: string;
  brand: string | null;
  servingGrams: number;
  /** Per-serving label values; omitted keys are stored as null (unknown). */
  perServing: Partial<Record<NutrientKey, number>>;
}

/** Create (no id) or update (id) a custom food; returns it ready to log. */
export function useSaveCustomFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: string; payload: CustomFoodPayload }) =>
      api<{ food: CachedFood }>(
        id ? `/api/foods/custom/${id}` : "/api/foods/custom",
        {
          method: id ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        },
      ).then((r) => r.food),
    // Custom foods appear in search results; drop stale cached searches.
    onSuccess: () => qc.invalidateQueries({ queryKey: ["food-search"] }),
  });
}

/**
 * Log a food at a local time ("YYYY-MM-DDTHH:MM"; its day is the entry's
 * date). On success the entry shows immediately (cache append, then a
 * refetch), its serving is remembered, and the quiet feedback channel + log
 * tick fire.
 */
export function useAddEntry() {
  const qc = useQueryClient();
  const { emitFeedback } = useRewards();
  return useMutation({
    mutationFn: (input: { foodId: string; gramsConsumed: number; loggedAt: string }) =>
      api<{ entry: LogEntryDTO }>("/api/log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date: dayOf(input.loggedAt), ...input }),
      }).then((r) => r.entry),
    onSuccess: (entry) => {
      markFresh(entry.id);
      qc.setQueryData<LogEntryDTO[]>(["log", entry.date], (old) =>
        old && !old.some((e) => e.id === entry.id) ? [...old, entry] : old,
      );
      rememberServing(entry.food.id, entry.gramsConsumed);
      emitFeedback({ kind: "logged", date: entry.date, delta: entryDelta(entry) });
      playTick();
      invalidateLog(qc, entry.date);
    },
  });
}

export interface QuickInput {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  name: string;
}

/** Quick add: typed calories and macros at a local time. Same feedback as
 *  any other add. */
export function useQuickAdd() {
  const qc = useQueryClient();
  const { emitFeedback } = useRewards();
  return useMutation({
    mutationFn: ({ loggedAt, ...values }: QuickInput & { loggedAt: string }) =>
      api<{ entry: LogEntryDTO }>("/api/log/quick", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date: dayOf(loggedAt), loggedAt, ...values }),
      }).then((r) => r.entry),
    onSuccess: (entry) => {
      markFresh(entry.id);
      qc.setQueryData<LogEntryDTO[]>(["log", entry.date], (old) =>
        old && !old.some((e) => e.id === entry.id) ? [...old, entry] : old,
      );
      emitFeedback({ kind: "logged", date: entry.date, delta: entryDelta(entry) });
      playTick();
      invalidateLog(qc, entry.date);
    },
  });
}

/** Is the nutrition-label photo reader switched on on this server? (A plain
 *  probe: anything but a clear yes hides the option.) */
export function useLabelReaderEnabled(): boolean {
  const q = useQuery({
    queryKey: ["label-reader"],
    queryFn: () =>
      fetch("/api/foods/label")
        .then((r) => (r.ok ? r.json() : null))
        .then((body: { enabled?: unknown } | null) => body?.enabled === true)
        .catch(() => false),
    staleTime: Infinity,
    retry: false,
  });
  return q.data === true;
}

/** Look a barcode up (shared Open Food Facts cache). null = no such product. */
export async function lookupBarcode(code: string): Promise<CachedFood | null> {
  try {
    const { food } = await api<{ food: CachedFood }>(`/api/foods/barcode/${encodeURIComponent(code)}`);
    return food;
  } catch (error) {
    if ((error as { status?: number }).status === 404) return null;
    throw error;
  }
}

/** Change an entry's amount and/or time. A time on another day moves it:
 *  both days refresh. */
export function useUpdateEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      entry,
      ...patch
    }: {
      entry: LogEntryDTO;
      gramsConsumed?: number;
      loggedAt?: string;
      quick?: QuickInput;
    }) =>
      api<{ entry: LogEntryDTO }>(`/api/log/${entry.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      }).then((r) => r.entry),
    onSuccess: (updated, { entry }) => {
      // Reflect the change at once: drop it from the old day, put it on the new.
      qc.setQueryData<LogEntryDTO[]>(["log", entry.date], (old) =>
        old?.flatMap((e) => (e.id !== updated.id ? [e] : updated.date === entry.date ? [updated] : [])),
      );
      if (updated.date !== entry.date) {
        qc.setQueryData<LogEntryDTO[]>(["log", updated.date], (old) =>
          old && !old.some((e) => e.id === updated.id) ? [...old, updated] : old,
        );
        invalidateLog(qc, updated.date);
      }
      invalidateLog(qc, entry.date);
    },
  });
}

/** Copy one entry or a whole eating moment to a time (and day). The earliest
 *  lands at `loggedAt`; the rest keep their spacing. */
export function useCopyEntries() {
  const qc = useQueryClient();
  const { emitFeedback } = useRewards();
  return useMutation({
    mutationFn: (input: { ids: string[]; loggedAt: string }) =>
      api<{ entries: LogEntryDTO[] }>("/api/log/copy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      }).then((r) => r.entries),
    onSuccess: (entries, input) => {
      const day = dayOf(input.loggedAt);
      for (const e of entries) markFresh(e.id);
      qc.setQueryData<LogEntryDTO[]>(["log", day], (old) =>
        old ? [...old, ...entries.filter((e) => !old.some((o) => o.id === e.id))] : old,
      );
      const delta = entries.map(entryDelta).reduce<ReturnType<typeof entryDelta>>(
        (acc, d) => ({
          kcal: (acc.kcal ?? 0) + (d.kcal ?? 0),
          protein: (acc.protein ?? 0) + (d.protein ?? 0),
          carbs: (acc.carbs ?? 0) + (d.carbs ?? 0),
          fat: (acc.fat ?? 0) + (d.fat ?? 0),
        }),
        {},
      );
      emitFeedback({ kind: "logged", date: day, delta });
      playTick();
      invalidateLog(qc, day);
    },
  });
}

/** Move a whole eating moment (same spacing) to another time or day. */
export function useMoveEntries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { entries: LogEntryDTO[]; loggedAt: string }) =>
      api<{ entries: LogEntryDTO[] }>("/api/log/move", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: input.entries.map((e) => e.id), loggedAt: input.loggedAt }),
      }).then((r) => r.entries),
    onSuccess: (moved, { entries }) => {
      const ids = new Set(moved.map((e) => e.id));
      const from = new Set(entries.map((e) => e.date));
      const to = dayOf(moved[0]?.loggedAt ?? "");
      for (const day of from) {
        qc.setQueryData<LogEntryDTO[]>(["log", day], (old) => old?.filter((e) => !ids.has(e.id)));
        invalidateLog(qc, day);
      }
      qc.setQueryData<LogEntryDTO[]>(["log", to], (old) =>
        old ? [...old.filter((e) => !ids.has(e.id)), ...moved] : old,
      );
      invalidateLog(qc, to);
    },
  });
}

export function useDeleteEntry(date: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/log/${id}`, { method: "DELETE" }),
    onSuccess: (_void, id) => {
      qc.setQueryData<LogEntryDTO[]>(["log", date], (old) => old?.filter((e) => e.id !== id));
      invalidateLog(qc, date);
    },
  });
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}
