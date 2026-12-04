"use client";

// Progress-photo timeline (Phase 5 photo slice). Append-style: many photos per
// day, newest first. Tap a tile to view full-size; toggle Compare to pick two
// dates side-by-side. Images load from short-lived signed URLs; if one fails to
// load (e.g. HEIC that this browser can't decode) the tile falls back to a dated
// placeholder so an upload never reads as a blank/missing square.

import { useEffect, useRef, useState } from "react";
import { Camera, Check, X } from "lucide-react";
import { dayLabel } from "@/lib/date";
import {
  CardHeader,
  CardNote,
  ErrorNote,
  ICON_STROKE,
  quietClass,
} from "@/components/goals/form";
import { GlassCard } from "@/components/ui/Glass";
import type { PhotoDTO } from "@/lib/biometrics/photo-types";
import {
  useDeletePhoto,
  usePhotoTimeline,
  useUploadPhoto,
} from "./hooks";
import type { RangeId } from "./ranges";

export function PhotosCard({ range, date }: { range: RangeId; date: string }) {
  const timeline = usePhotoTimeline(range);
  const upload = useUploadPhoto();
  const fileRef = useRef<HTMLInputElement>(null);

  const [compareMode, setCompareMode] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [viewing, setViewing] = useState<PhotoDTO | null>(null);

  const photos = timeline.data ?? [];

  function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    // Upload each chosen file against the current day, sequentially is fine here.
    Array.from(files).forEach((file) => upload.mutate({ file, date }));
    if (fileRef.current) fileRef.current.value = "";
  }

  function togglePick(id: string) {
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((p) => p !== id);
      if (prev.length === 2) return [prev[1], id]; // keep most recent two
      return [...prev, id];
    });
  }

  function onTileTap(photo: PhotoDTO) {
    if (compareMode) togglePick(photo.id);
    else setViewing(photo);
  }

  const compareA = photos.find((p) => p.id === picked[0]) ?? null;
  const compareB = photos.find((p) => p.id === picked[1]) ?? null;

  return (
    <GlassCard as="section" aria-labelledby="photos-title">
      <CardHeader
        id="photos-title"
        title="Progress photos"
        icon={<Camera size={18} strokeWidth={ICON_STROKE} />}
        right={
          photos.length >= 2 ? (
            <button
              type="button"
              onClick={() => {
                setCompareMode((m) => !m);
                setPicked([]);
              }}
              aria-pressed={compareMode}
              className={`-my-2.5 min-h-11 rounded-full px-4 text-sm font-medium transition-[background-color,color,box-shadow] duration-[var(--dur-micro)] ${
                compareMode
                  ? "bg-accent/[0.14] text-accent shadow-[inset_0_0_0_1px_rgb(154_219_228/0.28)]"
                  : "text-text-muted shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] hover:text-text"
              }`}
            >
              Compare
            </button>
          ) : undefined
        }
      />

      {compareMode && (
        <CardNote className="mt-3">
          {picked.length < 2
            ? `Pick ${2 - picked.length} more photo${2 - picked.length === 1 ? "" : "s"} to compare.`
            : "Two selected. The comparison is open."}
        </CardNote>
      )}

      {timeline.isError ? (
        <ErrorNote className="justify-center py-8">
          Couldn&apos;t load photos. Check the connection and try again.
        </ErrorNote>
      ) : photos.length === 0 ? (
        <CardNote className="py-8 text-center">
          No progress photos in this range yet. Add one below.
        </CardNote>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {photos.map((photo) => (
            <PhotoTile
              key={photo.id}
              photo={photo}
              selected={picked.includes(photo.id)}
              dim={compareMode && picked.length === 2 && !picked.includes(photo.id)}
              onTap={() => onTileTap(photo)}
            />
          ))}
        </div>
      )}

      {/* Upload — camera or library (iOS surfaces both from accept=image/*). */}
      <div className="mt-5">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={upload.isPending}
          className={`${quietClass} w-full`}
        >
          <Camera aria-hidden size={16} strokeWidth={ICON_STROKE} />
          {upload.isPending ? "Uploading…" : "Add photo"}
        </button>
        {upload.isError && (
          <ErrorNote className="mt-2 justify-center">
            {(upload.error as Error)?.message ?? "Upload failed. Try again."}
          </ErrorNote>
        )}
      </div>

      {compareMode && compareA && compareB && (
        <CompareOverlay
          a={compareA}
          b={compareB}
          onClose={() => setPicked([])}
        />
      )}

      {viewing && (
        <Lightbox photo={viewing} onClose={() => setViewing(null)} />
      )}
    </GlassCard>
  );
}

/** A single timeline tile. Tracks its own load-failure so an undecodable image
 *  (e.g. HEIC) shows a dated fallback instead of a blank square. */
function PhotoTile({
  photo,
  selected,
  dim,
  onTap,
}: {
  photo: PhotoDTO;
  selected: boolean;
  dim: boolean;
  onTap: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const broken = failed || !photo.url;

  return (
    <button
      type="button"
      onClick={onTap}
      aria-pressed={selected || undefined}
      className={`relative aspect-square overflow-hidden rounded-control bg-surface-2 transition-[opacity,box-shadow] duration-[var(--dur-micro)] ${
        selected
          ? "shadow-[inset_0_0_0_2px_var(--color-accent)]"
          : "shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]"
      } ${dim ? "opacity-40" : ""}`}
    >
      {broken ? (
        <FallbackTile date={photo.date} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- signed URLs are short-lived & external; next/image isn't a fit
        <img
          src={photo.url!}
          alt={`Progress photo from ${dayLabel(photo.date)}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      )}
      <span className="num absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-1.5 pt-4 text-left text-micro text-text">
        {dayLabel(photo.date)}
      </span>
      {selected && (
        <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-bg">
          <Check aria-hidden size={14} strokeWidth={2.5} />
        </span>
      )}
    </button>
  );
}

/** Shown when an image can't be decoded/loaded — never a silent blank. */
function FallbackTile({ date }: { date: string }) {
  return (
    <span className="flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-center">
      <span className="font-mono text-micro uppercase tracking-[0.08em] text-text-muted">
        No preview
      </span>
      <span className="num text-micro text-text-muted">
        {dayLabel(date)}
      </span>
    </span>
  );
}

/** Full-size single-photo view with a delete action. */
function Lightbox({ photo, onClose }: { photo: PhotoDTO; onClose: () => void }) {
  const del = useDeletePhoto();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const broken = failed || !photo.url;

  function remove() {
    del.mutate(photo.id, { onSuccess: onClose });
  }

  return (
    <Overlay onClose={onClose}>
      <div className="flex items-center justify-between">
        <span className="num text-body text-text">{dayLabel(photo.date)}</span>
        <CloseButton onClose={onClose} />
      </div>

      <div className="my-4 flex min-h-0 flex-1 items-center justify-center">
        {broken ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-sm text-text-muted">
              This image can&apos;t be previewed in your browser
              <br />
              (it may be in HEIC format).
            </p>
            <p className="num text-label text-text-muted">{dayLabel(photo.date)}</p>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo.url!}
            alt={`Progress photo from ${dayLabel(photo.date)}`}
            onError={() => setFailed(true)}
            className="max-h-full max-w-full rounded-control object-contain"
          />
        )}
      </div>

      <div className="flex items-center justify-end gap-3">
        {del.isError && (
          <ErrorNote className="mr-auto">Delete failed. Try again.</ErrorNote>
        )}
        {confirming ? (
          <>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded-control px-3 text-sm text-text-muted hover:text-text"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={del.isPending}
              className="inline-flex min-h-11 items-center rounded-control bg-alert/15 px-4 text-sm font-medium text-alert shadow-[inset_0_0_0_1px_rgb(242_118_110/0.3)] disabled:opacity-40"
            >
              {del.isPending ? "Deleting…" : "Delete photo"}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className={quietClass}>
            Delete
          </button>
        )}
      </div>
    </Overlay>
  );
}

/** Two photos side-by-side for a before/after read. */
function CompareOverlay({
  a,
  b,
  onClose,
}: {
  a: PhotoDTO;
  b: PhotoDTO;
  onClose: () => void;
}) {
  // Show oldest on the left, newest on the right (a before/after read).
  const [left, right] = a.date <= b.date ? [a, b] : [b, a];
  return (
    <Overlay onClose={onClose}>
      <div className="flex items-center justify-between">
        <span className="text-body font-medium text-text">Compare</span>
        <CloseButton onClose={onClose} />
      </div>
      <div className="my-4 grid flex-1 grid-cols-2 gap-2">
        <ComparePane photo={left} />
        <ComparePane photo={right} />
      </div>
    </Overlay>
  );
}

function ComparePane({ photo }: { photo: PhotoDTO }) {
  const [failed, setFailed] = useState(false);
  const broken = failed || !photo.url;
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-control bg-surface-2">
        {broken ? (
          <FallbackTile date={photo.date} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo.url!}
            alt={`Progress photo from ${dayLabel(photo.date)}`}
            onError={() => setFailed(true)}
            className="max-h-full max-w-full object-contain"
          />
        )}
      </div>
      <span className="num mt-2 text-center text-label text-text-muted">
        {dayLabel(photo.date)}
      </span>
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      autoFocus
      className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-text-muted transition-colors duration-[var(--dur-micro)] hover:text-text active:bg-white/[0.06]"
    >
      <X aria-hidden size={22} strokeWidth={ICON_STROKE} />
    </button>
  );
}

/** Shared full-screen frosted overlay used by the lightbox + compare views.
 *  Uses the `frost` utility (literal blur values, so WebKit keeps it) with a
 *  near-opaque fill for viewing photos, and pads every safe-area inset so the
 *  controls clear the notch and the home indicator. Escape closes. */
function Overlay({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  });

  // The opener is read at first render: child effects (CloseButton's
  // autofocus) run before ours and would otherwise be mistaken for it.
  // Overlays only mount from a tap, never during SSR.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);

  // Open: focus into the dialog, lock page scroll. Close: restore both, so
  // keyboard users land back on the tile they opened.
  useEffect(() => {
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      dialog.focus({ preventScroll: true });
    }
    return () => {
      root.style.overflow = prevOverflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, [opener]);

  // Escape closes; Tab always cycles inside the dialog (WebKit otherwise
  // tabs from the dialog into the page behind it).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const dialog = dialogRef.current;
      if (e.key === "Escape") {
        latestClose.current();
      } else if (e.key === "Tab" && dialog) {
        e.preventDefault();
        const nodes = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((n) => n.getClientRects().length > 0);
        if (nodes.length === 0) {
          dialog.focus({ preventScroll: true });
          return;
        }
        const idx = nodes.indexOf(document.activeElement as HTMLElement);
        const next =
          idx === -1
            ? e.shiftKey
              ? nodes.length - 1
              : 0
            : (idx + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length;
        nodes[next].focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="frost fixed inset-0 z-50 flex flex-col pb-[calc(env(safe-area-inset-bottom)+16px)] pl-[calc(env(safe-area-inset-left)+16px)] pr-[calc(env(safe-area-inset-right)+16px)] pt-[calc(env(safe-area-inset-top)+12px)] [--frost-fill:rgb(9_12_18/0.94)] outline-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Progress photo"
    >
      <div
        className="mx-auto flex h-full w-full max-w-md flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
