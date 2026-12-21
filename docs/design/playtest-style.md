# Agent playtest style (PD-348)

Two Sonnet agents play one story through the phone-sized harness (`scripts/playtest`), one acting, one judging, talking through a folder of files (`run-N/turns/`). An orchestrator (the main session) fixes the app when the player reports friction. Protocol: `~/playtests/pd-348/run-5/protocol.md`.

## The loop
1. PLAYER does one logical action as the DM, one human player character, or an observer of bot characters; writes `NNN-action.md` (hat, fiction, rule relied on, UI steps, before/after, app text, screenshot, `step:` ids from `src/table/flow.js`).
2. REFEREE (never touches the app) writes `NNN-verdict.md`: OK, QUESTIONABLE, RULES-VIOLATION, APP-BUG, MISSING-FEATURE, and whether the player or the app was at fault, citing the 5e rule.
3. On friction the PLAYER stops (`FRICTION NNN`), the orchestrator fixes and commits, `scripts/playtest/fixfix.sh <run> NNN "<change>"` points the build at the fix and writes the note, the PLAYER reloads, retests with an after screenshot and carries on.

## What worked (run 5: 25 actions, 6 friction stops, about 110k player tokens and 85k referee tokens, 7 real fixes)
- The referee found rules problems the scripted runs never did (death saves, opportunity attack action economy, a 0 HP character still acting).
- Stopping at friction kept each fix small and retested.
- The player's own mistakes were caught by the referee, which kept false bug reports out (two of six stops were not app bugs).

## Efficiency measures (added after run 5)
- Cache: the harness browser now disables the HTTP cache. Without it a reload ran a mix of old and new modules and a fixed button looked dead.
- `scripts/playtest/fixfix.sh` does the build switch and writes the fixed note (saves about four tool calls per stop).
- `step:` tags plus `scripts/playtest/coverage.mjs <run-dir>...` show which flow-graph steps a run exercised, so the next run is aimed at the uncovered ones (run 5 never reached looting, freeing a captive, or a human character at 0 HP).
- Fixtures: the `savefixture --name x` command saves the browser storage as a scenario file. Copy it to `scripts/playtest/scenarios/` and start a run from that exact point (mid-fight, a dying character, beside the captive) instead of replaying the setup, which cost about a third of run 5.
- Confirm a "friction" is not the agent's own slip before fixing (check `log.jsonl` for the command that caused it): two of six stops were.
- Keep action files terse (templates), snap only when state changed, and give the referee the screenshot path rather than prose to cut tokens.

## Ideas not done yet
- Batch mode: non-blocking friction is logged and fixed at the end of a run, blocking friction still stops (owner default is stop and fix).
- A rule-focused Opus referee for a short pass over the verdict table (Sonnet referees are lenient about house rules).
- Different seeds per run for variety, a fixed seed for any repro.
