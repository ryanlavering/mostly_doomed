# Scenarios and fixtures

Each `<id>.json` is a replay blob (`pd-replay/1`, see docs/design/replay-and-audit.md) with `id`, `role`, `devices`, `goal`, `watch` and `fixture` added. `fixtures/*.json` are the starting bags (party-l3, party-l5, dm-goblins).

- Rebuild everything: `node scripts/serve.mjs 8160 &` then `node scripts/make-scenarios.mjs` (add `--reuse` to keep the fixtures, `--only p-attack,dm-setup` to record some).
- Replay one: `node scripts/replay.mjs docs/scenarios/p-attack.json --vp 390x844 --url http://127.0.0.1:8160`.
- Audit all: `node scripts/replay.mjs --scenarios docs/scenarios --vp 390x844,1280x800 --url http://127.0.0.1:8160 --out docs/audit/<date>` (`--shots` adds a screenshot per step).
- Regression: `tests/replay-scenarios.spec.mjs` replays every scenario strictly. A failure names the step and target: re-record the scenario if the UI changed on purpose.
- Load one in the app: Help > Debug > paste the file, Load in a sandbox.

`before/` holds scenarios recorded against the pre-pane UI (kept as "before" evidence, not replayed). `p-switch-pane.json` is the stage 3 successor of `before/p-switch-title.json` (hand-edited from it: Use in the bag, then the native `#chooser` select; desktop only). `scripts/make-scenarios.mjs` still records the old title-switcher path under `p-switch-title`, so do not rerun it without `--only` for the others.
