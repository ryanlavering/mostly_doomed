# DM kit: scope proposal (draft 1, 2026-12-11)

Status: proposal for owner review; nothing built. Evidence so far: Playtests 4, 5 and 6 (cards PD-142.14.4.1.11 and PD-142.14.6.*). Round 7 will add evidence of where a DM actually reaches for a missing tool; that goes in "Round 7 evidence" below and revises the tiers.

## What a DM does at the table (and what Pretty Dice has now)
| DM need | Today | Gap |
|---|---|---|
| Roll for many monsters at once | Group rolls (`3x d20+4`), attack sets | Works. Rows come out as "Roll 1..3" and nothing ties a roll to a monster |
| Run initiative | Tracker in the table pane Log tab: name + score, Next, round counter, rename, add by hand | No monster/PC mark, no HP, no conditions, no defeated, tie order is insertion, tracker is hard to find, per device |
| Track monster HP | Nothing | The DM keeps it on paper |
| Keep a roll secret | Nothing | Every roll lands in the shared log and any export |
| See the party (HP, AC, conditions) | Nothing | Players read it out; the DM cannot see sheets |
| Reuse monsters | Saved sets can hold an attack | No monster object |

## Principles
- Single-device first. A DM with one phone or laptop and a table of players on paper or on their own phones must get value with no sharing at all.
- Reuse the character machinery (HP, damage/heal with Undo, conditions, rolls from a row, log) rather than a second system.
- Nothing the DM does privately may leak into exports or later sharing (table-sharing.md: hidden rolls are never published).
- 5.0 is spike landing; keep tier 1 small enough to ship with it.

## Tier 1: single-device DM (proposed for 5.0)
1. **Encounter tracker v2** (extends the existing tracker, same pane):
   - Row kind: PC or monster (small icon). Monster rows carry HP (cur/max) and AC.
   - Tap a monster row to damage or heal it (same sheet of controls as characters, Undo included); at 0 HP the row greys as defeated and Next skips it; a "Defeated" toggle also exists for removing by hand.
   - Condition chips on any row (the 5e list, free text allowed), shown on the row.
   - Add a group by name: "Goblin x3" makes Goblin 1..3, each with its own HP, optionally rolling initiative once for the group or each.
   - Tie-break: equal scores keep the order they were added, a drag handle or up/down moves a row, ties are marked so it is visible they were resolved by hand (matches PD-142.14.5.1.7).
   - Round counter shown large; Next shows who is up.
2. **Secret rolls**: a Secret switch next to Roll (and on the group roll). The result is shown to the DM with an eye-off badge, kept in the log, and excluded from exports and from anything shared later.
3. **Monster presets** (small): save a monster (name, AC, HP, an attack as a saved set) in the bag; adding it to the tracker copies it. Starts empty; no bestiary data shipped (licence).
4. **Findability**: the tracker gets its own button on the dock when it has rows, and the docs say where it lives (PD-142.14.5.1.7, the "Show pane" wording).

## Tier 2: needs the table-sharing envelope (after 5.0)
- **Party view**: read-only cards for each joined character (name, class, level, HP, AC, conditions, last roll), from the public card in table-sharing.md. Without sharing, a manual "party roster" list in the tracker (name, AC, passive Perception typed by the DM) covers the most common need.
- **DM writes to a player's HP** (a monster hit a player): a write channel; until then the DM says the number and the player taps damage.

## Tier 3: ideas
Lair/legendary actions rows, a conditions reference card, encounter save/load, XP split on defeat.

## Open questions for the owner
1. Is a monster a lightweight character (reuse the sheet) or its own compact row (HP, AC, notes only)? Recommendation: compact row, because a full sheet per goblin is heavy.
2. Should Secret apply per roll (a switch) or as a mode ("DM screen" that hides everything until revealed)?
3. How much 5e data may we ship (conditions list yes; monsters no)?

## Round 7 evidence
(to be added after the round)
