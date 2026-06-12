"use client";

// TanStack Query hooks for the logging UI. The day query ["log", date] is the
// single source of truth for the day view; every mutation invalidates it.

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { CachedFood, NutrientKey } from "@/lib/food";
import type { LogEntryDTO, Meal } from "@/lib/log/types";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export function useDayLog(date: string) {
  return useQuery({
    queryKey: ["log", date],
    queryFn: () =>
      api<{ entries: LogEntryDTO[] }>(`/api/log?date=${date}`).then((r) => r.entries),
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

export function useAddEntry(date: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { meal: Meal; foodId: string; gramsConsumed: number }) =>
      api<{ entry: LogEntryDTO }>("/api/log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date, ...input }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["log", date] }),
  });
}

export function useUpdateEntry(date: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, gramsConsumed }: { id: string; gramsConsumed: number }) =>
      api<{ entry: LogEntryDTO }>(`/api/log/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ gramsConsumed }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["log", date] }),
  });
}

export function useDeleteEntry(date: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/log/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["log", date] }),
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
