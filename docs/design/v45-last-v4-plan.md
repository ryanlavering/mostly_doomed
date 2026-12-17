# 4.5, the last 4.x: cut list and 5.x deferrals (proposal, 2026-12-17)

Status: proposal for owner review. Nothing is built. Labels on the cards named below were set to match (`v4.5`, `v5.x`, `whenever`). Change a label to change the plan.

Context: 4.4 (words on faces, typed `magic8`) is tagged and pushed. v5.0-dev (sheet, rules as data) and v5.1-dev (table, tokens, map) are 270 and 356 commits past the 4.3 base and have not touched `faces.js`, `atlas.js` or `geometry.js`; both changed `main.js` heavily. Rule of thumb for 4.5: anything the v5 branches already replace or will replace waits for them.

## 4.5 (finish the grammar and words, nothing else big)

| Card | Why in 4.5 |
|---|---|
| PD-294.9 | Uniform-size option for word dice (owner D3 follow-up). |
| PD-294.5 | Remaining renderer items: non-Latin text and font, die-wide size switch (folds into .9), real-phone check of a 20-face word die. |
| New: word results over the table | `src/table/project.js` on v5.1-dev clamps roll `faces` to integers, so word results would show as 0 on other devices. Verify with a test, then fix on whichever side lands second. |
| PD-223 | `rr` repeating reroll: small grammar addition, fits the dice-engine gaps v5 also lists. |
| PD-142.14.1.1.4 | `kh`, `kl`, `dh`, `dl` default to 1: one-line parser change. |
| PD-142.14.2.1.1, PD-142.14.3.1.5 | Dock rejects `d20+5 adv` with only a red outline; `adv` on non-d20 adds a d20. Parser error messages, grammar-adjacent. |
| PD-258 | Per-instance overrides (die colour and style). Owner left it out of 4.4 "until necessary". Keep it in 4.5 as the one optional larger item; drop to 5.x if not needed. |
| PD-294.6 | List editor UI. Stretch: typed lists work today and Help makes no promise. Not committed. |

Release gate stays as before: full `npm test`, owner phone check, owner go for tag and push.

## Merge main into v5.0-dev (not a card, a task)

Do it before 4.5 so the `main.js` overlap stays small, and so v5 gets the tokenizer, words and `magic8`. Then PD-251 (grammar overhaul) is designed once against both.

## Defer to 5.x (v5.x label)

- **Grammar overhaul PD-251 and its siblings** (PD-209 shape variants through the grammar, PD-142.42.2 trigger clauses): design once together with the v5 notation gaps (signed dice, `min`, stat names in the dock and sets, `reroll`, `offer`).
- **Table and networking:** PD-260 to PD-269, PD-142.26.
- **Large screen and playfield:** PD-143, PD-272 to PD-278.
- **Tabletop items:** PD-254 to PD-256, PD-285, PD-185 (judge's ruling).
- **Characters and rules:** PD-73, PD-105 (dice jail) if it still applies.

## Whenever (whenever label)

Gomboc and d1 research (PD-208, PD-211, PD-217 to PD-221, PD-233, PD-247), extra shapes (PD-16, PD-84 to PD-86), surface and effect ideas (PD-69 to PD-71, PD-76, PD-77, PD-79, PD-81, PD-82, PD-100, PD-104, PD-246, PD-231), sound (PD-52, PD-132), games research (PD-142.18 to PD-142.25), test infrastructure (PD-20.x).

## Needs a decision from the owner

- The ~60 playtest cards under PD-142.14 (phone dock, strip handles, copy feedback). v5.1-dev has had ten playtest rounds since; many are probably fixed there. Proposal: re-check them against v5.1-dev, close the fixed ones, and only bring the rest into 4.5 if they are in code v5 does not replace.
- Whether PD-258 and PD-294.6 are in 4.5 or deferred.
