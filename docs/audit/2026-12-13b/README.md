# Second audit run (2026-12-13): 14 scenarios, phone (390x844) and desktop (1280x800)

Tables: `churn.md` / `churn.json`. Nine scenarios are new since the first run (`../2026-12-13/`). One transient failure (p-adv on the phone, "no row:char:pip") did not repeat in three re-runs; treat it as a load-sensitive timing flake in the runner.

| Scenario | Rolls | Non-roll taps | Taps/roll | Read |
|---|---|---|---|---|
| p-lightning | 2 | 3 | 1.5 | Cheapest player flow: quick-roll buttons skip the dock and mat. Mat share 0.2 by design. |
| p-save-spell | 2 | 4 | 2 | DC row then damage row, one 460-517 px scroll between them. |
| p-adv | 1 | 5 | 5 | Advantage is a separate tap plus a panel switch before the attack row. On the phone the attack row is then covered by the canvas. |
| p-short | 1 | 5 | 5 | Short rest, spend hit die, roll: 4 panel switches for one die. |
| p-switch | 2 | 9 | 4.5 | Changing character costs about 5 taps and 8 panel switches; the Back control is covered at the moment it is needed. |
| p-long | 0 | 5 | - | Long rest is 5 taps including the confirm. |
| p-potion | 0 | 5 | - | Using the potion does not heal: a second trip to HP is needed (known gap). |
| dm-secret | 1 | 2 | 2 | The Secret chip is covered (by the canvas on a phone, by the side panel on desktop) when it is needed. |
| dm-clear | 0 | 1 | - | One tap, no confirm. Two "Clear" controls sit on the Log pane: tracker Clear has Undo, roll-log Clear has none. |

## New findings
- A. **Quick roll is the model flow** (1.5 taps/roll). Rows that cannot quick-roll (adv, rests) cost three times as much.
- B. **Switching character is expensive** (p-switch): 9 taps for two rolls.
- C. **Secret chip is hidden** behind the canvas/side panel in the DM flow.
- D. **Two Clear buttons on the Log pane**; the roll-log one is destructive and has no Undo.
- E. Rest flows spend taps on panel switches, not on the rest itself.

Not yet measured: the remaining catalogue scenarios (death saves, reaction, loot, level-up, late joiner, dm-init, dm-cond, dm-damage, dm-concentrate, mix-table), which also need features that do not exist yet.
