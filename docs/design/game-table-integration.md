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
