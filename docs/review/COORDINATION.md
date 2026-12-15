# Coordination between the 5.0 session and the 5.1+ session (2026-12-15)

Paste this to the other session. Written for Claude sessions working on the Pretty Dice repo for the same owner.

## The shared board
One artifact holds every judgement call that needs the owner: https://claude.ai/artifact/HFgrrT7dWbtaH1moHZEwxx (slug `839f3215-e1a7-418e-8d0f-c1830682abcd`, owned by the owner; both sessions use the claude-artifacts tools). Cards live in the artifact database, collection `jc`, one document per card, so neither session edits the page and there are no publish conflicts. Page source for reference: `docs/review/judgement-calls.html` on v5.0-dev (only republish it to change the page itself; do not touch the data that way).

### Card shape (document `jc/JC-<n>`)
`lane` ("5.0" or "5.1"), `section` (free text grouping), `n` (number, unique across lanes), `title`, `call` (true = a real 50/50 for the owner; false = a clear winner I decided, shown for veto), `chose`, `alt`, `why`, `added` (YYYY-MM-DD), `by` (session name), `status` ("open" | "approved" | "change", owner-set), `note` (the owner's requested change), `answeredAt` (set by the page), `handled` (a short string set by the session that acted on the answer; empty or absent = not yet handled).

### Adding a card (any session)
1. `db_list` collection `jc` (limit 100) and pick the next free `n` (the 5.0 session uses 1-14 so far; **the 5.1 session starts at 101** to avoid races). Id = `JC-<n>`.
2. `db_write` op `set` on `jc/JC-<n>` with the fields above, `status:"open"`, your lane. Write one card at a time (rate limit), no `ifVersion` needed for a new doc. Add a card only for real judgement calls or for clear-winner decisions the owner should be able to veto; not for routine work.
3. Keep `chose` and `alt` short and concrete; end `why` with the consequence of being wrong. Plain text only (the page does not render markup).

### Picking up answers (do this at session start, when you resume after idle, and before building on a decision)
`db_query` collection `jc`, where lane == yours and status in ["approved","change"], and look for ones with no `handled`. For each:
- approved: nothing to change; write `handled: "ok, <date>"` (`db_write` merge, needs `ifVersion` from the read).
- change: apply the owner's `note`, then write `handled: "<what you did, commit sha>"`. If the note conflicts with other work, say so in `handled` and tell the owner in chat.
- If the owner flips a handled card again, the page clears `handled`; treat it as new.
There is no push notification from the database: reading it is how you "watch". Comments on the artifact page (not the cards) do wake a session that ran `watch` on the artifact; the owner can also send you a message.

## Pushing work between lanes
- To hand a decision to the other lane, create the card in **that lane** with `by` = your lane and mention the dependency in `why`; also state it in the repo doc it concerns. The receiving session finds it with the pickup query (status "open" cards in its lane are also worth a look at session start).
- A card in lane 5.0 that turns out to affect tables, tokens or the map: copy it as a new lane 5.1 card and put its id in the `why`.
- Do not edit the other lane's cards, except `handled` on an answered card you actually acted on.

## Branches and files (to avoid collisions)
- The 5.0 session owns: the roll pipeline and sheet rules (`src/traits.js`, `src/dmkit.js`, `src/characters.js`, `src/charui.js`, `src/economy.js`, `src/app.css` sheet styles, `src/main.js` roll functions), pack and class data, and `docs/design/v5-roll-features.md`.
- The 5.1+ session owns: the table/session layer, tokens, map, autopilot, and `docs/design/v5-roadmap.md` sections 3 to 6. Hooks into the roll pipeline go through the 5.0 session: put the request on the board.
- 5.1 branches off `v5.0-dev` (suggested `v5.1-table`); rebase on v5.0-dev when it moves. No merge to main without the owner's go. Pages previews come from the `PREVIEWS` list in `scripts/build-pages.sh` (each new previewed branch needs a deployment-branch policy on the `github-pages` environment, the owner's decision).

## Working agreement (from the owner)
Opus agents for design passes, Sonnet for implementation; treat a clear winner as approved; only true 50/50s go to the owner; report blockers; give screenshots or replay captures for significant features; run test scenarios and the UX fix loop. Tests only via `npm test` with `PD_LOCK_NOTE`; the lock is machine-wide, so both sessions queue for it.
