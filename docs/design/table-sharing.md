# Table sharing: seeing each other's rolls without replacing the table talk

Status: idea, from the characters spike playtests (2026-12-11). Not built. Owner direction: help players see what happened without eliminating the conversation; keep it simple; same-LAN first.

## What to share
Small, append-only events, not whole state:
- **Roll event** (about 120 bytes): author, label (for example "Athletics · Thorn"), notation, the dice faces, total, trait notes, timestamp, id (`author:seq`).
- **Public card** (about 150 bytes, last write wins by version): name, class and level, AC, HP (exact or a bracket the owner chooses), passive Perception, conditions. Full sheets stay private.
- Rolls marked hidden (DM) are simply not published.

## Full state, diff or tail
Use the **tail of the log**, which is a diff in disguise. Events have ids, so an import skips what it already has. A sync message is "everything after seq N for each author" (or just the last 20 events when the receiver's position is unknown) plus the public cards. Full state is never needed and would leak private sheets. The same envelope works for every transport below.

## Transports, from least to most infrastructure
1. **Share link / paste** (a day): Share copies a link `https://app/#t=<gzip+base64url envelope>`. Paste it into any chat; opening it imports the events and shows them in a Table feed. Fragments never reach a server.
2. **QR** (a few days, one small encoder library): the same link as a QR code. Scanning with the phone's own camera opens the link, so the app needs no in-app scanner (the BarcodeDetector API needs https and does not exist on iOS Safari). Budget about 1 KB per code for reliable screen-to-camera scans: a public card or the last roll fits easily, a 20-event tail fits at a lower error-correction level, bigger tails use an animated multi-frame code. Best for in person.
3. **Same-LAN relay** (the quickest real networking): a ~50-line node script (or an endpoint in the existing `scripts/serve.mjs`) that serves the app and relays the envelope over Server-Sent Events or a WebSocket, keyed by a table code. One person runs it on a laptop; everyone opens `http://<laptop-ip>:<port>`. No accounts, no internet. Limits: someone needs node, and plain http is not a secure context.
4. **Serverless LAN with WebRTC**: peers exchange the connection offer and answer by QR or paste (two scans per pair), then talk directly over the LAN. No host machine, more setup per pair.
5. **Hosted relay** (a small worker with a room per table code) for remote play; the same envelope.

## Keeping the conversation
Show other players' rolls as a quiet **Table feed** and as ghost dice on the mat (the faces are in the event), never as an automatic announcement. Nothing is enforced: like a real table, trust and talk decide what counts. The playtest live viewer is the same idea and shows why it helps.

## Suggested order
Envelope plus public card plus Share link, then QR, then the LAN relay, then WebRTC or a hosted relay if remote play matters. The DM "party card" findings (PD-142.14.4.1.11) are the first use.

## "Open to LAN" from any session, the DM as host (owner question, 2026-12-11)
A web page cannot listen for connections, so a browser session cannot be a server by itself. Three ways to keep the convention that the DM's session is the table host:
1. **Helper that also serves the app (recommended first).** The DM starts a tiny node helper (`node table.mjs`, or the existing `scripts/serve.mjs` with a table endpoint). It serves the app over http and relays events, and the DM's app shows an **Open to LAN** switch that turns the table on, then shows the **table code**, the LAN URL (`http://<ip>:<port>/?table=CODE`) and a QR of that URL. Players scan or type the URL and enter the code. Because the page comes from the helper, the relay is same-origin: no mixed-content block, no CORS. When the app was not loaded from a helper, the switch explains the one-line command instead of failing. Any player could run the helper, but by convention the DM does.
2. **DM browser as the hub over WebRTC.** The DM's page is the hub of a star; each player joins with a code that carries a connection offer (about 1 to 2 KB compressed, so a QR or a paste) and sends an answer back the same way. No helper, but two exchanges per player, and a hub that closes its tab ends the table.
3. **Hosted relay** (later): the table code names a room on a small worker; the DM's session creates it. Works off the LAN.
The table code is a short random word group (for example `amber-otter-42`). It scopes the relay room and is the only thing players need beyond the URL; the DM can rotate it to drop a player. A hosted https page cannot reach an http LAN relay (mixed content), so the LAN mode must serve the app itself.
