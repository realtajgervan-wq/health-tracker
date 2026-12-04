"use client";

// Camera barcode reader. Safari (iOS included) has no BarcodeDetector, so
// decoding runs in JS with @zxing/browser on the video stream; the library
// is loaded only when the camera opens. Retail formats only (EAN-13/8,
// UPC-A/E). Every failure leaves a way forward: typing the number.
//
// States: starting → scanning → (detected) | denied | no camera | camera
// busy | insecure page | unsupported browser.

import { useEffect, useRef, useState } from "react";
import { CameraOff, Keyboard } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { isBarcode } from "@/lib/food/barcode";
import { FIELD } from "../format";
import sc from "./scan.module.css";

type CameraState = "starting" | "scanning" | "denied" | "no-camera" | "busy" | "insecure" | "unsupported" | "error";

const PROBLEM: Partial<Record<CameraState, { title: string; body: string }>> = {
  denied: {
    title: "Camera access is off",
    body: "To scan, allow camera access for this site in your browser settings (on iPhone: Settings › Safari › Camera). You can type the barcode below instead.",
  },
  "no-camera": {
    title: "No camera found",
    body: "This device doesn't have a camera we can use. Type the barcode below instead.",
  },
  busy: {
    title: "The camera is busy",
    body: "Another app may be using it. Close it and try again, or type the barcode below.",
  },
  insecure: {
    title: "Scanning needs a secure page",
    body: "The camera only works over https. Type the barcode below instead.",
  },
  unsupported: {
    title: "This browser can't use the camera",
    body: "Type the barcode below instead.",
  },
  error: {
    title: "The camera didn't start",
    body: "Try again, or type the barcode below.",
  },
};

function stateForError(err: unknown): CameraState {
  const name = err instanceof Error || (err && typeof err === "object" && "name" in err) ? (err as { name: string }).name : "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "no-camera";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  return "error";
}

export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>("starting");
  const [attempt, setAttempt] = useState(0);
  const [hit, setHit] = useState(false);
  const [typed, setTyped] = useState("");
  const [typing, setTyping] = useState(false);
  const detectedRef = useRef(onDetected);
  useEffect(() => {
    detectedRef.current = onDetected;
  });

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | null = null;

    async function start() {
      if (!window.isSecureContext) return setState("insecure");
      if (!navigator.mediaDevices?.getUserMedia) return setState("unsupported");
      setState("starting");
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        if (cancelled || !videoRef.current) return;
        const hints = new Map([
          [
            DecodeHintType.POSSIBLE_FORMATS,
            [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E],
          ],
        ]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 100 });
        let done = false;
        const controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          },
          videoRef.current,
          (result, _err, ctl) => {
            if (!result || done) return;
            const code = result.getText();
            if (!isBarcode(code)) return;
            done = true;
            ctl.stop();
            setHit(true);
            navigator.vibrate?.(25);
            // Let the flash land before moving on.
            window.setTimeout(() => detectedRef.current(code), 220);
          },
        );
        if (cancelled) {
          controls.stop();
          return;
        }
        stop = () => controls.stop();
        setState("scanning");
      } catch (err) {
        if (!cancelled) setState(stateForError(err));
      }
    }
    void start();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [attempt]);

  const problem = PROBLEM[state];
  const typedOk = isBarcode(typed.trim());
  const showTyping = typing || !!problem;

  return (
    <div>
      {problem ? (
        <div className="glass px-5 py-5 text-center">
          <CameraOff aria-hidden size={26} strokeWidth={1.75} className="mx-auto text-text-muted" />
          <p className="mt-3 text-body font-medium text-text">{problem.title}</p>
          <p className="mt-1 text-label leading-relaxed text-text-muted">{problem.body}</p>
          {(state === "busy" || state === "error") && (
            <Button variant="secondary" className="mt-4 w-full" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className={sc.viewfinder}>
            <video ref={videoRef} className={sc.video} playsInline muted autoPlay aria-hidden />
            <div aria-hidden className={sc.guide}>
              <span className={sc.corner} />
              <span className={sc.corner} />
              <span className={sc.corner} />
              <span className={sc.corner} />
              {state === "scanning" && <span className={sc.sweep} />}
            </div>
            {hit && <span aria-hidden className={sc.hit} />}
          </div>
          <p aria-live="polite" className="mt-3 text-center text-label text-text-muted">
            {hit ? "Got it" : state === "scanning" ? "Hold the barcode inside the frame" : "Starting the camera…"}
          </p>
        </>
      )}

      {showTyping ? (
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (typedOk) onDetected(typed.trim());
          }}
        >
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            autoFocus={typing}
            value={typed}
            onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))}
            placeholder="Barcode number"
            aria-label="Barcode number"
            className={`num min-w-0 flex-1 ${FIELD}`}
          />
          <Button type="submit" disabled={!typedOk} className="shrink-0 px-5">
            Look up
          </Button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setTyping(true)}
          className="mx-auto mt-2 flex min-h-11 items-center gap-2 px-3 text-sm text-text-muted hover:text-text"
        >
          <Keyboard aria-hidden size={16} strokeWidth={1.75} />
          Type the barcode instead
        </button>
      )}
    </div>
  );
}
