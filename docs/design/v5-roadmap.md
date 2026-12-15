# Pretty Dice v5 roadmap: from dice bag to a table (draft 1, 2026-12-15)

Owner direction, 2026-12-15: a larger v5 rollout aimed at a fair comparison with D&D Beyond. First a complete basic sheet, then a networked table with character tokens, then minis and a map with movement, then heavy encounter testing. Possible stretch: bring-your-own LLM so a model can run (or play in) an encounter.

This document is the plan and the open decisions. It is a draft: every "decision" below needs an owner answer before that phase starts. Claims about D&D Beyond are from general knowledge and must be checked against the live product before anyone treats the comparison table as fact.

## 0. Where we start

Built on `spike/characters` (CI green at c529849; the pane, look-ups and death saves are done):

| Area | State |
|---|---|
| Sheet | 5e SRD sheet in the side pane: abilities, saves, skills, HP, AC (typed by hand), speed, slots, rests, hit dice, conditions, items with uses, level-up and ASI, backstory generator, death saves |
| Rules engine | `src/traits.js` is a small pipeline of hand-coded traits (Lucky, Rage, Alert, Jack of All Trades, Feral Instinct and a few more). Class, species and background rules are **not data**; the SRD pack has 0 classes, species, backgrounds or features |
| Pack data (SRD 5.1) | 307 monsters (HP, AC, up to 12 attacks only), 314 spells, 36 weapons, 13 armor, 104 gear, 233 magic items, 15 conditions. Costs are strings. Built by `scripts/packs/make-srd51-pack.py` from the SRD PDF text |
| Armor and AC | Armor is an item with a note. **AC is a typed number.** Nothing computes it |
| Economy | None |
| Notation | Sheet rows use stat names (`d20+dex+prof`). Sets and the dock take plain numbers only |
| DM | Initiative tracker, monster groups, HP/AC/conditions/cover, Target and Apply, secret rolls, presets, look-ups with actions |
| Network | `~/code/game_table` spike: serverless (Trystero over public Nostr relays), op-log, pure reducer, host handoff, QR invite. Works on real devices. Not in this app. Artifacts cannot run it (the sandbox blocks WebRTC, WebSocket and camera) |
| Models | The app already loads .glb, .gltf, .obj and .stl (custom dice shapes) |
| Test net | ~1,190 Playwright specs, golden screens, 25+ recorded scenarios with churn metrics, agent playtests (budget ~400k tokens each) |

**Recommendation: merge the current branch as v4.4 first** (pane, look-ups, death saves). It is complete, tested and CI-green, and v5 work should not sit on top of an unmerged 35k-line spike. v5 then branches from main.

## 1. Phases at a glance

| Phase | Name | Outcome | Size |
|---|---|---|---|
| v5.0 | Sheet | A character built from SRD class, species and background data, with rules that change rolls and stats, equipment-driven AC, and money | XL |
| v5.1 | Table | Players and DM on separate devices in one session, with character tokens | L |
| v5.2 | Map | Terrain, minis, movement with measurement and path finding, opportunity attacks, area templates | XL |
| v5.3 | Polish | Encounter test matrix, friction fixed after each scenario until the matrix stops producing findings | M, open ended |
| v5.x | Autopilot | An LLM seat (DM or player) driven through the same validated action API | M, can start a spike early |

Sizes are relative: L is about a quarter of XL's work. I would not turn them into dates before the v5.0 data work is scoped, because the class-feature schema is the biggest unknown.

Each phase ends with: the full suite green, a replay-scenario audit (taps per roll, panel switches, stage px) against the previous phase, an artifact or hosted build for owner review, and a short "what we left out" list. The model split from the usage rules applies: Opus for each phase's design doc, Sonnet for the build.

## 2. v5.0 Sheet (the D&D Beyond comparison)

### 2.1 What "complete basic sheet" means

A player can build and run a level 1 to 20 character from SRD content without typing a rule by hand. Done means a **parity checklist** passes (section 2.7), not a feature count.

### 2.2 Rules as data

Replace hand-coded traits with a **feature table** that classes, species, backgrounds, subclasses and feats all feed. Each feature declares effects from a closed vocabulary, so the sheet, the roll pipeline and the tests share one source:

- stat and skill: ability bonus, proficiency, expertise, half-proficiency, save proficiency, bonus to a named roll tag
- roll: advantage or disadvantage under a condition (tagged), reroll, minimum roll, extra dice (Sneak Attack, Rage damage), crit rules
- defense: AC formula (unarmored defense, Mage Armor), resistance, immunity, vulnerability, speed and movement modes, senses
- resources: a named pool with max (a formula of level or ability), recharge (short, long, dawn), spend actions (Rage, Ki, Channel Divinity, Bardic Inspiration, Wild Shape, Sorcery Points, Second Wind, Action Surge)
- spells: spellcasting ability, known or prepared count formula, list source, always-prepared spells, ritual casting
- gated by: level, class, subclass, a toggle the player sets (Rage on), equipment worn

Everything else on a feature (name, description text) is advisory. If a feature does not fit the vocabulary, it ships as text plus a note, never as ad-hoc code. The vocabulary grows deliberately.

The existing traits become the first entries. `docs/design/sheet-resources-and-cover.md` already designs slots, rests and cover; resources generalize it.

### 2.3 Content

- **Source**: SRD 5.1 is CC-BY 4.0 and the 2024 SRD 5.2 is also CC-BY 4.0 (check the licence text and attribution requirements before shipping either; the existing Packs panel already shows licence and attribution). SRD 5.1 has the 12 classes with one subclass each, 9 races with sub-races, and a single background (Acolyte). The 2024 SRD has the 12 classes, 9 species and 4 backgrounds. Whichever is chosen, **only SRD content ships built in**.
- **Extraction**: extend the SRD pack builder to produce classes (level table: features, proficiency bonus, slots), species, backgrounds and feature entries. This is the biggest data job and needs per-class hand review.
- **Bring your own data**: extend the pack format with the same sections so an owner of other books can enter their own content (the pack system already supports user packs marked non-redistributable). Nothing from non-SRD books ships.
- **Monsters, schema v2**: today only HP, AC and attacks survive. Add traits, multiattack, actions, reactions, legendary and lair actions, saves, skills, senses, resistances and immunities, spellcasting. Needed for the DM look-up, for opportunity attacks in v5.2 and for an LLM DM in v5.x.

### 2.4 Equipment and AC

- **Armor and weapon tables** drive derived stats: armor sets base AC and a Dex cap, a shield adds, unarmored formulas apply, strength requirements and stealth disadvantage show as advisories. Weapons carry properties (finesse, light, heavy, thrown, versatile, reach, ammunition, loading); attack bonus uses proficiency only if the class or species grants it.
- AC stays overridable (a typed AC wins, shown as "set by hand"), so nothing regresses for existing characters.
- Attunement (3 slots) and magic-item charges reuse the existing item `usesMax` and `recharge` fields.
- **Decision**: do we model carrying capacity? D&D Beyond does, and it is cheap once item weights exist (weights are in the pack).

### 2.5 Economy

- A purse in cp, sp, ep, gp, pp; the store of truth is integer copper. Change-making rule: exchange rates fixed by SRD (1 gp = 10 sp = 100 cp, ep = 5 sp, pp = 10 gp), with "make change" on spend and a manual convert.
- Costs in the pack are strings ("15 gp"): parse them to copper at pack build time, and fail the build on any unparsed cost.
- Store chart view: browse weapons, armor, gear, tools, mounts and trade goods with costs; buy and sell (sell at half is a table option); every purchase writes to the character log, with Undo.
- Party purse (shared) belongs to the session design in `docs/design/sessions-and-table-state.md`. Magic items have no SRD prices; the DM sets a price on the line.

### 2.6 Notation gaps

Known gap: sets and the dock take plain numbers, not stat names. Close it so a set or dock roll can use `+dex`, `+prof`, `+level` for the active character, with a clear error when no character is active. Audit the remaining gaps while building the feature table (damage types per term, crit doubling, per-hit riders, `kh/kl`). Output: a gap list in this doc's follow-up before v5.0 starts.

### 2.7 Comparison checklist (verify against D&D Beyond before use)

| Area | D&D Beyond (from memory) | Us today | v5.0 target |
|---|---|---|---|
| Guided builder (class, species, background) | yes | quick creator, hand-fill | yes, from SRD data |
| Level-up with features | yes | HP and ASI only | features applied |
| Derived stats from rules | yes | partial (traits) | yes |
| Armor sets AC | yes | no | yes |
| Spells: known, prepared, book, concentration | yes | spells as items | yes |
| Class resources | yes | no | yes |
| Inventory, coins, weight, attunement | yes | items with uses | yes |
| Digital dice | yes | physical 3D dice (our edge) | keep |
| Sheet tabs: actions, spells, equipment, features, description, notes | yes | sheet, items, log, notes | actions, spells, equipment, features |
| Sharing a campaign | yes | per device only | v5.1 |
| Maps and tokens | separate product | none | v5.2 |
| Official non-SRD content | licensed | not possible | bring your own data |
| Homebrew | yes | pack and item forms | feature editor (stretch) |

### 2.8 Out of v5.0 (state it now)

Multiclassing (proposal: v5.1 or later), feats beyond the SRD set, PDF or D&D Beyond import, non-5e systems, character art uploads.

### 2.9 Test strategy

- Rules oracle: for each of the 12 classes, levels 1, 5, 11 and 20, assert proficiency bonus, slots, resource maxima, feature list and saves from the SRD tables. The build fails if a class table disagrees with the data.
- AC and attack bonus golden table: armor × shield × Dex × class, weapon × proficiency.
- Economy: every pack cost parses; a purse property test (spend then refund returns the same copper; exchange never creates coin).
- Scenario audit: recorded builds of one character per class with the churn metrics. Gate: building a level 5 character takes no more taps than the quick creator does now plus the new choices.

## 3. v5.1 Table (networked play and tokens)

**Goal**: one session across devices: DM and players each on their own device, with character tokens that exist before any map does (a token is a character's face in the tracker, the table and the look-up).

- **Transport**: integrate `game_table` (Trystero over public Nostr relays, op-log, reducer, QR invite, host handoff) as the session layer. Its seams are ready: a game module (`init`, `reduce`, `onLeave`) and `mountTable` for UI.
- **Hosting**: the transport cannot run in an artifact. The networked build is the hosted page (the game_table Pages deployment shows the route); the artifact stays the single-device build. Decision needed on how the two are distributed.
- **Ops**: rolls, sheet-change events (HP, slots, conditions, resource spends), tracker changes, look-up targets, tokens. Raw sheets stay on their owner's device; the DM sees a **party view** (name, HP, AC, conditions, a few chosen fields) rather than the whole sheet.
- **Privacy**: secret rolls stay secret (`docs/design/games-hidden-info.md`); DM notes never replicate to players; a player can only edit their own character; the DM can adjust any row. Ops are unsigned in the spike, so a malicious player can forge ops. Fine for friendly tables, documented, with signing as a later option.
- **Tokens**: a token is a flat disc or standee with portrait, initial or the character's die design colours; monsters default to a colour and number. Bring your own mini: upload an image for flat tokens; later upload a .glb for 3D (reuses the model loader the dice already use, with size and triangle caps and an unsafe-file refusal).
- **Reliability**: no TURN (strict NATs fail). Plan to run our own relay and a TURN fallback only if real-device testing shows it matters (the spike notes a Cloudflare Worker with a Durable Object as the route).
- **Testing**: reducer property tests (any interleaving converges), two-browser Playwright sessions against a local relay, and a recorded "player joins mid-encounter" scenario.

## 4. v5.2 Map (minis, terrain, movement)

- **Decision first**: map rendering. Option A: a flat map plane in the existing three.js scene with 3D minis, so dice can roll across the map (best fit, tied to the camera and Lite-mode constraints). Option B: a separate 2D canvas map beside the dice mat (cheaper, safer on phones). Recommendation: a 1-week spike of A on a phone before deciding; if frame rate fails on the test phones, B.
- **Terrain**: grid (square first, hex later), walls, doors, difficult terrain, cover, elevation as a number, background image import. Fog and line of sight in a later slice, since LoS also drives cover.
- **Positioning and movement**: each token has a position, size category and speed budget per turn. Moving shows live distance (5-5-5 or 5-10-5 diagonals, an option), spends the budget, and tracks the dash action.
- **Path finding**: A* on the grid with terrain costs, walls, creature collision (allies pass through, enemies block), size footprints. "Move to here" for the DM; players drag their own mini ("move your own mini" mode, with the DM able to take over or undo).
- **Opportunity attacks**: leaving a threatened square without Disengage raises a prompt for the DM: "Goblin 2 can attack Thorn (reach 5 ft)". Accept rolls the monster's attack through the existing Target and Apply flow. This needs monster schema v2 (reach, reactions).
- **Templates and range**: cones, spheres, lines and cubes for spells; selecting targets feeds save rolls (Burning Hands: list creatures in the cone, roll each save, apply half or full damage with one Undo).
- **Persistence**: map state belongs to the session record and replicates as ops. Replay and audit need map steps (the recorder understands drags).
- **Risks**: touch drag precision on phones, heavy scenes in Lite mode, and the large surface for rules edge cases (reach, cover, flanking is an optional rule and stays off).

## 5. v5.3 Polish: the encounter test matrix

Run recorded scenarios (player and DM, phone and desktop, then networked), measure churn, fix the friction, and re-run. The stopping rule needs to be written down so it can end:

- **Matrix**: role (player, DM) × device (phone, tablet, desktop) × encounter (single melee, ranged and caster mix, ambush, boss with legendary actions, swarm of 8+ with groups, social scene with checks only, rest and shop between fights, death-save scene, a mid-session join, a reconnect) × rules edge (concentration, grappled, prone, cover, opportunity attack, area spell with mixed saves, two-weapon fighting, reaction timing).
- **Per scenario**: record, replay at 390x844 and 1280x800, review the screenshots, file findings with a severity, fix, re-record.
- **Stop rule**: three consecutive scenarios with no new finding above "nit", every matrix cell covered at least once, and churn at or below the phase targets. After that, a scripted fuzz pass (random legal action sequences against the reducer) for crashes and desyncs.
- The agent-playtest budget guidance still applies: about 400k tokens per playtest, with a check-in at 75k.

## 6. v5.x Autopilot (LLM seats)

I read "MGP" as **MCP** (Model Context Protocol). Please confirm.

- **Idea**: a seat is a table member whose actions come from a model. The model never touches state directly. It calls a small **action API** (the same validated ops the UI uses): `look_up`, `roll`, `move`, `apply_damage`, `cast`, `advance_turn`, `note`, `speak`. Anything the reducer rejects returns an error to the model. A **DM seat** gets the DM view; a **player seat** gets only that character's sheet and the public table. Dice stay physical: the model asks for a roll and the app rolls.
- **Where it runs**: an outbound call cannot run inside the artifact sandbox. In the hosted build it can call a user-supplied endpoint: the Anthropic API directly from the browser with the user's own key (kept in local storage, never sent anywhere else), a local model (a local Ollama install exists on this machine), or a small local bridge exposing the action API as an MCP server so any MCP client can play.
- **Guardrails**: a per-turn token and cost cap, "confirm before apply" mode (the model proposes, the human accepts, with an auto mode later), a visible log of every model action, and a hard stop button.
- **Cheap early experiment (owner wants to try a Sonnet DM)**: before v5.1 exists, drive a **single-device** encounter through the existing `window.__pd` hooks and the replay machinery: a script gives Sonnet a compact state digest (tracker, monsters from schema v2, the party sheets) and the action API, and plays a recorded encounter while we watch. It needs only the action API and the monster schema work, so it can start once the v5.0 data exists, and it stays useful as the playtester for v5.3. This is the version I would try first.
- **Open risk**: model rules errors. Mitigation is the same as for humans: the app computes every number (to-hit, DCs, damage, save results); the model decides what happens and narrates.

## 7. Cross-cutting

- **Branches and release**: merge `spike/characters` as v4.4, branch `v5` from main, one integration branch per phase, tag per phase. Scope freeze rules from 4.x do not apply to v5, but each phase has its own "left out" list.
- **Performance**: the map phase is where Lite mode, phone GPU and canvas resize matter. Keep a frame-time budget test in CI.
- **Data licensing**: attribution page for every pack section, an `redistributable:false` rule for any user-entered non-SRD data, no scraped content.
- **Accessibility and phone targets**: dense rows are about 34 px today; phase reviews check 44 px touch targets on a real phone, which has not happened for the pane yet.
- **Docs**: the guide gets one chapter per phase; Help and the hint line update with each.

## 8. Decisions needed before v5.0 starts

1. Rules edition: SRD 5.1 (2014 rules) or the 2024 SRD 5.2, or both selectable? This changes the class tables, backgrounds and species data.
2. Multiclassing in v5.0, v5.1, or later?
3. Carrying capacity and weight: model it?
4. Merge the current branch as v4.4 first (recommended)?
5. Hosting: the networked build cannot be an artifact. Hosted page on GitHub Pages, as the game_table spike does, or something else?
6. Confirm "MGP" means MCP, and whether bring-your-own-key from the browser is acceptable for a first autopilot.
7. Map rendering (3D plane or 2D canvas) after a phone spike.
8. How far should the D&D Beyond comparison go? Parity for rolling and sheet data, or also the builder UX?

## 9. First moves, if you say go

1. Merge as v4.4 after your phone check, and finish the pane UX audit now running.
2. Write the v5.0 design doc (feature vocabulary, pack schema v2 for classes, species and monsters, AC derivation) and the notation gap list. Opus session recommended for this one.
3. Spike the SRD class extraction for two classes (a martial and a caster) to size the data job before committing to the full 12.
4. In parallel, the phone-GPU spike for the map plane, since it can veto an option early.
