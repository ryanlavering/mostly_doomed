# UX friction audit, 2026-12-14 (branch v5.0-dev)

Goal: replay old and new player/DM scenarios now that the character sheet lives in the Play-room pane, and look for friction.

Method: `scripts/make-scenarios.mjs` (old, `docs/scenarios/`) and `scripts/make-scenarios-pane.mjs` (new, `docs/scenarios-pane/{phone,desk}`), replayed with `scripts/replay.mjs`. Each run directory here holds `churn.md`/`churn.json` (+ shots). New metric: **stage px**, the fraction of the viewport the dice canvas keeps visible (minus the Strip).

Caveat: the old scenarios start from a cold bag; the pane flows start with the character active, so they are not like-for-like. Strip-chip menus cannot be replayed faithfully (a press-and-drag is not recordable; Enter opens the list, and a replayed chip tap repeats the last row).

## Numbers

| Flow | Before (old path) | After (pane) |
|---|---|---|
| Attack + damage | 6 non-roll taps, 6 panel switches | 2 taps, 0 switches (desktop / Strip) |
| Switch character | 9 taps, 8 switches | 2-3 taps via chooser |
| Cast (per roll) | n/a | about 1.5 taps |
| DM, 3 rounds | 39 taps, 0 switches | first look-up version 54 taps / 30 switches (regression); with Next turn in the look-up 25 taps / 1 switch |
| Stage px (phone) | 0.54 | 0.86 at Strip |

## Fixed in this audit

- The commit Undo bar covered the Roll button: it now sits above the dock (`placeUndo`).
- Look-up had no touch stepping (keys `[` `]` only): added Prev / Next / Next turn.
- The "Compact sheet" button leaked into look-ups: hidden there.
- Phone Panel hid the Actions rows below the fold: CSS `order` now puts Actions right after the header, Situation and death saves; scores, jump chips and folds follow; rests last (DOM unchanged).
- Recorder now captures Strip chip taps (`pd-chip-tap`) and the look-up keys.

## Still open

- Empty Strip chips (Abilities "None", Items "None") waste space: hide?
- "Pick up" chip overlaps the roll title at the top of the stage.
- Chip labels truncate ("Longsw...").
- A PC look-up shows no actions.
- Never tested on a real phone (34px dense rows, Compact toggle placement).
