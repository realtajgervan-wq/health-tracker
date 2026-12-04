"use client";

import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import type { CachedFood } from "@/lib/food";
import { ErrorNote, tonalClass } from "@/components/goals/form";
import { lookupBarcode } from "./hooks";
import { FIELD } from "./format";
import s from "./log.module.css";

// Scan barcode. Where the browser has a built-in barcode reader (the Shape
// Detection API: Chrome on Android, some desktop browsers) the camera reads
// it; everywhere else, including iPhone Safari today, the number under the
// bars is typed in. Either way the product comes from Open Food Facts
// (cached on the server) and goes to the usual serving step.

interface Detector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
}
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

function detectorCtor(): DetectorCtor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  return ctor && typeof navigator.mediaDevices?.getUserMedia === "function" ? ctor : null;
}

const CODE_RE = /^\d{6,14}$/;

export function ScanStep({
  onFound,
  onCreate,
}: {
  onFound: (food: CachedFood) => void;
  /** Not found: make it as a custom food instead. */
  onCreate: () => void;
}) {
  const [code, setCode] = useState("");
  const [state, setState] = useState<"idle" | "looking" | "missing" | "error">("idle");
  const [camera, setCamera] = useState(() => detectorCtor() !== null);

  async function look(raw: string) {
    const digits = raw.replace(/\D/g, "");
    if (!CODE_RE.test(digits)) return;
    setCode(digits);
    setState("looking");
    try {
      const food = await lookupBarcode(digits);
      if (food && food.id) onFound(food);
      else setState("missing");
    } catch {
      setState("error");
    }
  }

  return (
    <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 ${s.safeBottom}`}>
      {camera && state !== "missing" && (
        <CameraReader onCode={look} onUnavailable={() => setCamera(false)} paused={state === "looking"} />
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void look(code);
        }}
        className={camera ? "mt-5" : ""}
      >
        <label className="block">
          <span className="mb-1.5 block text-[13px] text-white/55">
            {camera ? "Or type the number under the bars" : "Type the number under the bars"}
          </span>
          <span className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9 ]*"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (state !== "looking") setState("idle");
              }}
              placeholder="e.g. 0 64420 00123 4"
              aria-label="Barcode number"
              autoFocus={!camera}
              className={`num min-w-0 flex-1 ${FIELD}`}
            />
            <button
              type="submit"
              disabled={!CODE_RE.test(code.replace(/\D/g, "")) || state === "looking"}
              className={tonalClass}
            >
              {state === "looking" ? "Looking…" : "Look up"}
            </button>
          </span>
        </label>
      </form>

      {state === "missing" && (
        <div className="mt-5">
          <p className="text-[15px] leading-relaxed text-white/70">
            That barcode isn&apos;t in Open Food Facts yet. You can add it as your own food from the label.
          </p>
          <button type="button" onClick={onCreate} className={`${tonalClass} mt-3 w-full`}>
            Create a custom food
          </button>
        </div>
      )}
      {state === "error" && (
        <ErrorNote className="mt-3">The lookup didn&apos;t go through. Check the connection and try again.</ErrorNote>
      )}
      {!camera && (
        <p className="mt-6 flex items-start gap-2 text-[13px] leading-snug text-white/45">
          <ScanBarcode aria-hidden size={16} strokeWidth={1.5} className="mt-px shrink-0" />
          This browser can&apos;t read barcodes from the camera, so type the digits printed under the bars.
        </p>
      )}
    </div>
  );
}

function CameraReader({
  onCode,
  onUnavailable,
  paused,
}: {
  onCode: (code: string) => void;
  onUnavailable: () => void;
  paused: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onCode, onUnavailable, paused });
  useEffect(() => {
    cb.current = { onCode, onUnavailable, paused };
  });

  useEffect(() => {
    const Ctor = detectorCtor();
    if (!Ctor) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const detector = new Ctor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });

    const tick = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2 && !cb.current.paused) {
        try {
          const found = await detector.detect(v);
          if (found[0]?.rawValue) cb.current.onCode(found[0].rawValue);
        } catch {
          // A frame that can't be read: try the next one.
        }
      }
      timer = setTimeout(tick, 350);
    };

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => {});
        }
        void tick();
      })
      .catch(() => cb.current.onUnavailable());

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-3xl bg-black/40">
      <video ref={video} muted playsInline aria-label="Camera view" className="aspect-[4/3] w-full object-cover" />
      <span aria-hidden className="pointer-events-none absolute inset-x-10 top-1/2 h-px -translate-y-1/2 bg-accent/70 shadow-[0_0_12px_rgb(154_219_228/0.8)]" />
    </div>
  );
}
