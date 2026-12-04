"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { ICON_STROKE } from "@/components/goals/form";
import s from "./screen.module.css";

// A bottom sheet on the native modal <dialog>: the top layer puts it above the
// tab bar, and the browser handles focus trapping, Escape and returning focus
// to the opener. Frosted glass rising from the bottom edge (screen.module.css
// .sheet); a tap on the dimmed backdrop closes it. Static under reduced motion.

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // React's autoFocus runs before the dialog opens (and is lost), so the
      // browser would focus the Close button. Hand focus to the field instead,
      // or to the sheet itself when nothing asks for it (no ring on Close).
      (d.querySelector<HTMLElement>("[data-autofocus]") ?? d).focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      className={s.sheet}
      onClose={onClose}
      onClick={(e) => {
        // The dialog box itself only receives clicks on its backdrop.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`${s.sheetScroll} px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)]`}>
        <div aria-hidden className="mx-auto h-1 w-9 rounded-full bg-white/25" />
        <div className="mt-3 flex items-center justify-between">
          <h2 className="text-[17px] font-medium tracking-[-0.01em]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-white/60 hover:text-white active:bg-white/[0.06]"
          >
            <X aria-hidden size={18} strokeWidth={ICON_STROKE} />
          </button>
        </div>
        {open && <div className="mt-2">{children}</div>}
      </div>
    </dialog>
  );
}
