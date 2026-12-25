---
id: MD-80
title: 'A newcomer after a death is a chance each round, not a certainty'
status: Done
assignee: []
created_date: '2026-12-25T21:30:00Z'
labels:
  - rules
dependencies:
  - MD-51
ordinal: 80000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "For new players joining after a death: instead of always backfilling (very low chance of losing), we should roll a low probability per round of a new fighter joining to replace a fallen comrade. The probability is such that at the lowest difficulty a new fighter comes within a few rounds about half the time, falling to about 10% (rare) at "doomed"."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Monsters and prizes of a scene are now measured by the living, not by every seat (encpane.js populate, wholemap.js; tests/table-populate.spec.mjs "MD-80").

One roll for the party in each round of a fight, from round 2 on, in the scenes after the death. Chance within three rounds: Easy 50%, Medium 40%, Hard 30%, Deadly 20%, Doomed 10% (a round: 21, 16, 11, 7, 3.5%). One newcomer at a time; whoever is not replaced is rolled for again in the next fight. No rolls outside fights. src/table/deus.js (COMES, roundChance, timeFor); tests/deus.spec.mjs "MD-80".
<!-- SECTION:NOTES:END -->
