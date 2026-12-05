"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, Rocket, ScanBarcode, Search, X } from "lucide-react";
import type { CachedFood } from "@/lib/food";
import { scaleProfile } from "@/lib/food/scale";
import type { LogEntryDTO } from "@/lib/log/types";
import { formatClock } from "@/lib/log/time";
import { Button } from "@/components/ui/Button";
import { CustomFoodForm } from "./CustomFoodForm";
import { useAddEntry, useFoodSearch, useRecentFoods } from "./hooks";
import { QuickAddStep } from "./QuickAdd";
import { ScanStep, type AddYourself } from "./scan/ScanStep";
import { useLabelReader } from "./scan/labelClient";
import { FoodIcon } from "@/components/food/FoodIcon";
import { FIELD, fmt, fmtMicro, LABEL, MICRO_LABELS, NUM_FIELD } from "./format";
import { storedServing } from "./lastServing";
import { HUE, MacroPill } from "./TotalsBar";
import { defaultTimeFor, TimePill } from "./when";
import s from "./log.module.css";

// The add sheet (+ from any screen). At the top, WHEN (defaults to now; one
// tap opens the time wheel) and the ways to add: Search, Scan barcode, Quick
// add, and Photo of label when the label reader is switched on. Below, Recent
// chips: one tap logs that food with its last serving, and the page offers
// Undo. Search -> pick -> serving (remembered) -> add is the full path. No
// meal to choose: the time is all that's recorded. Custom foods (SPEC §11):
// create from search, edit from the serving step. Scan opens the camera; a
// found product goes to the serving step, a missing one offers "Add it
// yourself" (a private food for that code). Photo of label opens the camera
// and fills a new custom food from the label.

const STROKE = 1.75;
const RECENT_CHIPS = 12;
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function AddFoodOverlay({
  date,
  onClose,
  onLogged,
}: {
  /** The day to log onto (the time defaults to now on it). */
  date: string;
  onClose: () => void;
  /** Called with each entry created here (e.g. to show Undo). */
  onLogged?: (entry: LogEntryDTO) => void;
}) {
  const [selected, setSelected] = useState<CachedFood | null>(null);
  const [mode, setMode] = useState<"home" | "scan" | "quick">("home");
  const [form, setForm] = useState<
    | { mode: "create"; initialName: string; seed?: AddYourself; photo?: File }
    | { mode: "edit" }
    | null
  >(null);
  const labelReader = useLabelReader();
  const labelEnabled = labelReader.data?.enabled === true;
  // Mounted only after a tap (never during SSR), so reading the clock is safe.
  const [loggedAt, setLoggedAt] = useState(() => defaultTimeFor(date));

  function back() {
    if (form) setForm(null); // create -> search/scan, edit -> serving step
    else if (selected) setSelected(null);
    else if (mode !== "home") setMode("home");
    else onClose();
  }

  function added(entry: LogEntryDTO) {
    onLogged?.(entry);
    onClose();
  }

  // A real modal while open: Escape closes, Tab wraps inside the sheet, the
  // tab bar is inert (it sits under the scrim, outside the dialog), and the
  // page behind doesn't scroll.
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((el) => el.getClientRects().length > 0);
      // Always cycle ourselves: Safari's default Tab order skips buttons, so
      // letting the browser move focus would drop it onto <body> mid-sheet.
      e.preventDefault();
      if (focusables.length === 0) {
        dialog.focus();
        return;
      }
      const idx = focusables.indexOf(document.activeElement as HTMLElement);
      const next =
        idx === -1
          ? e.shiftKey
            ? focusables.length - 1
            : 0
          : (idx + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
      focusables[next].focus();
    };
    window.addEventListener("keydown", onKey);

    const tabBar = document.querySelector<HTMLElement>('nav[aria-label="Main"]');
    const wasInert = tabBar?.inert ?? false;
    if (tabBar) tabBar.inert = true;

    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      if (tabBar) tabBar.inert = wasInert;
      html.style.overflow = prev;
    };
  }, []);

  const title = form
    ? form.mode === "create"
      ? form.seed
        ? "Add it yourself"
        : "New custom food"
      : `Edit ${selected?.name}`
    : selected
      ? selected.name
      : mode === "scan"
        ? "Scan barcode"
        : mode === "quick"
          ? "Quick add"
          : "Add food";

  return (
    <>
      <div aria-hidden className={s.scrim} onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-food-title"
        className={`glass-blur ${s.sheet}`}
      >
        <div aria-hidden className={s.grabber} />
        <header className="flex items-center gap-1 px-3 pb-2 pt-2">
          {form || selected || mode !== "home" ? (
            <button
              type="button"
              onClick={back}
              aria-label="Back"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted transition-colors duration-[var(--dur-micro)] hover:text-text active:bg-white/5"
            >
              <ChevronLeft aria-hidden size={22} strokeWidth={STROKE} />
            </button>
          ) : (
            <span aria-hidden className="w-2" />
          )}
          <h2
            id="add-food-title"
            className="min-w-0 flex-1 truncate text-h2 font-medium tracking-tight text-text"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted transition-colors duration-[var(--dur-micro)] hover:text-text active:bg-white/5"
          >
            <X aria-hidden size={20} strokeWidth={STROKE} />
          </button>
        </header>

        {!form && (
          <div className="flex items-center gap-3 px-5 pb-3">
            <span className="text-[13px] text-white/55">When</span>
            <TimePill value={loggedAt} onChange={setLoggedAt} />
          </div>
        )}

        {form ? (
          <CustomFoodForm
            initial={form.mode === "edit" ? selected ?? undefined : undefined}
            initialName={form.mode === "create" ? form.initialName : undefined}
            seed={form.mode === "create" ? form.seed : undefined}
            photo={form.mode === "create" ? form.photo : undefined}
            labelEnabled={labelEnabled}
            onSaved={(food) => {
              setSelected(food);
              setForm(null);
            }}
          />
        ) : selected ? (
          <ServingStep
            food={selected}
            loggedAt={loggedAt}
            onAdded={added}
            onEdit={selected.source === "custom" ? () => setForm({ mode: "edit" }) : undefined}
          />
        ) : mode === "scan" ? (
          <ScanStep
            onFound={setSelected}
            onEnterNumbers={(seed) => setForm({ mode: "create", initialName: seed.name, seed })}
            onLabelPhoto={
              labelEnabled
                ? (seed, photo) => setForm({ mode: "create", initialName: seed.name, seed, photo })
                : undefined
            }
          />
        ) : mode === "quick" ? (
          <QuickAddStep loggedAt={loggedAt} onAdded={added} />
        ) : (
          <SearchStep
            loggedAt={loggedAt}
            onPick={setSelected}
            onAdded={added}
            onCreate={(initialName) => setForm({ mode: "create", initialName })}
            onLabelPhoto={labelEnabled ? (photo) => setForm({ mode: "create", initialName: "", photo }) : undefined}
            onMode={setMode}
          />
        )}
      </div>
    </>
  );
}

function SearchStep({
  loggedAt,
  onPick,
  onAdded,
  onCreate,
  onLabelPhoto,
  onMode,
}: {
  loggedAt: string;
  onPick: (food: CachedFood) => void;
  onAdded: (entry: LogEntryDTO) => void;
  onCreate: (initialName: string) => void;
  /** Present only when the label reader is set up. */
  onLabelPhoto?: (photo: File) => void;
  onMode: (mode: "scan" | "quick") => void;
}) {
  const [input, setInput] = useState("");
  const { query, result } = useFoodSearch(input);
  // No autofocus: the sheet opens on its choices (search, scan, quick add,
  // label) with the keyboard down, so none of them is hidden under it.

  const showRecent = input.trim().length < 2;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="relative mx-5 block">
        <Search
          aria-hidden
          size={18}
          strokeWidth={STROKE}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted"
        />
        <input
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search foods"
          aria-label="Search foods"
          className={`w-full pl-11 ${FIELD}`}
        />
      </label>

      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 ${s.safeBottom}`}>
        {showRecent && (
          <div role="group" aria-label="Other ways to add" className={`${s.options} -mx-1 mb-5`}>
            <button type="button" onClick={() => onMode("scan")} className={s.option}>
              <FoodIcon icon={ScanBarcode} size={44} />
              Scan barcode
            </button>
            <button type="button" onClick={() => onMode("quick")} className={s.option}>
              <FoodIcon icon={Rocket} food={{ name: "Quick add", source: "quick" }} size={44} />
              Quick add
            </button>
            {onLabelPhoto && (
              // A real file input (the camera on phones) under the tile, so
              // the tap itself opens the camera, as iOS requires.
              <label className={`${s.option} cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent`}>
                <FoodIcon icon={Camera} size={44} />
                Photo of label
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) onLabelPhoto(file);
                  }}
                />
              </label>
            )}
          </div>
        )}
        {showRecent && <RecentChips loggedAt={loggedAt} onAdded={onAdded} />}

        {result.isFetching && (
          <p className="px-1 py-3 text-body text-text-muted">Searching…</p>
        )}
        {result.isError && (
          <p className="px-1 py-3 text-body text-text-muted">
            Search didn&apos;t go through. Check the connection and try again.
          </p>
        )}
        {!showRecent && result.data?.length === 0 && (
          <div className="px-1 py-3">
            <p className="text-body text-text-muted">
              No foods found for &ldquo;{query}&rdquo;.
            </p>
            <Button className="mt-3 w-full" onClick={() => onCreate(query)}>
              Create a custom food
            </Button>
          </div>
        )}

        {!showRecent && result.data && result.data.length > 0 && (
          <ul className="glass overflow-hidden">
            {result.data.map((food) => {
              const p = food.per100g;
              return (
                <li key={`${food.source}:${food.sourceId}`} className="border-t border-line first:border-0">
                  <button
                    type="button"
                    onClick={() => onPick(food)}
                    className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-[var(--dur-micro)] active:bg-white/[0.04]"
                  >
                    <FoodIcon food={food} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-body text-text">{food.name}</span>
                        {food.source === "custom" && (
                          <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] text-accent shadow-[inset_0_0_0_1px_rgb(154_219_228/0.35)]">
                            Custom
                          </span>
                        )}
                      </span>
                      <span className="num mt-0.5 block truncate text-label text-text-muted">
                        {food.brand && <span className="text-text-faint">{food.brand} · </span>}
                        {fmt(p.energy_kcal)} kcal · <span className="text-protein">P</span>{" "}
                        {fmt(p.protein_g, 1)} · <span className="text-carbs">C</span>{" "}
                        {fmt(p.carbs_g, 1)} · <span className="text-fat">F</span> {fmt(p.fat_g, 1)}
                        <span className="text-text-faint"> per 100 g</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {(showRecent || (result.data && result.data.length > 0)) && (
          <Button
            variant="secondary"
            className="mt-4 w-full"
            onClick={() => onCreate(showRecent ? input.trim() : query)}
          >
            Create custom food
          </Button>
        )}
      </div>
    </div>
  );
}

/** One-tap re-log: the newest foods with the serving they were last logged with. */
function RecentChips({
  loggedAt,
  onAdded,
}: {
  loggedAt: string;
  onAdded: (entry: LogEntryDTO) => void;
}) {
  const recent = useRecentFoods();
  const add = useAddEntry();
  const [pendingId, setPendingId] = useState<string | null>(null);

  if (recent.isError) return null;
  const chips = recent.data?.slice(0, RECENT_CHIPS) ?? [];

  return (
    <section aria-labelledby="recent-title" className="mb-5">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 id="recent-title" className={LABEL}>
          Recent
        </h3>
        {chips.length > 0 && (
          <p className="text-label text-text-faint">Tap to add your usual</p>
        )}
      </div>

      {recent.isPending ? (
        <div aria-hidden className={s.chips}>
          {[112, 88, 128, 96].map((w) => (
            <span key={w} className={s.chipSkeleton} style={{ width: w }} />
          ))}
        </div>
      ) : chips.length === 0 ? (
        <p className="text-body text-text-muted">
          Foods you log show up here for one-tap adds.
        </p>
      ) : (
        <ul className={s.chips}>
          {chips.map((r) => (
            <li key={r.food.id} className="flex">
              <button
                type="button"
                disabled={add.isPending}
                data-pending={pendingId === r.food.id && add.isPending ? "" : undefined}
                aria-label={`Add ${r.food.name}, ${fmt(r.gramsConsumed)} g, at ${formatClock(loggedAt)}`}
                onClick={() => {
                  setPendingId(r.food.id);
                  add.mutate(
                    { foodId: r.food.id, gramsConsumed: r.gramsConsumed, loggedAt },
                    { onSuccess: onAdded },
                  );
                }}
                className={`glass ${s.chip}`}
              >
                <span className="truncate text-sm">{r.food.name}</span>
                <span className="num shrink-0 text-label text-text-muted">
                  {fmt(r.gramsConsumed)} g
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {add.isError && (
        <p className="mt-2 text-label text-warn">Couldn&apos;t add that. Tap to try again.</p>
      )}
    </section>
  );
}

function ServingStep({
  food,
  loggedAt,
  onAdded,
  onEdit,
}: {
  food: CachedFood;
  loggedAt: string;
  onAdded: (entry: LogEntryDTO) => void;
  /** Present only for custom foods: reopen the entry form prefilled. */
  onEdit?: () => void;
}) {
  const recent = useRecentFoods();
  // Remembered serving: the server's last-logged grams first, then this
  // device's memory, then the food's default.
  const [remembered] = useState<number | null>(() => {
    const fromServer = recent.data?.find((r) => r.food.id === food.id)?.gramsConsumed;
    return fromServer ?? (food.id ? storedServing(food.id) : null);
  });
  const [grams, setGrams] = useState(String(remembered ?? food.defaultServingG));
  const add = useAddEntry();

  const parsedGrams = Number(grams);
  const gramsValid = Number.isFinite(parsedGrams) && parsedGrams > 0;
  const scaled = scaleProfile(food.per100g, gramsValid ? parsedGrams : 0);
  const micros = MICRO_LABELS.filter(([key]) => food.per100g[key] !== null);

  const options = [
    ...(remembered !== null && !food.servingOptions.some((o) => o.grams === remembered)
      ? [{ label: "Last time", grams: remembered }]
      : []),
    ...food.servingOptions,
  ];

  function submit() {
    if (!gramsValid || !food.id) return;
    add.mutate({ foodId: food.id, gramsConsumed: parsedGrams, loggedAt }, { onSuccess: onAdded });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
        {onEdit && (
          <Button variant="secondary" className="mb-4 w-full" onClick={onEdit}>
            Edit custom food
          </Button>
        )}

        {options.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {options.map((option) => {
              const on = parsedGrams === option.grams;
              return (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => setGrams(String(option.grams))}
                  aria-pressed={on}
                  className={`min-h-11 rounded-full px-4 text-sm transition-[color,background-color,box-shadow] duration-[var(--dur-micro)] ${
                    on
                      ? "bg-accent/12 text-accent shadow-[inset_0_0_0_1px_rgb(154_219_228/0.35)]"
                      : "text-text-muted shadow-[inset_0_0_0_1px_var(--color-line)] hover:text-text"
                  }`}
                >
                  {option.label}
                  {!/\d\s*g\b/.test(option.label) && (
                    <span className="num ml-1.5 text-label opacity-75">{fmt(option.grams)} g</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <label className="mb-5 flex items-center gap-3">
          <input
            type="number"
            inputMode="decimal"
            min={1}
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            className={`w-28 ${NUM_FIELD}`}
            aria-label="Grams"
          />
          <span className={LABEL}>grams</span>
        </label>

        <dl className="mb-4 grid grid-cols-4 gap-2">
          <MacroPill hue={HUE.kcal} label="kcal" value={fmt(scaled.energy_kcal)} />
          <MacroPill hue={HUE.protein} label="protein" value={fmt(scaled.protein_g, 1)} unit="g" />
          <MacroPill hue={HUE.carbs} label="carbs" value={fmt(scaled.carbs_g, 1)} unit="g" />
          <MacroPill hue={HUE.fat} label="fat" value={fmt(scaled.fat_g, 1)} unit="g" />
        </dl>

        {micros.length > 0 && (
          <div className="glass px-5 py-4">
            <p className={`mb-3 ${LABEL}`}>
              Micros · <span className="num">{fmt(gramsValid ? parsedGrams : null)}</span> g
            </p>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-2">
              {micros.map(([key, label, unit]) => (
                <div key={key} className="flex items-baseline justify-between gap-2">
                  <dt className="text-label text-text-muted">{label}</dt>
                  <dd className="num text-label text-text">
                    {fmtMicro(scaled[key])}
                    <span className="text-text-faint"> {unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <div className={`border-t border-line px-5 pt-3 ${s.safeBottom}`}>
        {add.isError && (
          <p className="mb-2 text-center text-label text-warn">
            Couldn&apos;t add that. Try again.
          </p>
        )}
        <Button
          onClick={submit}
          disabled={!gramsValid || add.isPending}
          className="min-h-12 w-full"
        >
          {add.isPending ? "Adding…" : `Add at ${formatClock(loggedAt)}`}
        </Button>
      </div>
    </div>
  );
}
