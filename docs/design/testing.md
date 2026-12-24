# Testing

Playwright Test, pinned to 1.64.1. The game itself needs no install; `package.json` is test tooling only.

## Principles

- **Deterministic.** Tests load `?seed=N` (the game's rolls) with `Math.random` seeded too, start with empty storage, and load `?libs=local` (no network).
- **Every test fails on `pageerror`, `console.error` or a dialog.**
- **Every bug fix adds a regression test.**

## The page

`tests/helpers/app.mjs` gives the `app` fixture: a fresh page per test; `app.open({ seed, query, storage })` boots the game. The game's host object is `window.__pd` (`src/game/host-lite.js`) and the table `window.__pdTable`.

- `tests/helpers/nav.mjs`: the characters list and a character's sheet.
- `tests/helpers/table.mjs`: the table with one or two players, sheets, map editing. Two players are two pages of one browser context over `?tablenet=loopback`.
- `tests/helpers/leak.mjs`: nothing hidden reaches a player's seat.

Rules-only tests import from `src/` and need no page.

## Running

`npm test`, or `npm test -- <file filters>`. Never a bare `playwright test`: `scripts/with-test-lock.sh` queues runs on one machine (shared with Pretty Dice's, `/tmp/pretty-dice-tests.lock`). Two workers locally. `PD_PORT` sets the server's port, one per worktree. `npm run test:docker` uses CI's image.

## CI

`.github/workflows/test.yml`: every push, eight shards.
