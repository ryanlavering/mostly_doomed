# Characters spike: playtest rounds 13 and 14 (2026-12-12 and 2026-12-13)

Features under test: spell slots and pips, short and long rests, DC rows, movement pill, cover and Target, Prone, the DM tracker, deep links. Roles: DM, Thorn (Fighter, desktop), Mira (Wizard, desktop), Pip (Rogue, 390 px phone). Builds: b3e7e59 (round 13), d9dea03 (round 14). Raw events for round 14: `2026-12-13-round-14-events.jsonl`; round 13 raw data was in `/tmp/pt13`, which the reboot removed.

## Tokens
Round 13: Pip 80.5K, Mira 76.6K, Thorn 83.8K; two DM attempts (42.8K, 47.2K) timed out and produced nothing. About 331K.
Round 14: DM 81K, Mira 77K, Pip 90K, Thorn 86K, two failed Pip attempts about 80K. About 410K, over the ~300K target.

## Machine gotchas (both rounds)
- Each software-GL browser holds one GPU process at 600 to 1000% CPU, even idle. Four open at once saturate 16 cores and CDP attach times out. Run one or two at a time and kill idle role browsers by pid (a `pkill -f` pattern that appears in your own command line kills your own shell: use `[p]attern`).
- A reused role profile can hang CDP attach for good (round 14 p3 failed three times; deleting `/tmp/ptN/profiles/p3` fixed it at once).
- Never run `npm test` (4 workers) while browsers are open.

## Round 13 findings (fixed in d9dea03)
Rest deep link did not open the panel; no-slot warning only in the log; DC card headed "DC"; result card over the pips; Add item row clipped at 390 px; sheet chips 24 px; Undo bar over controls; other movement hover-only; guide Defeated sentence garbled.

## Round 14: what the fixes did
Held: DC card names the spell and character; no-slot toast and card line; long-rest Undo reverses the whole rest and leaves the earlier potion use alone (Mira and Thorn); movement pill visible; recharge row not clipped; chips about 36 px; half and full cover, Target, Prone note, Compact and single-row Undo on the DM side.

## Round 14 findings (fixed in c0a9929 unless noted)
| Finding | Who | Outcome |
|---|---|---|
| `view=rest` deep link opens the panel below the fold, on the Designs tab, or not at all | Mira, Pip, Thorn | polls up to 6 s, scrolls the panel into view; test added. Link into an already-open tab not testable with the driver |
| Moves pill squeezes the HP pill to "H" | Pip | fixed (regression from d9dea03) |
| Pips stale after the first DC tap | Mira | sheet repaints after the tap |
| Last-roll chip "DC / DC", floats over pips and forms | Mira | chip uses the label and shows the DC line |
| Undo bar covers list rows, two Undo controls at once | Pip, Thorn | close button and list padding; the duplicate inline Undo remains |
| Uses box under "Comes back on a rest" unlabelled | Mira, Pip | "back to" label |
| Durable unticked with blank uses saves as Durable, dropping the recharge | Pip | save blocked with a message |
| Rest with nothing to restore offers Undo | Thorn | note only, no Undo |
| Cover invisible on collapsed tracker rows | DM | cover chip |
| Tracker Clear has no Undo | DM | Undo added |
| Item card hides its recharge rule | Thorn | card shows it |
| Doc gaps: what rest Undo reverses, typing exact scores | Thorn, Mira | guide updated |

## Still open
Pane jumps to the top after Confirm use (Pip); group roll line has no "+ init" (doc or feature, unchecked); `?demo=dm` in a fresh profile unverified (agent browser kept its tracker); two Undo controls at once; damage roll does not reach HP without Apply (design question); upcast adds no damage dice; no Arcane Recovery; Speed pill unchanged while Grappled; Sneak leaning can give a Rogue DEX 9 (random).
