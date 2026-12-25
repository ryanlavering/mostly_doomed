---
id: MD-59
title: 'Orders for the party in auto: target, exit, pin, stand, flee'
status: Done
assignee: []
created_date: '2026-12-25T07:29:00Z'
updated_date: '2026-12-25T07:40:00Z'
labels: []
dependencies: []
ordinal: 59000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-24: 'Tools in auto: Give the party generalized directions: Target this enemy. Aim for this exit. Flee. Stand. Explore over here (drop pin). The directions would influence the goal of the bots.'

Plan. Public state g.orders {foe, go: {x,y,dir?}, will: stand|flee}, op g/order (the DM's device, or whoever plays a character; not an Undo step), one of each kind, a tap on it again takes it back.
- Target: tap a foe while bots play, 'Target'. Bots who can reach or shoot it choose it first and walk towards it; one who cannot attacks what is near. Ends when it is down or gone.
- Exit: tap a known way out between fights, 'Leave this way'. The party goes there next instead of a way by chance, and no longer waits for quiet rounds.
- Pin: tap a square between fights, 'Explore here'. The walkers go there and look about; the pin goes when somebody arrives or nobody can.
- Stand / Flee: in a fight, in the bar under the map. Stand: nobody breaks away and the flight vote is not asked. Flee: the flight starts at once (MD-53).
Shown to everybody: a mark on the map (ring, pin, arrow) and one log line. Never reveals a hidden thing: only seen squares, ways and foes can be named. Influence, not control: healing a dying friend still comes first.

Alignment (owner, 2026-12-24: "maybe chaos characters don't always listen and go their own way"): each character decides once per order, not every turn, whether to heed it. Lawful always, neutral 9 in 10, chaotic 2 in 3 (first guess, to be tuned). Who does not goes on as before, and the log says so once ("Vex has other ideas"). Flee: whoever does not heed it still goes once the others are leaving, so nobody is lost to a whim. House rule: always listen / by alignment (default). Rule-set question: the alignment is read through src/rulesets/, as nerve.js does.
<!-- SECTION:DESCRIPTION:END -->
