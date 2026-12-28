---
id: MD-138
title: 'Orders: go deep, go to the surface'
status: Done
assignee: []
created_date: '2026-12-27T20:50:00Z'
labels:
  - world
  - bots
dependencies: []
priority: high
ordinal: 138000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-27: "Orders should include "go deep" and "go to surface" options."

Design notes (followed):

- Two more entries in the Orders list between fights, under "Go on": "Go to the surface" and "Go deep". Unlike "leave north" they hold over many places, until taken back, reached, or replaced; the chip shows them all the time.
- To the surface: `upward()` in world.js at every step (MD-136), without the dice. Done, and said in the log, when the party stands on the surface. Not offered there.
- Deep: the mirror image: a known way down here, else back to the nearest place with one, else a new way that does not go up. MD-136's pull to the surface is off while it holds. It has no end of its own; at the bottom floor it is done.
- g.orders is cleared with the scene today (`at`: the map's name): this one must live on across places, so it is a field of its own (`go: {k: 'up' | 'down'}` kept by the reducer when the map changes). A new or changed op: flow.js, undo, snapshot and boundary tests.
- Comes before the story's goal? Suggested: yes, an order is an order; a shop errand waits; fleeing goes first.
- Everybody listens: one party cannot go two ways.
- With no way up or down known: they explore as now, and the chip says "looking for a way down".
- Only for whoever runs the table alone, as the other ways out.
<!-- SECTION:DESCRIPTION:END -->

Done 2026-12-27. `g.orders.head`; tests in table-orders, table-journey and world specs (MD-138). Found on the way: a way up that is seen but cannot be walked to would have drawn the party back for ever; such ways are remembered now.
