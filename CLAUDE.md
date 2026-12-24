# Mostly Doomed

A D&D 5e table game for phones (working title), split from Pretty Dice. Plain static files: `index.html` boots `src/game/boot.js`. No build, no framework. Serve with `npm run serve` (port 8123). Layout and commands: README.md.

- **Rule sets** (`docs/design/rule-sets.md`): 5e is the first, not the only one. New screens draw what the rule set gives them; no new `system === '5e'` outside `src/rulesets/` (`tests/rule-sets.spec.mjs` counts them per file: lower a number, never raise one); a character or table of rules this version does not know is kept as written.
- **Phone first** (390 and 320 px, no sideways scroll), touch targets 44 px or more, text 14 px or more, always a visible way back, no browser `confirm()`.
- **Nothing hidden** (monster places, HP, AC, secrets) reaches players. A game op refused must be handled.
- **Storage** names start `mostlydoomed.` (characters) or `md.` (the table). Pretty Dice lives on the same web address: its `prettydice.*` data is only ever read, by `src/game/bring.js`.
- **Tests**: always `npm test` (file filters after `--`), never a bare `playwright test`: it takes a machine-wide lock shared with Pretty Dice. `PD_LOCK_NOTE="why"`, `npm run test:lock`, do not kill a run that is not yours, `PD_PORT` per worktree. Every bug fix gets a regression test. The page's host object is `window.__pd`, the table `window.__pdTable`.
- **Backlog**: `backlog/` (backlog.md, prefix `md`; `PATH=$HOME/.local/opt/node/bin:$HOME/.local/npm-global/bin:$PATH`). `PD-` numbers are Pretty Dice cards: `docs/from-pretty-dice.md`.
- `lib/game_table` came in as its own library: keep game knowledge out of it.
