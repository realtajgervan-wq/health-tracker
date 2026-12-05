"use client";

// Scan → look up → the serving step (found), or a clear "not found" with
// "Add it yourself": enter the label numbers by hand, or (when the label
// reader is set up) take a photo of the label. Either way it's saved as the
// person's own private food for that barcode, so the next scan finds it.

import { useEffect, useState } from "react";
import { PencilLine, ScanBarcode } from "lucide-react";
import type { CachedFood } from "@/lib/food";
import { Button } from "@/components/ui/Button";
import s from "../log.module.css";
import { BarcodeScanner } from "./BarcodeScanner";
import { LabelPhotoButton } from "./LabelPhotoButton";
import { lookupBarcodeClient, type LookupResult } from "./lookup";

export interface AddYourself {
  barcode: string;
  name: string;
  brand: string | null;
}

type Phase =
  | { at: "scan" }
  | { at: "looking"; code: string }
  | { at: "missing"; result: Extract<LookupResult, { kind: "missing" }> }
  | { at: "failed"; code: string };

export function ScanStep({
  onFound,
  onEnterNumbers,
  onLabelPhoto,
}: {
  onFound: (food: CachedFood) => void;
  onEnterNumbers: (seed: AddYourself) => void;
  /** Present only when the label reader is set up (ANTHROPIC_API_KEY). */
  onLabelPhoto?: (seed: AddYourself, photo: File) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ at: "scan" });

  const looking = phase.at === "looking" ? phase.code : null;
  useEffect(() => {
    if (!looking) return;
    const ctl = new AbortController();
    lookupBarcodeClient(looking, ctl.signal).then(
      (r) => {
        if (r.kind === "found") onFound(r.food);
        else setPhase({ at: "missing", result: r });
      },
      (err: unknown) => {
        if (!ctl.signal.aborted) setPhase({ at: "failed", code: looking });
        void err;
      },
    );
    return () => ctl.abort();
  }, [looking]); // eslint-disable-line react-hooks/exhaustive-deps -- onFound is a fresh closure each render; the lookup runs once per code

  return (
    <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 ${s.safeBottom}`}>
      {phase.at === "scan" && <BarcodeScanner onDetected={(code) => setPhase({ at: "looking", code })} />}

      {phase.at === "looking" && (
        <div className="glass px-5 py-8 text-center" aria-live="polite">
          <ScanBarcode aria-hidden size={26} strokeWidth={1.75} className="mx-auto text-accent" />
          <p className="mt-3 text-body text-text">Looking it up…</p>
          <p className="num mt-1 text-label text-text-faint">{phase.code}</p>
        </div>
      )}

      {phase.at === "failed" && (
        <div className="glass px-5 py-6 text-center" aria-live="polite">
          <p className="text-body font-medium text-text">Couldn&apos;t look that up</p>
          <p className="mt-1 text-label text-text-muted">Check the connection and try again.</p>
          <Button className="mt-4 w-full" onClick={() => setPhase({ at: "looking", code: phase.code })}>
            Try again
          </Button>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => setPhase({ at: "scan" })}>
            Scan again
          </Button>
        </div>
      )}

      {phase.at === "missing" && (
        <NotFound
          result={phase.result}
          onEnterNumbers={onEnterNumbers}
          onLabelPhoto={onLabelPhoto}
          onRescan={() => setPhase({ at: "scan" })}
        />
      )}
    </div>
  );
}

function NotFound({
  result,
  onEnterNumbers,
  onLabelPhoto,
  onRescan,
}: {
  result: Extract<LookupResult, { kind: "missing" }>;
  onEnterNumbers: (seed: AddYourself) => void;
  onLabelPhoto?: (seed: AddYourself, photo: File) => void;
  onRescan: () => void;
}) {
  const seed: AddYourself = {
    barcode: result.code,
    name: result.incomplete?.name ?? "",
    brand: result.incomplete?.brand ?? null,
  };
  return (
    <div aria-live="polite">
      <div className="px-1 pb-4 pt-2">
        <p className="text-h2 font-medium tracking-tight text-text">
          {result.incomplete ? "No nutrition facts yet" : "We couldn't find this one"}
        </p>
        <p className="mt-1.5 text-body leading-relaxed text-text-muted">
          {result.incomplete ? (
            <>
              Open Food Facts knows <span className="text-text">{result.incomplete.name}</span>, but not its
              nutrition.
            </>
          ) : (
            "It isn't in Open Food Facts yet."
          )}{" "}
          Add it yourself and it&apos;ll be here next time you scan it. Only you can see it.
        </p>
        <p className="num mt-2 text-label text-text-faint">Barcode {result.code}</p>
      </div>

      <div className="flex flex-col gap-2">
        {onLabelPhoto && (
          <LabelPhotoButton className="w-full" onPick={(file) => onLabelPhoto(seed, file)}>
            Take a photo of the label
          </LabelPhotoButton>
        )}
        <Button
          variant={onLabelPhoto ? "secondary" : "primary"}
          className="min-h-12 w-full"
          onClick={() => onEnterNumbers(seed)}
        >
          <PencilLine aria-hidden size={18} strokeWidth={1.75} />
          Enter the numbers
        </Button>
        <button
          type="button"
          onClick={onRescan}
          className="mx-auto mt-1 min-h-11 px-3 text-sm text-text-muted hover:text-text"
        >
          Scan something else
        </button>
      </div>
    </div>
  );
}
