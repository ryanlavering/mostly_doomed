# What you need to start (MD-23, and the wording of MD-22)

Owner, 2026-12-18: "D&D setup needs gentler guidance on the minimum to start: a table, a DM and players. One or more maps are optional but recommended. Show this as a short checklist on the setup path so new groups are not overwhelmed."

## The list

In a game **with friends**, for the DM, until the first scene is started: one card "To start you need", four rows, each ticked by itself from the state of the table, never by hand:

1. **A table** — ticked: it is open.
2. **A DM** — "You", or who it is.
3. **Players** — "Nobody yet" with an Invite button; then their names. Ticked with one other member, or with one character in the party.
4. **A map** — "Optional, but it helps", with Roll a scene. Never holds anything up.

Under it, once 1 to 3 are ticked: "That is all. You can start." The first row not ticked is the one that stands out, and its button is the only gold one. The card folds to one line ("To start: 3 of 3") and can be put away for good on this device; it comes back from the menu's help, if there is one. It is not a step: whoever knows the way never has to touch it.

A player sees, in place of an empty screen, what they need: a character, then "Waiting for the DM to set the scene". *Just me* needs none of this: no card.

## What is said about connections

In New game → With friends and in Join, one line: "Your devices talk to each other directly." with "What others can see" unfolding on the same screen, in plain words (the words themselves are in `src/table/connsay.js`):

- Everyone at your table, and anyone you send an invite to, can see your internet address, as in any direct call.
- Public meeting points on the internet help the devices find each other. They see internet addresses and times, not the game.
- To open the direct line, your device also asks Google and Cloudflare what its internet address is.
- Your characters and the game are kept on the devices at the table, and go only between them. There is no account and no server of ours.
- Some networks (offices, some phone networks) do not allow direct connections. If nobody can connect, try another Wi-Fi or a hotspot.

Every sentence must be true of `lib/game_table` as it is; check it there before writing it. Checked 2026-12-25 against the vendored Trystero 0.27.0: the meeting points are public Nostr relays and get only scrambled connection offers (every room has a password); the address servers are stun.l.google.com (and 1, 2) and stun.cloudflare.com; there is no TURN server; the game goes over WebRTC, which is encrypted. Corrected from the first draft: an address is seen by anyone with an open invite, before being let in; Google and Cloudflare were not named; characters are sent to the others at the table, so they do not stay on "your" device only.

An own meeting point and an own relay (TURN) need a server of the owner's and are not part of this.

## As built (MD-23)

- `src/table/tostart.js` (pure) works out the card and the player's words; `src/table/tostartpane.js` draws it. Nothing of it is an op; folded, put away and "a scene was started" are this device's own notes.
- Where: over the party in New game's step 2; on the home screen in place of the empty map; with a map built by hand and no scene yet, one line over the buttons that unfolds.
- "Started" is an encounter, or what one leaves behind (the clock of a rolled scene, a fight counted, XP owed).
- There is no help in the menu, so a card that was put away comes back by an entry "What you need to start", shown only then.
- The other two lists stay what they are. "Set the scene" (turns sheet, once there is a map) is about what stands on the map, and this card is about whether the group can begin; the card is not drawn in that sheet, so the two are never side by side. The live checklist of dm-checklist.md is about what follows from an event and has nothing in common with it. The home screen's old setup buttons stay, without their highlight while the card is open: its row has the one gold button.
