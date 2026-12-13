# Replay blob and tabletop churn audit

Status: 2026-12-13, design only (branch `spike/characters`, base 2a9acf5). Nothing here is built.
Owner decisions already taken are marked **(owner)**; everything else is a recommendation.

## 1. Scope and non-goals

In scope:
- One **replay blob**: a state snapshot ("jump to here") plus an optional action script ("how we got here").
- A small in-app **recorder** and **player**, a Node runner on top of Playwright, and churn metrics computed during playback.
- Where the blob is offered: Report a bug and a new **Help > Debug** tab **(owner)**.
- A **scenario catalogue** of realistic 5e turns, and an audit method that turns playback into a churn table and ranked proposals.

Non-goals:
- Physics-identical replay. Dice outcomes are injected; trajectories do not matter.
- Uploading anything. The blob only goes where the user pastes or attaches it.
- Designing the missing features the scenarios expose (these are listed as gaps in section 5).
- Multi-device sync. The `game_table` spike is separate; a multi-device scenario here is just N blobs, one per device.

## 2. Blob format

```jsonc
{
  "fmt": "pd-replay/1",              // major bump = the player refuses (fails loudly)
  "build": { "app": "4.3.1", "engine": "<ENGINE_VERSION>", "sha": "2a9acf5" },
  "created": 0,                      // all times are ms offsets from this; no wall-clock dates
  "seed": 123456,                    // the ?seed in effect, or a seed picked at capture time
  "viewport": { "w": 390, "h": 844, "dpr": 3, "pointer": "coarse", "lite": false },
  "anon": true,                      // whether names were remapped (the table itself is never here)
  "snapshot": {
    "bag": { /* bagToJSON(): designs, sets, characters, init (tracker), log, jail, draft, hold */ },
    "ui": {
      "room": "play",                // roomNow()
      "pane": "log",                 // #paneltabs data-pane; "hidden" when the pane is collapsed (full view)
      "sheet": { "open": true, "tab": "characters", "char": "c3", "view": "sheet", "sub": "items" },
      "open": ["drawer", "help:debug", "restbox", "trackerForm"],   // open panels/overlays by id
      "scroll": { "charlist": 412, "logpanel": 0 },                 // scrollTop by container id
      "dock": { "notation": "2d6+3", "secret": false },
      "prefs": { "sheettab": "characters", "trackerCompact": true }  // UI localStorage that changes layout
    }
  },
  "steps": [                         // optional: only when the step trail was on
    { "t": 1200, "k": "tap",   "tgt": "#sheetgo" },
    { "t": 1900, "k": "tap",   "tgt": "button:Longsword attack@#charlist" },
    { "t": 2600, "k": "roll",  "via": "flick", "n": "d20+5", "dice": [14], "total": 19 },
    { "t": 4100, "k": "fill",  "tgt": "textbox:Amount@#logpanel", "v": "9" },
    { "t": 4300, "k": "tap",   "tgt": "button:Damage@#logpanel",
      "expect": { "room": "play", "sig": "9f3a1c02" } },
    { "t": 5000, "k": "scroll","tgt": "#charlist", "v": 380 }
  ],
  "checkpoints": [ { "at": 40, "snapshot": { /* bag + ui */ } } ]   // sparse full snapshots (start of each round)
}
```

Step kinds: `tap`, `fill` (final value of a field, not keystrokes), `select`, `key` (shortcuts such as R, H, F1), `scroll`, `drag` (only for non-mat drags such as the pane handle), `roll`, `resize`.

**Size.** A typical bag (a dozen designs, three characters, a 200-line log) is 30-150 KB of JSON; steps add about 80 bytes each. The copy button writes plain JSON under 60 KB, and above that gzip + base64 with a `pd1z:` prefix (`CompressionStream`, about 5x smaller). GitHub issue bodies cap at 65 536 characters, so above that the dialog says "Download the file and attach it to the issue" and offers **Download .json**.

**Included.** The whole bag **(owner)**: `bagToJSON()`, not `bagFileJSON()`. That means the game `hold` and the secret log rows are in. Bugs live there, and the blob goes to the developer, not to the table. The privacy note says this.

**Excluded.**
- The anonymize remap table **(owner)**.
- Wall-clock timestamps. Log `ts` values become offsets from `created`.
- The user agent string. The browser is reduced to its family and major version, as the PD-248 link already does.
- Thumbnails (`prettydice.thumbs.v2`), sound settings, and the `?debug` tuning (`prettydice.debug.v1`) unless it is non-default. When it is non-default, it goes in under `ui.prefs.debug` because it changes how dice look.
- Anything outside localStorage.

**Anonymize names (default on) (owner).** Rename every character, tracker row, monster preset, set, design and player label to role tokens: `Character 1`, `Monster 2` (Goblin rows stay "Goblin" because SRD names are not personal; only user-typed names are mapped), `Set 3`, `Design 4`. The same map is applied whole-word, case-insensitive, to every string in the bag: notes, backstory, log labels, item notes. Help > Debug shows the table (`Mira -> Character 1`) on screen only and never copies it.

**Dice outcomes.**
- *Record.* Each throw that reaches `finishRoll` (dock Roll, flick, sheet row to the mat, `matRoll`) and each lightning roll writes one `roll` step: `via` (`roll`, `flick`, `lightning`, `reroll`, `fix-lean`), the notation, the face labels from `readResult()` in die order, and the total. Held dice are marked with `h:[i]`.
- *Inject.* A new `__pd.rig(labels)` queues outcomes. The next throw uses the existing place path (`simSteps` with no sound and no animation; ?lite already skips drawing). Before `finishRoll` reads the dice, each body is turned so the face carrying the label points up, then put down with zero velocity. Lightning rolls draw from the same queue instead of `rng`. The log, traits (Halfling Lucky reroll), Apply and Target all then run their real code on the injected faces.

**Drift.**
- *Format.* A `fmt` major mismatch means refuse, with "this blob needs player vN".
- *Build.* A different `build.sha` gives a warning banner and the replay continues.
- *Missing target.* Wait up to 2 s (playback has no animations), then stop: "Step 17: no `button:Damage` in `#logpanel`". In strict mode (the default, and always in tests) the run fails. In lenient mode the player jumps to the next checkpoint snapshot and records the skipped span.
- *Checkpoint mismatch.* `expect.sig` is an 8-hex FNV hash of `bagSig()` plus the tracker and log lengths. A mismatch is a failure, with a diff of the bag sections that differ. The recorder writes `expect` on every roll step and every 10th step. A full checkpoint snapshot is taken at each tracker round change and every 100 steps.

## 3. Recorder and player

**Module.** New `src/replay.js`. It is lazy-loaded with `import()` only when the step trail or the player is on. When it is off there are no listeners, no buffer and nothing to download, so the cost is zero. The snapshot needs no recorder: `captureSnapshot()` is a few lines in main.js that reuse `bagToJSON` and read `roomNow()`, `sheetTab`, the `#paneltabs` state and scroll positions.

**Turning it on.**
- Help > Debug: a toggle, "Keep a step trail for this session" (off by default, kept in sessionStorage only).
- `?rec`: on from page load, for playtests and the audit.
- The trail is a ring buffer of the last 500 steps. A bug blob always has the snapshot, and has steps only if the trail was on.

**Capture strategy.** Capture-phase listeners on `document`:
- `click` gives `tap`.
- `change` on inputs, selects and textareas gives `fill`/`select` with the final value. `input` events are ignored, so there is no per-keystroke noise.
- `keydown` is recorded only for app shortcuts (R, H, F1, Ctrl+Z/Y), never text entry.
- `scroll` is debounced at 250 ms per container and gives one `scroll` step with the final `scrollTop`.
- `resize` is recorded.
- Rolls are recorded from a hook at the end of `finishRoll` and the lightning path, never from canvas pointer events. Mat drags and flicks are not steps; the `roll` step stands for them.

**Stable target names**, in order of preference:
1. `#id` when the element has an authored id (not generated: ids that match `/\d{3,}|^[a-z]{1,2}\d+$/` are rejected).
2. `role:Accessible name@#scope`. The role and name are the ones Playwright's `getByRole` uses (aria-label, else label, else text, with digits that are data such as "HP 14/22" cut back to the label). The scope is the nearest ancestor with an authored id (`#charlist`, `#logpanel`, `#bagsheet`, `#dock`). If the name is not unique, add `[n]`. This matches how `docs/playtests/tools/pw.mjs` already drives the app (`clickrole`), so agents and the player speak the same language.
3. Data rows (tracker rows, log lines, sheet rows) use a data key, not text: `row:init/2`, `row:log/-1` (last), `row:sheet/athletics`. Elements need `data-key` attributes. The renderers already know these keys, and adding the attribute is part of step 2 of the build order.

*Unlabeled controls.* The recorder still records them, as a CSS path with `"weak":true`. Every weak target is listed in the run report as an accessibility finding. These are real bugs for screen-reader users as well, so the fix is to label the control, not to make the player smarter. The audit's first output is that list.

**Player, in-app (paste to load).**
1. Validate `fmt`.
2. Open a **sandbox**: reload with `?replay` and keep the bag under a separate key prefix (`prettydice.replay.*`), so the user's own bag is never touched. A banner reads "Replay: your bag is untouched · Exit".
3. `importBag(snapshot.bag)`.
4. `applyUi(ui)`.

`applyUi` is the deep-links block (search `Deep links` in main.js) turned into a function. Deep links and the player then share one path: the same "click the controls a player would" approach, with the same retry loop, extended to the pane, panels and scroll. A step-through control (Next step, Play to end) is optional and comes later. The in-app player's main job is "jump to here" for a bug report.

**Runner, Node (`scripts/replay.mjs blob.json --vp 390x844 [--lenient] [--shots]`).**
- Starts Playwright with `?seed&lite&replay&rec` and the fixture's seeded `Math.random` (tests/helpers/app.mjs).
- Loads the snapshot, then runs each step with **real input**: `locator.click()`, `fill`, `mouse.wheel` for scrolls, resolved from the same target grammar by a resolver exported from `src/replay.js`.
- For `roll` steps it calls `__pd.rigFaces()`, then taps the actual control that throws (dock Roll, sheet row, lightning).

How it differs from `pw.mjs`: pw.mjs is one command per process for an agent that decides as it goes, and it screenshots. The runner is deterministic, batch, and asserts `expect`/checkpoints. It shares only the role/name addressing. Regression tests wrap the runner as a Playwright spec over `tests/replay/*.json`.

**Churn metrics.** They are computed by the runner per scenario, from real hit-testing, so they are deterministic. A roll action is a step that starts a throw or a lightning roll, plus the single tap that caused it.

| Metric | Exact definition |
|---|---|
| **Non-roll taps** | `tap` + `select` + `fill` + `key` steps that are not roll actions. A `fill` counts 1, whatever its length. |
| **Taps per roll** | non-roll taps / roll actions. This is the headline number. |
| **Room switches** | changes of `roomNow()` between consecutive steps. |
| **Panel/tab switches** | changes in any of: `#paneltabs` pane, pane hidden/shown, sheet open/closed, sheet tab, character view or sub-tab, Help open, drawer open, tracker form open. One tap that changes several counts once. |
| **Scrolls** | `scroll` steps, plus the scrolls the runner needs to bring a target into the viewport (`scrollIntoViewIfNeeded` moved it). Total px is reported too. |
| **Obscured-control events** | a step whose target is in the DOM but, at the moment the step comes up, is not hit-testable at its centre (`elementFromPoint` is not the target or inside it) or is outside the viewport. Each also logs what covered it (the id of the covering element). |
| **Mat share** | the share of steps during which the mat is usable: at least 50% of the `#stage` canvas area is uncovered by sheet, help or dialog, and a die would be tappable. Reported as on-mat vs off-mat step counts, plus wall-time from live `?rec` sessions when available. |
| **Weak targets** | unlabeled controls touched (see above). |

## 4. UI placement

**Report a bug** (drawer > bug icon, PD-248). Today it is a plain `<a target=_blank>` to the GitHub form; that stays. The change is a small sheet that opens first:

> **Report a bug** · [Copy debug info] ☑ Anonymize names · *Paste it into the issue under "Debug info".* · [Open GitHub]

- Copying is optional; Open GitHub works without it. The prefilled context gains one line: "Debug info: pasted below / not included".
- Add an optional "Debug info" textarea to `.github/ISSUE_TEMPLATE/bug.yml`.
- `APP_VERSION` and `build.sha` come from one place: inject the sha at build time (or ship it with `engine-version.js`).

**Help > Debug tab** **(owner)**. Add one section to `sections()` in src/help.js:
- **Copy debug info**, with the size shown ("38 KB, 212 steps"), and **Download .json** above 60 KB.
- **Anonymize names**, a checkbox that is on by default. Under it, the remap table, a collapsed "Show names used in the copy (only on this screen)".
- **Keep a step trail for this session**, a toggle that is off by default.
- **Load debug info…**: a paste box and a **Load in a sandbox** button, which runs the in-app player in a new tab.
- A two-line privacy note: "This copies your whole bag, including secret rolls and notes. Names are replaced when Anonymize is on; other text you typed is not reworded. Nothing is sent anywhere; it goes only where you paste it."

## 5. Scenario catalogue

One file per scenario, `docs/scenarios/<id>.json`:

```jsonc
{ "id": "p-attack", "role": "player", "devices": ["390x844", "1280x800"],
  "goal": "Fighter hits with a longsword and deals damage",
  "setup": "fixtures/party-l3.json",  // a snapshot blob (shared fixtures: party-l3, party-l5, dm-goblins)
  "steps": [ ... ],                     // recorded once by hand with ?rec, then trimmed
  "expect": { "log": 2, "sig": "…" },
  "watch": "sheet covers the mat when the d20 lands", "gaps": [] }
```

Fixtures: `party-l3` (Fighter Thorn, Wizard Mira, Rogue, Cleric), `party-l5`, and `dm-goblins` (an SRD encounter mid-fight, the `?demo=dm` state grown to five rows). Fixtures double as agent-playtest starting points (section 6).

| # | Id | Goal | Device(s) | Churn risk to watch | Gap |
|---|---|---|---|---|---|
| 1 | p-attack | weapon attack, then damage on a hit | phone, desktop | sheet closes for the throw, then reopening it to find the damage row | |
| 2 | p-spell-slot | cast a leveled spell (Scorching Ray, slot 2) and roll the attacks | phone | slot spend and attack rows in different folds; scroll | |
| 3 | p-save-spell | Burning Hands: post the DC, roll damage, DM applies half | phone + DM desktop | DC card and damage row far apart; Apply half on DM side | |
| 4 | p-sneak | rogue attack with Sneak Attack added only when it applies | phone | adding 2d6 means retyping in the dock | conditional extra dice on a weapon row |
| 5 | p-skill | Perception check on request | phone | finding the skill fold; scroll on 390 px | |
| 6 | p-adv | attack with advantage from a condition | phone | adv/dis control placement versus the row | |
| 7 | p-death | three death saves at 0 HP | phone | no tracker for successes and failures, so done in notes | death save tracker |
| 8 | p-reaction | opportunity attack on another creature's turn | phone | reopening sheet mid-other-turn; no "reaction used" | reaction used per round |
| 9 | p-potion | drink a Potion of Healing mid-fight (uses, 2d4+2, heal) | phone | Items sub-tab to use, then HP to heal: two places | potion use does not heal automatically |
| 10 | p-short | short rest spending two hit dice | phone | rest panel scroll; hit dice to mat and back | |
| 11 | p-long | long rest, then check slots | phone | | |
| 12 | p-loot | add 35 gp and a found item | phone | coins as an item or a note | coin/currency field |
| 13 | p-levelup | Level up to 4 with the hit die to the mat | phone, desktop | level-up screen to the mat and back | |
| 14 | p-switch | one device, two characters: Thorn attacks, then Mira casts | desktop | Rolling-as picker versus sheet Use; wrong name on the log | |
| 15 | p-late | late joiner on a phone: make a quick character and roll initiative | phone | creator length before the first roll | joining an existing table's tracker |
| 16 | p-lightning | a fast turn using only lightning rolls | phone | mat never used, which is a mat-share low bound | |
| 17 | dm-setup | build an encounter: 4 goblins + boss from the SRD pack | desktop, phone | tracker form, monster search, group add | |
| 18 | dm-init | everyone rolls initiative, sort, start round 1 | desktop | player rows versus NPC rows; Next wraps | |
| 19 | dm-3rounds | run three rounds (Next, monster attacks, HP) | desktop, phone | Log pane scroll as the log grows under the tracker | |
| 20 | dm-mattack | monster attacks a character: Target versus AC, then damage | desktop | Target menu, then Apply menu: two pickers | |
| 21 | dm-damage | apply damage to two goblins from one Fireball | desktop | Apply picks one target only | multi-target Apply |
| 22 | dm-cond | add Prone and half cover; check the hit with cover | desktop | chip overflow (first three shown) | |
| 23 | dm-secret | secret Perception roll for a player | phone | Secret switch resets itself; check it was hidden | |
| 24 | dm-clear | end the encounter: clear the tracker, keep the log | desktop | Clear in tracker versus Clear in log (destructive mix-up) | |
| 25 | dm-concentrate | a caster takes damage and rolls a concentration save | desktop + phone | DM must tell the player; no prompt | concentration check prompt |
| 26 | mix-table | one round with DM desktop + 2 phones (three blobs, merged churn) | 3 devices | handoffs between devices | cross-device tracker (game_table) |

## 6. Audit method and output

1. **Record once.** For each scenario, the owner or an agent plays it on the desktop build with `?rec` from the fixture, trims the trail, and saves it as the scenario's steps. This is the only token-heavy step, and it is done once.
2. **Play on both viewports.** `node scripts/replay.mjs --scenarios docs/scenarios --vp 390x844,1280x800 --shots` runs every scenario strictly and writes `docs/audit/<date>/churn.json` and one screenshot at each obscured event and each panel switch.
3. **Churn table.** One row per scenario and viewport: taps/roll, non-roll taps, room switches, panel switches, scrolls (count and px), obscured events (with the coverer), mat share and weak targets. Phone and desktop sit side by side, and the worst 25% of cells are highlighted.
4. **Crowding review.** For each scenario, at the step where each control is first used, the runner lists the controls that are **on screen** (hit-testable), **one tap away** (behind one panel switch) or **further**. A control used in at least half of the scenarios and further than one tap away is a candidate to promote. A control on screen in every frame but used in no more than two scenarios is a candidate to demote into the drawer or a fold. The physical mat is never demoted: any proposal that lowers mat share in a roll scenario is rejected by rule.
5. **Ranked proposals.** Each proposal names the scenarios it helps, the predicted metric change (rerun the scenario with the change to confirm) and its size. The ranking is churn saved × number of scenarios ÷ size. At most 10 proposals per audit.
6. **Owner review.** The integrator publishes the churn table, crowding lists and proposals as one artifact and links it from the work board artifact's **Review** tab. Each proposal becomes a card in Needs Review. The owner's "PD-x ok" or a resolved thread moves it to Review Complete as usual.

**Agent playtests.**
- *Seeding.* A playtest starts from a fixture blob (`?replay` sandbox loaded by `pw.mjs open`), so round setup, which was about half of each playtest's tokens, is skipped.
- *Recording.* Agents run with `?rec`, so their sessions come back as blobs. Any finding has a replayable repro, and its churn numbers are measured rather than reported by the agent.

## 7. Build order

| Step | What | Size |
|---|---|---|
| 1 | `captureSnapshot()` + `applyUi()` (deep-links refactor) + `fmt`/build sha + anonymizer; Help > Debug with Copy, the anonymize toggle and the local remap table | M (1 day) |
| 2 | `src/replay.js` recorder: lazy load, `?rec`, ring buffer, target grammar, `data-key` on tracker/log/sheet rows, weak-target list | M |
| 3 | Dice `__pd.rigFaces()` + roll steps + `expect` signatures; sandbox `?replay` storage prefix; paste to load | M |
| 4 | `scripts/replay.mjs` runner with real input, strict/lenient, metrics, shots; Playwright spec over `tests/replay/` | M |
| 5 | Report a bug sheet + `bug.yml` field; three fixtures; record scenarios 1, 5, 17, 19, 20 (**first slice: steps 1-5 with these five scenarios**) | S-M |
| 6 | The remaining 21 scenarios, first audit on 390 px + desktop, proposals artifact | L (mostly recording) |

**Minimal first slice** (steps 1-5): a bug blob that jumps to an exact state, a recorder and runner that replay five scenarios on both viewports with a churn table, and one regression spec. That is enough to judge the approach before recording the rest.

**Risks.**
- *Target drift.* Labels change with copy edits and break scripts. Mitigation: prefer ids and `data-key`; strict failures name the step; re-recording a scenario is cheap.
- *Rig fidelity.* Turning a settled die may leave it leaning on another die. Mitigation: set out rigged dice with the place path's spacing, and treat a lean after rigging as a runner error, not a game event.
- *Anonymizer misses.* A name in free text in another spelling, or a nickname, gets through. The privacy note says so; anonymizing is best-effort, not a guarantee.
- *Blob size.* Bags with many designs exceed the issue limit. The download fallback covers it. Designs could also be dropped from bug blobs when unrelated, but not by default.
- *Deep-link timing.* `applyUi` inherits the retry loop. Mitigation: wait for `window.__ready` and replace the timers with an explicit `uiSettled()` check.

## Open questions for the owner

1. Do secret log rows and the game hold go into bug blobs, as recommended (the whole bag), or are secret rows dropped?
2. Should anonymize also replace free text it cannot map (notes, backstory) with "[text]", at the cost of losing context for note bugs?
3. Is a step trail that is off by default acceptable for real users' bug reports (most reports will be snapshot-only), or should a small always-on trail of the last 50 steps be allowed?
4. Who records the 26 scenario scripts: the owner by hand (best realism) or a Sonnet agent from the one-line goals (cheaper; the owner spot-checks)?
5. Is the sandbox opening in a new tab right for "Load in a sandbox" on phones (inside the artifact viewer a new tab may not open), or should it replace the page with an Exit banner?
