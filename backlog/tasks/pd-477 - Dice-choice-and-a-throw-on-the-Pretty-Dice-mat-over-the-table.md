---
id: PD-477
title: 'Dice: rolled for you, I throw mine, everyone on the mat'
status: To Do
assignee: []
created_date: '2026-12-23T23:50:00Z'
labels:
  - v5.1
dependencies: [PD-475, PD-476]
parent_task_id: PD-474
priority: high
ordinal: 477000
---

## Description

Step 3 of PD-474, as in the approved mock-up (https://claude.ai/artifact/EgwJs3dhCE9acehLw99rbc): a Dice screen with three choices, "Rolled for you" as the default, and a throw on the Pretty Dice mat in the lower half with the map still in view above and "Roll for me" always there. The 3D code loads only when somebody throws.

## Acceptance Criteria

- [ ] With "Rolled for you" nothing of the 3D code is loaded
- [ ] A throw gives the number on the mat to the game once; leaving the mat or a failed load rolls in code
- [ ] The dice carry the design from the bag
