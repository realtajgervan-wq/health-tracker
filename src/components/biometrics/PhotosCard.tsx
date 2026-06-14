"use client";

// Progress-photo timeline (Phase 5 photo slice). Append-style: many photos per
// day, newest first. Tap a tile to view full-size; toggle Compare to pick two
// dates side-by-side. Images load from short-lived signed URLs; if one fails to
// load (e.g. HEIC that this browser can't decode) the tile falls back to a dated
// placeholder so an upload never reads as a blank/missing square.

import { useRef, useState } from "react";
import { dayLabel } from "@/lib/date";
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
    <section className="rounded-panel border border-edge bg-surface p-5">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-xs uppercase tracking-[0.2em] text-text-faint">
          Progress photos
        </h2>
        {photos.length >= 2 && (
          <button
            onClick={() => {
              setCompareMode((m) => !m);
              setPicked([]);
            }}
            aria-pressed={compareMode}
            className={`rounded-control px-2 py-1 text-xs transition-colors ${
              compareMode
                ? "bg-accent-faint text-accent"
                : "text-text-faint active:bg-base"
            }`}
          >
            Compare
          </button>
        )}
      </header>

      {compareMode && (
        <p className="mb-3 text-xs text-text-muted">
          {picked.length < 2
            ? `Pick ${2 - picked.length} more photo${2 - picked.length === 1 ? "" : "s"} to compare`
            : "Two selected — tap Compare result below"}
        </p>
      )}

      {timeline.isError ? (
        <p className="py-8 text-center text-sm text-warn">
          Couldn&apos;t load photos.
        </p>
      ) : photos.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-faint">
          No progress photos in this range yet.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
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
      <div className="mt-4">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={upload.isPending}
          className="h-11 w-full rounded-control bg-accent text-sm font-medium text-base transition-opacity disabled:opacity-40"
        >
          {upload.isPending ? "Uploading…" : "Add photo"}
        </button>
        {upload.isError && (
          <p className="mt-2 text-center text-xs text-warn">
            {(upload.error as Error)?.message ?? "Upload failed."}
          </p>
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
    </section>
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
      onClick={onTap}
      className={`relative aspect-square overflow-hidden rounded-control border bg-base transition-opacity ${
        selected ? "border-accent" : "border-edge"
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
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-3 text-left text-[10px] tabular-nums text-text">
        {dayLabel(photo.date)}
      </span>
      {selected && (
        <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-accent text-[11px] font-bold text-base">
          ✓
        </span>
      )}
    </button>
  );
}

/** Shown when an image can't be decoded/loaded — never a silent blank. */
function FallbackTile({ date }: { date: string }) {
  return (
    <span className="flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-center">
      <span className="text-base text-text-faint">🖼️</span>
      <span className="text-[10px] leading-tight text-text-muted">
        Preview unavailable
      </span>
      <span className="text-[10px] tabular-nums text-text-faint">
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
        <span className="text-sm tabular-nums text-text">{dayLabel(photo.date)}</span>
        <button onClick={onClose} aria-label="Close" className="text-2xl leading-none text-text-muted">
          ×
        </button>
      </div>

      <div className="my-4 flex min-h-0 flex-1 items-center justify-center">
        {broken ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="text-4xl">🖼️</span>
            <p className="text-sm text-text-muted">
              This image can&apos;t be previewed in your browser
              <br />
              (it may be in HEIC format).
            </p>
            <p className="text-xs tabular-nums text-text-faint">{dayLabel(photo.date)}</p>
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
          <span className="mr-auto text-xs text-warn">Delete failed.</span>
        )}
        {confirming ? (
          <>
            <button
              onClick={() => setConfirming(false)}
              className="text-sm text-text-faint"
            >
              Cancel
            </button>
            <button
              onClick={remove}
              disabled={del.isPending}
              className="rounded-control bg-warn/15 px-4 py-2 text-sm font-medium text-warn disabled:opacity-40"
            >
              {del.isPending ? "Deleting…" : "Delete photo"}
            </button>
          </>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="rounded-control border border-edge px-4 py-2 text-sm text-text-muted active:bg-surface"
          >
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
        <span className="text-xs uppercase tracking-[0.2em] text-text-faint">
          Compare
        </span>
        <button onClick={onClose} aria-label="Close" className="text-2xl leading-none text-text-muted">
          ×
        </button>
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
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-control bg-base">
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
      <span className="mt-1 text-center text-xs tabular-nums text-text-muted">
        {dayLabel(photo.date)}
      </span>
    </div>
  );
}

/** Shared full-screen dark overlay used by the lightbox + compare views. */
function Overlay({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-base/95 p-4 backdrop-blur"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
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
