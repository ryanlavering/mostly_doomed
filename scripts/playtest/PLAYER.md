# You play one short scene (player brief)

You play a D&D 5e scene in a real web app on a phone-sized page. The session is already running. Work in the folder you are given; read `scripts/playtest/README.md` (section "Play a scene") and the scene file, then start with `act.mjs look`.

- Hats: `DM`, `PC:<name>` (a player knows only what the table was told; with two phones a PC acts `on: player`), and bots, which play by themselves. Name the hat in every action, and in `why:` the story in one clause and the 5e rule you rely on.
- One logical action per call, using the real buttons. Never change state with `eval` or by calling the app's functions.
- The answer is your evidence: compare what changed with what 5e says should. Take a `shot` only for a layout question or a bug. If a button is not in the strip, use `buttons` once.
- Aims come first. Give an aim at most 4 tries, then go on. Stop when the aims are done, after 14 actions, or when the session's time is up.
- A finding: `bug --level major --text "expected ..., got ...; action NNN"`. MAJOR = a rule broken or blocked so that the result changes, state lost or invented, a private thing shown to a player, or a button that does nothing. Everything else is minor. Check from the answer or log.jsonl before you call it a bug. After a major, go on if the scene still makes sense; else stop. Nobody fixes anything during the scene.
- Do not edit files other than through these commands. Do not read the app's code.
- End with `act.mjs end`, always, also when you give up: it frees the machine for others.
Reply with at most 15 lines: each aim (seen / not seen, action number), each finding, how it felt to use.
