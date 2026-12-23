---
id: PD-363
title: Rescued captive joins the fight, retreats, or is carried
status: Review Complete
assignee: []
created_date: '2026-12-21T23:17:00Z'
updated_date: '2026-12-22T03:25:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 689000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 7 friction 015: Free removes an unconscious captive from the map mid-fight, 15 ft from a live foe, and does not charge the action. In 5e someone carries or drags them, normally at half speed.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 During combat a freed captive stays as an NPC token and Free uses the action
- [ ] #2 Someone can carry the captive at half speed
- [ ] #3 Rescuing a conscious captive in combat rolls initiative and adds them to the order
- [ ] #4 They fight or retreat by what they are, and the DM can change it
- [ ] #5 A healed captive wakes and then rolls initiative too
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Owner, 2026-12-21: a rescued captive can join the fight or retreat, depending on their characteristics (player, NPC); they roll initiative when rescued. Proposed reading: a conscious captive rolls initiative on rescue and enters the order from then on; one tied to a player character is played by that player, an NPC able to fight is played as an ally by the bot code, any other NPC heads for the way out and leaves the map safely; the DM can override. An unconscious captive has no turn and must be carried or healed first. Same mechanism could serve monsters that appear mid-fight (flow step join-init, still missing).
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-rescue.
