"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isSoundOn, playTick, setSoundOn } from "@/components/motion/sound";
import { GlassCard } from "@/components/ui/Glass";
import { CardHeader, CardNote, ICON_STROKE } from "./form";

// Sound toggle (DESIGN-v2 §Sound). Off by default; the preference lives in
// localStorage "ht:sound" via motion/sound.ts. The toggle tap is the user
// gesture that primes Web Audio (setSoundOn(true) does it), and switching on
// plays one tick as a preview. Read through useSyncExternalStore so the server
// render (always off) never mismatches a stored "on".

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function SoundCard() {
  const on = useSyncExternalStore(subscribe, isSoundOn, () => false);

  function toggle() {
    const next = !on;
    setSoundOn(next);
    if (next) playTick();
    listeners.forEach((l) => l());
  }

  return (
    <GlassCard as="section" aria-labelledby="sound-title">
      <CardHeader
        id="sound-title"
        title="Sound"
        icon={
          on ? (
            <Volume2 size={18} strokeWidth={ICON_STROKE} />
          ) : (
            <VolumeX size={18} strokeWidth={ICON_STROKE} />
          )
        }
      />

      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="sound-switch-label"
        aria-describedby="sound-switch-desc"
        onClick={toggle}
        className="-mx-2 mt-3 flex min-h-11 w-[calc(100%+1rem)] items-center gap-4 rounded-control px-2 py-2 text-left transition-colors duration-[var(--dur-micro)] active:bg-white/[0.04]"
      >
        <span className="min-w-0 flex-1">
          <span id="sound-switch-label" className="block text-body text-text">
            Play sounds
          </span>
          <span id="sound-switch-desc" className="mt-0.5 block text-label leading-relaxed text-text-muted">
            Soft tick when you log, a short chime when a day locks. Off by default.
          </span>
        </span>
        <span
          aria-hidden
          className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-[background-color,box-shadow] duration-[var(--dur-fast)] ease-out ${
            on
              ? "bg-accent/80 shadow-[0_0_0_1px_rgb(154_219_228/0.5),0_6px_18px_-6px_rgb(154_219_228/0.6)]"
              : "bg-white/[0.08] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)]"
          }`}
        >
          <span
            className={`h-6 w-6 rounded-full bg-text shadow-[0_2px_6px_rgb(0_0_0/0.35)] transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)] ${
              on ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </span>
      </button>

      <CardNote className="mt-3">
        iPhone home-screen web apps can&apos;t vibrate, so there are no haptics.
      </CardNote>
    </GlassCard>
  );
}
