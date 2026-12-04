# REVIEW: Oura-style UI rehaul + reward layer (branch `ui-rehaul`)

All seven slices shipped, plus a polish pass. Nothing was skipped or reverted.
`main` is untouched (still `08a6a22`), nothing was pushed, `prisma/` has no changes and
`design-refs/` was never committed.

## Run it

```
git checkout ui-rehaul && npm install && npx next dev      # http://localhost:3000
```

To try it on your phone over Wi-Fi: `npx next dev -H 0.0.0.0`, then open
`http://<your-mac's-LAN-IP>:3000` in Safari. For the closest-to-real check, run
`npx next build && npx next start -H 0.0.0.0` instead: production build, and no dev overlay.

**Your data won't load locally right now.** `.env.local` points at a Supabase project that answers
"tenant/user not found". As you said, I left that alone. Every review ran on stubbed data instead
(details below). Update the DB credentials before you look at it with real data.

## Commits (oldest first)

| Commit | What |
|---|---|
| `a7a827e` | Slice 1: v2 tokens, glass system, motion + celebration layer |
| `d0a8af0` | Slice 1 fixup: `boot-reveal` no longer holds a transform (it trapped the Wrapped overlay) |
| `02fda49` | Slice 2: home graphics: aura, 270° hero ring with bloom + comet, macro pills, scroll depth |
| `872e808` | Slice 3: bottom tab bar, week strip, one big thing, day timeline, contributors |
| `6540293` | Slice 4: faster logging (recent chips, one-tap Log again, Undo, remembered servings), /log restyle |
| `ca9d09a` | Slice 6: Weekly Wrapped as a full-screen story, chart restyle, Trends page |
| `b1325aa` | Slice 7: Goals and Body polish, Sound toggle |
| `7de05a9` | Slice 5: Day locked moment, macro-hit pulses, Week complete, "+38 g protein" delta chip |
| `5732d76` | Polish: home hydration fix, Log again on Today, review nits |

Plan and design decisions: `PLAN.md`. Source of truth: `DESIGN-v2.md`.

## What shipped, per slice

1. **Foundation.**
   - DESIGN-v2 tokens; the colour token `base` was renamed to `bg` (it collided with Tailwind's `text-base`).
   - Glass system: cheap fake glass everywhere, and real `backdrop-filter` frost capped at 3 on screen.
   - Motion tokens.
   - RewardProvider: a feedback bus plus a FIFO celebration queue. Each celebration is ≤2s,
     `pointer-events: none` and announced via aria-live.
   - A once-per-(date, type) ledger in localStorage.
   - Sound, off by default.
   - Reduced-motion and reduced-transparency fallbacks.
2. **Home graphics.**
   - Aura glow.
   - 270° calorie ring: an angular gradient built from SVG segments, faux bloom strokes (no SVG
     filters), a comet head and a frosted disc.
   - Macro pills with mini arcs.
   - The hero scales and dims as you scroll (CSS scroll timeline with a JS fallback).
3. **Navigation and feed.**
   - Bottom tab bar (Today / Log / Trends / Body / Goals, safe-area aware).
   - Week strip with day pips.
   - "One big thing" card.
   - Meals timeline.
   - Contributors (micronutrients), collapsed to the 5 most relevant rows.
4. **Logging.**
   - Recent foods as one-tap chips with Undo.
   - "Log again" for today's and yesterday's entries.
   - The last serving you used is remembered.
   - The meal is picked by time of day.
   - A quiet tick and feedback on every log.
   - /log restyled; the add-food sheet has a focus trap that works in Safari.
5. **Reward moments.**
   - **Day locked** (calories 90–110% AND protein ≥100%) plays once: ring sweep, 12 sparks,
     then the "DAY LOCKED" word.
   - Macro-hit pulses.
   - Week complete (all 7 days logged).
   - A delta chip after each log, e.g. "+38 g protein".
   - Everything fires once per day, including when you open Today on a day you already locked
     from /log. Past days never celebrate. The window lives only in
     `src/lib/rewards/criteria.ts` (`DAY_LOCK`).
6. **Weekly Wrapped and charts.**
   - Wrapped is now an Instagram-style story: tap or swipe, arrow keys, Esc; keyboard focus stays
     inside it.
   - Charts:
     - smooth monotone curves with a gradient and glow
     - "usual range" bands
     - scrub by touch or keyboard
     - today's half-logged day drawn hollow and dashed
   - New Trends page with range pills. Averages leave out today's unfinished day.
7. **Goals, Body, Sound.**
   - Goals and Body restyled.
   - Weight shown neutrally (plain text colours, "−1.8 lb over 89 days", dashed neutral goal line).
   - 44px tap targets and 16px inputs (no iOS zoom).
   - Photo lightbox with frost, safe area, Esc, focus trap and focus return.
   - Sound on/off switch.
   - The unused Gauge component was removed.

**Polish pass:**
- Home no longer has a hydration error (see Known issues #1).
- Log again is on the Today timeline.
- The meals card is capped at 5 rows with "Show N more".
- Contributors:
  - no "Show 22 more" on an empty day
  - no "yet" on past days
  - expansion resets when you change day
- "Day locked" is no longer announced twice.
- Weight chart dot is neutral.
- Micro reset keeps focus.
- The Profile save button shows its state correctly.

## Gates

Run on every slice in an isolated worktree (HEAD plus only that slice's files), and again on the
final branch:

| | tsc | eslint | tests | next build | `git diff main -- prisma/` | banned-copy grep |
|---|---|---|---|---|---|---|
| Slices 1–7, each in isolation | ✅ | ✅ | ✅ (224 → 359) | ✅ | empty | clean |
| **Final branch (`5732d76`)** | ✅ | ✅ | ✅ **359 passed** (30 files; main had 199) | ✅ | empty | clean |

The banned-copy grep looks for "don't lose", "streak broken", "bad" and "pay attention" across
`src/app`, `src/components`, `src/lib/rewards` and `src/lib/home`.

Guardrails, checked by reviewers in the browser and covered by unit tests:
- Nothing celebrates under-eating. The "under" state (calories ~50%, protein ~140%) and the
  "almost" state (calories 86%) never lock.
- Nothing about weight is celebrated or coloured.
- Missed days are empty, never red.
- No shame or loss-framed copy.

## Reviews

Each slice had a separate fresh-context reviewer. It took Playwright screenshots at iPhone 13 size
in WebKit, plus Chromium for reduced transparency, and compared them against DESIGN-v2 and the Oura
refs.

| Slice | Rounds | Notes |
|---|---|---|
| 1 | FAIL → PASS | Safari ignored `var()` inside `-webkit-backdrop-filter` (fixed with literal values); a token collision made /log numbers near-black. |
| 2 | FAIL → PASS | The mini-arc glow was clipped, and the tick marks floated. |
| 3 | FAIL → PASS | Contributors was too long (now 5 rows + "Show N more"). |
| 4 | FAIL → PASS | Focus escaped the add-food sheet in Safari (fixed; 0 escapes in both engines). |
| 6 | FAIL → PASS | Two keyboard-focus bugs in the story viewer (fixed and re-verified in both engines). |
| 7 | FAIL → fixed | Focus didn't return after the photo lightbox and Tab escaped it; placeholders were too faint. I fixed both and re-verified them with the reviewer's own scripts in WebKit and Chromium. There was no separate round-2 reviewer. |
| 5 | PASS | Nits applied: protein leads the delta chip, the chip is hidden while "DAY LOCKED" shows, the week glow is brighter. |
| Polish | overseer check | No console errors on Today in WebKit or Chromium; Log again adds the entry; the empty-day toggle is gone. |

## Known issues and follow-ups

1. **Fixed here, but it also exists on `main`:** the Today page read the clock during prerender, so
   every day after a build threw a React hydration error (#418). It recovered on its own but logged
   an error. It's fixed on this branch (Today is decided on the client). `main` still has it.
2. **Follow-up, left as you asked: the Wrapped coaching suggestion can never appear.** The Wrapped
   window is 7 days, so weigh-ins span at most 6 days, but `src/lib/progress/coach.ts` requires
   `MIN_WEIGHT_SPAN_DAYS = 7`. The fix is either an 8-day window or counting the span inclusively.
   This bug is on `main` too.
3. **Local DB is unreachable.** See "Run it" above.
4. Minor items, not fixed:
   - On a first visit to a locked day, any macro-hit pulses play *before* Day locked. That delays
     it by ~1.8s, or up to ~4.5s if all three macros hit.
   - If you scroll the ring off-screen or leave Today while moments are queued, Day locked can
     play unseen and is still marked done.
   - The Wins slide in Wrapped still lists "Moved 1.2 lb toward your goal weight". It has a neutral
     dot, but it's weight under "What went well". The wording comes from `main`, so I left it for
     you to decide.
   - Goals: the 22-row micronutrient list is the flattest part of the app; consider grouping it.
     The mode/units segmented controls use Tab, not arrow keys.
   - Sound toggle doesn't sync across two open tabs.
   - Ring bloom is very faintly banded at 3× zoom.
   - Two date formats are still used in places (e.g. "Sun, Oct 2" vs "Nov 28 to Dec 4").
5. **Accepted deviations:**
   - Carbs and fat "hit" moments only fire within 100–110% of target (protein has no cap).
   - Tapping a recent-food chip closes the sheet.
   - When /log is opened from the tab bar, iOS won't raise the keyboard automatically.

## Could not verify (please check on your phone)

Headless browsers can't show these. In order of importance:

1. **Frost / backdrop blur.**
   - Headless WebKit never paints `backdrop-filter`. Chrome confirmed the CSS works, but I've
     never seen real iOS blur.
   - Where to look: the header once you scroll, the hero disc, the tab bar, the add-food sheet and
     the photo lightbox.
   - Expected: soft frosted glass, not see-through ghosting.
2. **Smoothness.**
   - Scroll Today: the ring should shrink and the aura dim without stutter.
   - Watch Day locked: the sweep, sparks and word should run at 60fps on a real iPhone.
   - Swipe through Wrapped and scrub a chart with your thumb.
3. **The Day locked moment end to end.** Log food until you're at 90–110% of calories with protein
   ≥100%. It should play once, and not again after a reload.
4. **Safe areas.**
   - Tab bar above the home indicator.
   - Story and lightbox clear of the notch / Dynamic Island.
   - Test both in Safari and added to the Home Screen.
5. **Wrapped in Safari with its toolbars.** At short heights, long slides now fade at the bottom
   instead of being cut off. Check that the fade makes it obvious you can scroll.
6. **Inputs and sound.**
   - Focusing an input shouldn't zoom the page.
   - With Sound on (Goals), logging should play one soft tick, and it should stay silent when off.
7. **Reduce Motion** (Settings → Accessibility → Motion): no sweep, sparks or slide animations,
   just static states. iOS doesn't expose "Reduce Transparency" to web pages, so the solid-surface
   fallback only applies on desktop browsers that support it.

## Local-only files (not committed)

`HANDOFF.md` and `.handoff/` are excluded through `.git/info/exclude`. `.handoff/` holds the review
harness, `isolate.sh` and the full overseer log, `.handoff/progress-log.md`.

The harness now contains a downloaded WebKit build. A bare `npx eslint .` will scan it and report
thousands of problems in that folder, none of them in app code. Either run
`npx eslint . --ignore-pattern ".handoff/**"` or delete `.handoff/` once you've finished reviewing.
