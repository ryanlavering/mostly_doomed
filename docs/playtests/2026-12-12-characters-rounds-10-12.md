# Characters spike: playtest rounds 10 to 12 (2026-12-12)

Four agent roles per round (DM, Thorn, Mira, Pip on a 390 px phone) on fresh browsers. Agent tokens: round 10 about 273K, round 11 about 265K, round 12 about 275K (about 840K of the 1M budget). Builds: 3fd89c2, 2c5e2e9, b3db2aa.

## How findings changed
| Round | What the agents found | Character |
|---|---|---|
| 10 | Halfling Lucky blocked Advantage and Rage; level 3 Max HP stuck at 14; Standard rules note identical on or off; sheet buried attacks; tab row clipped | functional bugs |
| 11 | Advisory condition notes missing on quick rolls; level up left XP low; Target only on attack lines; Applied and Down marks; sheet opened scrolled | rule gaps and missing feedback |
| 12 | Heal highlighted on the sheet HP panel (decision 3 miss); no undo for character delete, item remove, level up, tracker row remove; Max HP 0 error far from the field; phone tap targets; Add item overflow | polish plus one safety-net gap |

Round 11's first run tested stale modules (the role browsers were not killed between rounds); it was re-run. Kill the four role browsers between rounds.

## Where it settled
Rule logic (traits, adv/dis, Rage, advisories, Target) held up in round 12 with no new functional bug. What remained was missing recovery paths and small clarity issues. Card .31 (thumbnail mismatch) never reproduced in three rounds.

## Fixed after round 12
Sheet HP panel neutral buttons and focused amount; Heal log shows the amount actually healed; Undo bar for four removals; character delete needs the typed name; plain Edit save errors; stale HP message cleared; 36 px phone chips; Add item overflow; Compact toggle looks pressed.

## Open (card .68, To Do)
Rage shown twice; class change does not re-check skills or hit die; no ability score prompt at level 4; Target buttons unnamed and not retargetable; current-turn banner; Roll as Attack at the dock; audit of other automatic changes for a correction path (decision 16).
