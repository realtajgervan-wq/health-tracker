// Optional sound (DESIGN-v2 §Sound): a soft tick on log and a short two-note
// chime on Day locked, synthesized with Web Audio (no files). Off by default;
// the preference lives in localStorage "ht:sound". Browsers only allow audio
// after a user gesture, so the AudioContext is created lazily by primeAudio()
// from a tap; until then every play call is a silent no-op.

const SOUND_KEY = "ht:sound";

let soundOn: boolean | null = null; // cached preference (also the fallback when storage throws)
let ctx: AudioContext | null = null;

export function isSoundOn(): boolean {
  if (soundOn !== null) return soundOn;
  try {
    soundOn = typeof window !== "undefined" && window.localStorage.getItem(SOUND_KEY) === "1";
  } catch {
    soundOn = false;
  }
  return soundOn;
}

/** Persist the preference. Call from the toggle's click handler: turning sound
 *  on also primes audio, since that tap is a user gesture. */
export function setSoundOn(on: boolean): void {
  soundOn = on;
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    // private mode: the in-memory value holds for this session
  }
  if (on) primeAudio();
}

/**
 * Create (or resume) the AudioContext. Must run inside a user gesture.
 * Returns true once audio is running, so callers can stop priming.
 */
export function primeAudio(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx.state === "running";
  } catch {
    return false;
  }
}

/** A single enveloped tone: quick attack, exponential decay to silence. */
function tone(
  ac: AudioContext,
  freq: number,
  at: number,
  dur: number,
  peak: number,
  type: OscillatorType,
): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function ready(): AudioContext | null {
  if (!ctx || !isSoundOn()) return null;
  if (ctx.state === "suspended") void ctx.resume();
  return ctx.state === "closed" ? null : ctx;
}

/** Soft ~40ms blip for a logged food. */
export function playTick(): void {
  const ac = ready();
  if (!ac) return;
  try {
    tone(ac, 1320, ac.currentTime, 0.04, 0.05, "triangle");
  } catch {
    // never let sound break logging
  }
}

/** Short rising two-note chime (A5 → E6) for Day locked. */
export function playChime(): void {
  const ac = ready();
  if (!ac) return;
  try {
    const t = ac.currentTime;
    tone(ac, 880, t, 0.45, 0.07, "sine");
    tone(ac, 1318.5, t + 0.12, 0.6, 0.06, "sine");
  } catch {
    // never let sound break the moment
  }
}
