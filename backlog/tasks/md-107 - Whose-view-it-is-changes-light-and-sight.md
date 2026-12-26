---
id: MD-107
title: 'Whose view it is changes light and sight'
status: Done
assignee: []
created_date: '2026-12-26T13:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 107000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "Lights and vision: changing view modes should modify how this is rendered. Dm view can see everything (dimly if dark/hidden) but better than the others. For dm, party torch and dark vision are less emphasized (it's like an overlay). Party looks good. If an individual party member is chosen, their viewpoint should be shown only. So the torchbearer would see darkness not night vision."
<!-- SECTION:DESCRIPTION:END -->

## Notes

- DM: unlit and hidden squares are a little darker only; torch light and darkvision lie over them faintly. In edit mode hidden squares stay as dark as before.
- Party: as it was.
- One character: light, darkvision and view of that one only, on lit maps too. What only the others see is nearly black (the map is still remembered). Monsters that one does not see are not drawn; companions, treasure and captives out of its sight are drawn faint. When that character is not on the map, the party's view.
- A player on a phone of their own gets the party's view, and keeps it (owner, 2026-12-26): "they get to see with the eyes of the whole [party], because a party in real life would be able to describe what they see to each other."

Test: `tests/light.spec.mjs`.

Owner, 2026-12-26: "Dark vision green is a little too intense. let a little more of the natural color through / add in a little midnight blue overtone (subtle)". Done in the party's and a character's view.

Owner, 2026-12-26: "make our night vision coloring less 'night vision effect' green, and instead replace that art direction with 'day for night'. Add a blue tint, darken and lower contrast a bit [...] blend the edge of that with torch light fade-out a tiny bit." Done: one blue layer (`NIGHT` in `src/map/mappane.js`), no green; the two outer squares of torchlight and the first square beyond run into each other. The DM's hint of darkvision is blue too.
