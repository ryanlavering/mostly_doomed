---
id: PD-455
title: 'Tokens walk their path, at a speed that fits a six-second turn'
status: Review Complete
assignee: []
created_date: '2026-12-23T09:30:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 757000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "I'd like to see movement smoother, as taking steps or dashing the token, instead of immediate warp. A "turn" in the game covers 6 seconds, so make actions feel like they relate to that by some proportion."

- A token moves along the squares it really took, with small steps; a dash is quicker per square and looks it.
- At normal bot speed a whole turn is about 6 s: a full 30 ft move about 3 s, an action about 2 s, the rest a breath. Fast is about half, slow about one and a half times. Short moves take their share.
- A bot or monster strikes only after it has arrived; badges and HP bars go with the token.
- Before it strikes a token shakes with rage, as if it shook its dice: building up while the dice are out, then a short lunge at the target as they land (owner, 2026-12-22: "A token shaking in rage (as it shakes its dice) before it strikes would be really cool.")
- Only the drawing takes time: the state changes at once, as before. Reduced motion, and a hidden tab, go straight to the end.
- A monster is never drawn on squares the party does not see.
<!-- SECTION:DESCRIPTION:END -->

Owner, 2026-12-23 (review page): the shake is right; "Too fast": a bit slower in a fight, a tiny bit quicker in free explore. Follow-up: PD-471.
