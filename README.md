# Mostly Doomed

A table game for phones: your party, a scene, a map, and fights that bots will run for whoever is not at the table. One person can play alone, or several link their devices with a link or a QR code. No server of our own and nothing to install.

The working title is "Mostly Doomed". The game was split from [Pretty Dice](https://github.com/ryanlavering/pretty_dice), a dice app, and keeps its history.

**Rules:** D&D 5e (SRD 5.1) is the first rule set and, for now, the only one. Others (Pathfinder, one of our own) are meant to follow: see [docs/design/rule-sets.md](docs/design/rule-sets.md).

## Run it

No build step. Serve the folder and open it:

```sh
npm run serve        # or: python3 -m http.server 8123
# open http://localhost:8123/
```

A phone on the same network needs your computer's LAN address; the game asks for it when you start a table from `localhost`.

`?seed=N` makes the game's rolls reproducible. `?libs=local` takes the lettering from `vendor/` instead of Google Fonts.

## Characters from Pretty Dice

The game keeps its own saved data (`mostlydoomed.*` and `md.*` in the browser's storage) and never writes to Pretty Dice's. Characters made in Pretty Dice on the same address can be copied in (`src/game/bring.js`; reading only).

## Layout

| Where | What |
|---|---|
| `index.html`, `src/game/` | the game's page: boot, start screen, characters, the host the table talks to |
| `src/table/`, `src/map/` | the table: turns, attacks, bots, loot, rest, votes; maps, sight, scenes |
| `src/*.js` | characters, rules, packs, roll notation, storage |
| `src/rulesets/` | what belongs to a rule set |
| `lib/game_table/` | serverless table: rooms, operation log, invites ([its README](lib/game_table/README.md)) |
| `packs/` | the SRD 5.1 pack that `src/pack-srd51.js` is built from (`scripts/packs/`) |
| `tests/` | Playwright ([docs/design/testing.md](docs/design/testing.md)) |

## Development

```sh
npm install                      # once; test tooling only
npm test                         # the whole suite
npm test -- tests/table-rest     # some of it
```

Test runs take a machine-wide lock, shared with Pretty Dice's, so two runs do not fight over the CPUs; `npm run test:lock` shows who holds it. `npm run test:docker` runs the suite in the image CI uses.

Work is tracked in `backlog/` ([backlog.md](https://github.com/MrLesk/Backlog.md), prefix `md`). Older cards the owner still refers to by PD number: [docs/from-pretty-dice.md](docs/from-pretty-dice.md).

Pushing `main` publishes it with GitHub Pages (`.github/workflows/pages.yml`, `scripts/build-pages.sh`): a page of links at the site root, the newest build under `main/`, each release under its tag. The site shares its address with Pretty Dice, so the published page keeps its storage apart (`scripts/pages-head.py`). The test workflow is switched off in the repository's settings for now.

## Licences

The code is under the Apache License 2.0 ([LICENSE](LICENSE)). The rules content and the lettering have their own licences: see [NOTICE.md](NOTICE.md).
