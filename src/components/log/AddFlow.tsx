"use client";

// The app-wide add flow. The tab bar's + opens it from any screen without a
// navigation; it logs onto the day being viewed (Today registers its day with
// useViewedDay) or today. It also owns the one quiet toast that confirms adds
// (with Undo), moves and copies.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { todayLocal } from "@/lib/date";
import type { LogEntryDTO } from "@/lib/log/types";
import { AddFoodOverlay } from "./AddFoodOverlay";
import { UndoToast, type Toast } from "./UndoToast";

interface AddFlow {
  /** Open the add sheet for a day (defaults to the viewed day, else today). */
  openAdd: (opts?: { date?: string }) => void;
  /** A quiet confirmation ("Copied 3 items to Tomorrow"). */
  notify: (text: string) => void;
  /** Confirm a new entry with Undo. */
  confirmLogged: (entry: LogEntryDTO) => void;
  /** Today's page tells the flow which day it shows. */
  setViewedDay: (day: string | null) => void;
}

const Ctx = createContext<AddFlow | null>(null);

export function AddFlowProvider({ children }: { children: ReactNode }) {
  const [addDate, setAddDate] = useState<string | null>(null);
  // The viewed day is captured when the toast is raised (refs aren't read
  // during render).
  const [toast, setToast] = useState<{ toast: Toast; viewedDate: string } | null>(null);
  const viewed = useRef<string | null>(null);

  const openAdd = useCallback((opts?: { date?: string }) => {
    setAddDate(opts?.date ?? viewed.current ?? todayLocal());
  }, []);
  const raise = useCallback((make: (id: number) => Toast) => {
    const viewedDate = viewed.current ?? todayLocal();
    setToast((t) => ({ toast: make((t?.toast.id ?? 0) + 1), viewedDate }));
  }, []);
  const notify = useCallback(
    (text: string) => raise((id) => ({ id, kind: "note", text })),
    [raise],
  );
  const confirmLogged = useCallback(
    (entry: LogEntryDTO) => raise((id) => ({ id, kind: "logged", entry })),
    [raise],
  );
  const setViewedDay = useCallback((day: string | null) => {
    viewed.current = day;
  }, []);
  const dismiss = useCallback(() => setToast(null), []);

  const value = useMemo(
    () => ({ openAdd, notify, confirmLogged, setViewedDay }),
    [openAdd, notify, confirmLogged, setViewedDay],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {addDate && (
        <AddFoodOverlay date={addDate} onClose={() => setAddDate(null)} onLogged={confirmLogged} />
      )}
      {toast && (
        <UndoToast
          key={toast.toast.id}
          toast={toast.toast}
          viewedDate={toast.viewedDate}
          onDone={dismiss}
        />
      )}
    </Ctx.Provider>
  );
}

export function useAddFlow(): AddFlow {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAddFlow outside AddFlowProvider");
  return ctx;
}

/** Register the day a screen shows, so + logs onto it. */
export function useViewedDay(day: string) {
  const { setViewedDay } = useAddFlow();
  useEffect(() => {
    setViewedDay(day);
    return () => setViewedDay(null);
  }, [day, setViewedDay]);
}
