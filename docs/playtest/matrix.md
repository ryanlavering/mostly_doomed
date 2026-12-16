# Table and map matrix: how to rerun
`npm test -- tests/table-matrix.spec.mjs` runs every scenario in both configs (A: DM 1280x800 + player 390x844, B: the reverse); `-g "M5 "` runs one. Always through `npm test` (machine-wide lock), with `PD_LOCK_NOTE`, no other browser open.
Each case writes to `test-results/matrix/` (git-ignored, regenerated on every run):
- `<name>/<cfg>/NN-*-{dm,pl}.png`: screenshots of both pages.
- `<id>/<cfg>/{dm,pl}.blob.json`: the recorded step trail of each page (debug blob; taps, selects, map cell taps). Replay a blob with `node scripts/replay.mjs <blob>` (single page; the two-page `runDuet` is still to build, 5.3c).
Scenarios: M1 late join, M2 reconnect (reload keeps identity), M3 DM handoff with the full map and hidden token, M4 character takeover, M5 opportunity attack, M6 fog reveal, M7 hidden token, M8 background picture, M9 secret roll, M10 move conflict, M11 off-turn move. M12 (spell template) comes with 5.3e. Every case ends with: both pages fold to the same state, no console errors, the recording saved; most also check that private canary strings never reach the op log and that the Table drawer does not scroll sideways.
Findings go to `v5.3-findings.md`.
M12 (spell area) is in: a player casts a cone over two monsters with a hidden one beside them; saves are marked by hand until the 5.0 hooks H5/H6 land.
