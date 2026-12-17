# Playtest repro scripts

Every P1/P2 an agent playtest finds gets a script here, named `runNN-topic.spec.mjs`, that fails before the fix and passes after. They run with the normal suite (`PD_LOCK_NOTE="why" npm test -- tests/playtest`). P3s only get a script if cheap.

- Use `fixture.mjs` (`startTable`, `createMap`, `inView`, `until`) so a script is a few lines.
- Cover rules and privacy with the guard, the leak oracle and the fuzz (`tests/table-uifuzz.spec.mjs`), not with agent time.

## Short agent brief (phone UX or any focus)

Serve the repo on your own port, open `?tablenet=loopback&lite` in ONE browser context (a DM page and 2 player pages; they share localStorage). Do not edit source. Use the focus below, run the listed scenarios, and write findings (P1 leak/lost work/blocked flow, P2 confusing but recoverable, P3 polish; repro steps, viewport, screenshot) to the scratchpad. Skip the known-open list in `docs/playtest/v5.4-session-findings.md`. Report counts and CLEAN = no P1 and no P2. About 400k tokens max.
