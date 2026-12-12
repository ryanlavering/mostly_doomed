# Game table integration (v5.0)

Status: draft, 2026-12-12. Milestone v5.0, epic card see backlog (label `game-table`).

## Goal
Several people at a physical table link their own devices (phones, tablets, desktop) so Pretty Dice rolls, character sheets and game state are shared. No central server of ours. Anyone can join or drop at any time and the table stays consistent. DM vs player is a role anyone can hold and hand over.

## What exists: the game_table spike (separate repo)
- Repo `ryanlavering/game_table` (local `~/code/game_table`), live at https://ryanlavering.github.io/game_table/. Stand-in game: everyone rolls one d6, highest wins, ties roll off. Owner tested on real devices 2026-12-12: works well.
- Transport: Trystero 0.27 (Nostr strategy). Peers meet through public Nostr relays, then talk directly over encrypted WebRTC. STUN: Google and Cloudflare defaults. No TURN.
- Invite: the QR code / link / text holds only a lobby secret + inviter peer id + app id. The joiner pings the inviter, who sees "X wants to join. Confirm?". Only after Confirm does the table room id + password travel (direct channel). Any member can invite; that member gets the prompt.
- State: every device keeps the full op log. Op = `{a: author userId, s: per-author seq, l: lamport, k: kind, d: data}`. State is a pure fold over ops sorted by (lamport, author, seq), so same ops give same state in any arrival order. Anti-entropy on every peer connect (exchange version vectors, send what is missing). Persisted in localStorage; reload resumes.
- Roles are data: `host` in state; `handoff` op; host leaving passes to the next member; only host can `close`.
- Game seam: `{id, init(), reduce(g, op, ctx), onLeave(g, uid, ctx)}`. Table ops with kind `g/*` are routed to it. UI seam: `mountTable({root, appId, game, renderGame})`.
- Files: `src/table.js` (core, no DOM), `src/reducer.js`, `src/net.js` (only Trystero-aware file), `src/ui.js`, `src/qr.js`, `vendor/table-vendor.js` (committed bundle of trystero + jsqr + qrcode-generator, 300 kB). Tests: reducer unit, QR round trip, 3-browser e2e.

## Third parties involved (disclose in the UI help text)
- Web host (GitHub Pages): serves the page only.
- Nostr relays (public list in Trystero): introductions; they see IPs and timing, not content (signaling is encrypted with the room password).
- STUN (Google, Cloudflare): see the asking device's IP. No table data.
- No TURN: strict NATs / some cellular networks cannot connect. A later own relay (Cloudflare Worker + Durable Object suggested) and TURN credentials are options, owner 2026-12-12: leave as is for now.

## Constraints that shape the integration
- Artifact builds cannot do WebRTC, WebSocket or camera (sandbox CSP). The table is available only in hosted (Pages) and local builds; hide it in artifact and offline single-file builds, with a note. Check scripts/build-static.py inlining.
- Camera needs a secure context: HTTPS or localhost. :8123 over a LAN IP will not scan.
- Two tabs in one browser profile are the same player (shared identity). Use separate devices or private windows for testing.
- Dice physics is local and non-deterministic across devices. Share outcomes (the settled values and the roll record), not simulation frames.

## Open design questions
1. Roll provenance: roller's device decides the result and writes it into an op (honor system) vs commit-reveal. Start honor system.
2. Hidden info (DM secrets, hands in card games): every device holds the whole log, so hiding needs per-recipient encryption or a "private" op class that is not broadcast. See `games-hidden-info.md`.
3. Permissions: who may edit a character sheet (owner and DM), who may start rolls or close the table. Enforced in the reducer, so a modified client cannot cheat but can still read everything.
4. Op signing: ops forwarded by other peers are trusted today. Trystero identities could sign ops.
5. Log growth and compaction: periodic snapshot ops, schema versioning and migration for ops over time.
6. Which pretty_dice state is shared: roll log, roll mat results, sets/bags (or only references), character sheets, game state for the registry games.

## Test plan
- Port the Playwright 3-profile e2e (needs public relays; CI should use a local test relay or be tagged `@slow`/optional).
- Real-device matrix before release: iPhone, iPad, Android phone, desktop with no camera (paste path), cellular vs Wi-Fi.

## Large-screen mode (owner request 2026-12-12)
A "large screen" view of the table (TV / big monitor / desktop; assumed to be one member's device acting as the table display, phones stay personal controllers. Open question: can several devices run it?). The mat shows a rolling tray per player, spaced around the table, with a common playfield in the middle (player models, enemy models, a movement grid, terrain, added over time).

Two layouts:
- **Sparse**: each player's tray is a separate area, separate from the others and from the common middle. Rolls never leave their tray. Trays are independent physics worlds, so this is the easy one.
- **Dense**: one common area. Each roll starts from its player's side of the table and may spill over the common area under normal physics. Anything a roll knocks over (models, terrain, other dice) is picked up, righted and set back down as before, the same way bumped dice are handled on a reroll today.

Key design point: shared physics. Pretty Dice's physics is its own, stepped at fixed 1/60 s with a seeded RNG (`mulberry32`, see `docs/design/testing.md`). A roll can therefore be an op carrying `{seed, throw params, start side}` and every device (and the large screen) replays it, instead of streaming frames. Risks to settle with a spike: bit-identical results across engines/devices (Math.* functions can differ; float order must match), and Dense mode where two rolls overlap in time (needs a deterministic ordering, e.g. roll ops processed in op-log order at fixed sim ticks, or a turn rule: one roll at a time). Result values are still written into the op log by the roller (honor system) so a replay mismatch cannot corrupt state: replay is for display, the op is the truth.
The knocked-over reset in Dense mode needs each placed object to have a home position and facing, recorded in shared state, to be restored after the roll settles.

## Tap for info (owner request 2026-12-12)
Tapping anything on the table (a die, a tray, a player or enemy model, terrain, a grid cell) opens a sidebar with its info and a link to the relevant stats page (character sheet, enemy stat block, die design, set/bag entry). Points to settle: picking by raycast with touch and mouse (and on the large screen, where a TV has no touch: use a cursor or the controller phone); the sidebar is a local view, so selection does not need syncing, though an optional shared "ping/highlight" would help at a table; what a viewer may see follows the permission and hidden-information rules (PD-264, PD-265), e.g. enemy stats DM-only; on phones the sidebar becomes a bottom sheet. Every placed object needs a `kind` and an id that maps to its info page.

## Zoom to a tray or the middle (owner request 2026-12-12)
Any player's tray area, or the common middle, can be zoomed to: the camera frames that region (animated), and a way back to the whole-table view. Applies to both Sparse and Dense (in Dense the regions are zones of the one common area). Entry points: tap or double-tap a tray/the middle, a list or minimap of regions, and "my tray" / "whole table" shortcuts; the tap-for-info sidebar (PD-277) offers "zoom here" for a tray. The view is local per device (not synced), with an optional "follow the roller" mode that auto-zooms to whoever is rolling. On a phone the same control frames the roller's own tray.
