# First audit run (2026-12-13): five scenarios, phone (390x844) and desktop (1280x800)

Tables: `churn.md` / `churn.json`. Build c0a9929+ (replay step 5). Numbers are deterministic replays with real input. A roll action is a throw or a quick roll; non-roll taps are every other tap, fill or key.

| Scenario | Read |
|---|---|
| p-attack | 6 non-roll taps and 6 panel switches for 2 rolls (3 taps per roll). The path is Bag, Characters, character card, attack row, Roll, Back to sheet, damage row, Roll. The sheet closes for every throw. |
| p-skill | 4 taps for 1 roll, but the Skills row is 1,764 px down the sheet: one long scroll. The mat is usable only 40% of the steps. |
| dm-setup | 11 taps to add four goblins and a hobgoblin from the SRD pack. No roll is needed (initiative is rolled for you). |
| dm-3rounds | 39 non-roll taps for 15 rolls: Next each turn plus the roll box. The cheapest flow per roll. |
| dm-mattack | 5 taps for 2 rolls. The damage chip (1d6+2 slashing) is covered at the moment it is needed, by the canvas on a phone and by the pane tab strip on desktop. One 473 to 639 px scroll to reach the row details. |

## Proposals (draft, to review)
1. **Skills and saves one tap from the sheet top** (p-skill): pin a small search or jump control, or open the sheet on the fold the last roll used. Saves the 1,700 px scroll.
2. **Keep the sheet open for a throw** (p-attack): throw from a sheet that shrinks to a bottom strip, so attack then damage is two taps instead of Back to sheet plus find the row. Never lowers the mat's share.
3. **Attack and damage as one pair on the row** (p-attack, dm-mattack): a hit offers its damage roll next to the result line.
4. **Keep a monster's attack chips in view after a roll** (dm-mattack): the row details scroll under a covering strip.

Not measured yet: scenarios 2-4, 6-16, 18, 21-26; the crowding review (what is on screen versus one tap away) and the hold-out of weak targets (none found in these five).
