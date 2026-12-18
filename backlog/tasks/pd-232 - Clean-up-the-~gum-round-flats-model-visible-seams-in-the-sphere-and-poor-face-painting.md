---
id: PD-232
title: >-
  Clean up the ~gum (round flats) model: visible seams in the sphere and poor
  face painting
status: To Do
assignee: []
created_date: '2026-12-04T16:40:00Z'
labels:
  - feature
  - visual
  - oddball
  - v4.3
  - whenever
dependencies: []
priority: medium
ordinal: 421000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner review 2026-12-04 (screenshots of d7~gum and a d5 round-flat die): the ~gum body looks rough. (1) The curved sphere between flats shows many visible cut/facet lines (the hull tessellation shows through; needs smooth shading or a smoother sphere mesh with flats cut cleanly, no visible seams between sphere patches and flat rims). (2) Face painting on the flats is poor: jagged, stair-stepped edges on the flat rim and on the circular filigree/border ring, a rectangular artifact box around the straddling '4'/'2' numerals, aliasing in the ring/line work, and numerals that do not sit cleanly in the circular flat; the rim where flat meets sphere is rough. Context: ~gum is a sphere with circular flats from a best circle packing (src/oddball.js gum builder, tools/oddball/gum-flats.mjs and tammes.mjs); numerals use the straddle/decal path (src/straddle.js, src/faceink.js) which was designed for polygon faces, and circular flats are tessellated into small polygons in the atlas. Not obvious from the current context what is best: investigate whether flats should be painted as true circles (one circular atlas cell per flat, polar/disc UVs) instead of via the polygon face frames, whether smooth normals across the sphere patches fix the seams, and how the tight glyph-shaped filigree keep-out (in progress) applies to circular flats.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PARKED by owner 2026-12-10: ~gum are the weakest dice and would need larger faces, which unbalances them and means more fairness tuning; no more time on them for now. Not scheduled.
<!-- SECTION:NOTES:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 No visible cut lines or seams on the curved sphere surface at the default view (smooth shading across sphere patches)
- [ ] #2 Circular flats are painted as true discs: smooth circular rim, no stair-stepping, border/filigree ring clean at 1x and zoomed in
- [ ] #3 Numerals on flats are centred and clean (no rectangular artifact boxes), underline and dot rules follow the per-die ambiguity rule
- [ ] #4 Screenshots of d5, d7, d9, d11, d13 ~gum before and after attached for owner review; per-feature tests and affected goldens updated
<!-- AC:END -->
