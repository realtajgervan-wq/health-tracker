import s from "./today.module.css";

// Today's own light over the tab's photo (Scenery, in the layout): a dawn
// glow that brightens as the day's calories fill, and a faint lilac tint once
// the day is locked. Static layers; changes only crossfade opacity.

export function Atmosphere({ progress, locked }: { progress: number; locked: boolean }) {
  const p = Number.isFinite(progress) ? Math.min(Math.max(progress, 0), 1) : 0;
  return (
    <div aria-hidden className={s.atmosphere}>
      <span className={s.dawn} style={{ opacity: 0.2 + 0.8 * p }} />
      <span className={s.lockTint} data-on={locked} />
    </div>
  );
}
