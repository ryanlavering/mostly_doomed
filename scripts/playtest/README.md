# Playtests of the table (PD-348)

Agents play short scenes on real pages; a script does the set-up, the record keeping and the plain checks. Measured on run 16 (40 actions, two agents in step): the player made 114 calls and re-read 143k tokens on average at each, because its context grew from 34k to 237k. So: short scenes, one call per action, and one referee pass per scene.

## Play a scene
```
sh scripts/playtest/start.sh ghoul ~/playtests/pd-348/run-17-ghoul 25
```
It queues for the lock and returns when the phones are ready; run it as a background job when a test run holds the lock. It holds the machine's test lock, so tests and play never overlap, and stops by itself after `--max` minutes (25). `--root <dir>` serves another checkout.

One action, one call:
```
node scripts/playtest/act.mjs <<'X'
hat: PC:Vex
why: Vex cuts at the ghoul; a melee attack, one action
click Attack
X
```
Steps: `click Name` (`=Name` exact, `Name #2` the second one, `Name @css` inside something; when several fit, nothing is tapped and they are listed), `text words` (taps them), `cell 5 3` (one tap; a move is three: `cell` on the token, `cell` on the target, the target again to confirm; tap the token first in a fight too), `tap x y`, `fill Label = value` (the label or the grey hint in the box), `pick Label = option`, `check Label` / `uncheck Label`, `key K`, `scroll dy`, `wait ms`, `on player` (the next steps go to that phone). The first step that fails stops the rest and says so.
The answer: what changed (HP, places, turn, conditions, new event lines and rolls), any `CHECK:` line, the strip with what can and cannot be tapped, open cards. No screenshot has to be read for that.
Others: `look`, `buttons` (all controls), `shot --tag t`, `bug --level major|minor --text "..."`, `reload`, `end`; each with `--on player`.

## Scenes (`scenes/*.json`)
A patch on one saved table (`scene.mjs`): `party` (place, HP, items), `foes` (from the monster pack, hidden until seen), `captive`, `seed`, `phones: 2` with `player`, and the `aims`. No setting-up in play. It starts paused, so nothing moves before the DM taps Resume.
With two phones each has its own storage, as on real devices; only the table's messages pass between them. The invite and the peer connection itself are not covered.

## Checks after every action (`watch.mjs`)
Page errors, skipped ops, two tokens on a square, HP out of range, a turn held by somebody who is out, a dead foe that fights, a hidden monster named in the shared state or on the player's screen, phones that disagree.

## What to keep
`sh scripts/playtest/keep.sh <run-dir>` after the report: keeps the transcript, findings, report and the shots they name; drops the rest. Results go to `~/playtests/pd-348/scenes.md` (one row per scene), findings to `issues/`.

The first harness (`session.mjs`, `pt.mjs`, `replay.mjs`, `timeline.mjs`) stays for replaying runs 1-16.
