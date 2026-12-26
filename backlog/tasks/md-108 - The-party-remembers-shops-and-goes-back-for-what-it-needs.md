---
id: MD-108
title: 'The party remembers shops and goes back for what it needs'
status: To Do
assignee: []
created_date: '2026-12-26T14:00:00Z'
labels:
  - feature
  - later
dependencies:
  - MD-102
  - MD-32
ordinal: 108000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "Do the bo[t]s know how to go back to a merchant to buy more torches (or other gear) if they run out? File for later. Remember closest shop for each item seen."
<!-- SECTION:DESCRIPTION:END -->

## As it is

- Bots deal with a trader only when the party happens to come to a stop (`src/table/shopbots.js`, `src/rulesets/5e/shopping.js`). They never go back to one on purpose.
- Torches do not run out: lighting one costs no item (MD-102), so nobody needs to buy any yet.

## Idea

1. Owner, 2026-12-26: "In doomed difficulty: torches run out and must be replenished at merchants at cost. Other modes they can be free or infinite." So: on Doomed each torch lit is one spent, and more are bought from merchants for coins; on every other difficulty light stays free, as now. A house rule can set it either way: by the difficulty (the default), always counted, never counted.
   - To settle when it is built: how many torches a new party starts with on Doomed; a merchant always has some; bots buy torches before better gear when they are low; what a party without torches, coins or a light spell does (darkvision leads, or they go on in the dark); the difficulty can be changed between scenes, so the count is kept and simply not spent on the easier ones.
2. The world map (`src/map/world.js`) keeps for each place the wares the party has seen there. Only what they have seen: public, and it must never tell of shops they have not visited.
3. For each item: the closest known shop that had it, by the number of places on the way. Shown on the world map ("Torches: the merchant, 2 places back").
4. In Full auto: when somebody needs a thing, has the coins, and a known shop is near enough, the party's next way out leads there. Not in a fight, not in the middle of a story's last scenes. In the other modes it is offered as a choice.
5. The way back goes through known places, which may have new monsters in them, so a far shop is a real decision.
