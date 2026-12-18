---
id: PD-250
title: Export (STL/3MF) in a Web Worker so the UI does not freeze
status: To Do
assignee: []
created_date: '2026-12-08T06:06:00Z'
labels:
  - v4.1
  - whenever
dependencies: []
ordinal: 456000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner artifact comment 2026-12-08: export runs a lot of code and pauses the UI. Move the build to a background worker. Obstacles found: export-solid.js imports three, uses document.createElement('canvas') (rasterising face ink; needs OffscreenCanvas), reads the manifold wasm from a DOM element (#manifold-wasm), and drawFaceInk/atlas code; the single-file offline/artifact builds (scripts/build-static.py) inline modules, so a worker needs a Blob-URL bundle there. Cheaper first step: yield to the event loop between phases and show progress; then the worker.
<!-- SECTION:DESCRIPTION:END -->


## Extra notes (from the PD-251 duplicate)
- Needs: OffscreenCanvas or a pre-rendered ink bitmap, the manifold module and wasm bytes reachable from the worker (the import map and the DOM #manifold-wasm block are not visible there; single-file and artifact builds need a blob/data URL worker), plain-data input instead of ctx.dice() objects, progress messages for the status line, and a main-thread fallback when workers or WebAssembly are blocked.
- Cheaper interim: show a spinner before the build starts and yield between steps (run3mf already yields between dice).
- Keep the __pd.exportSolid test hook and the export specs working.

- Owner 2026-12-08: do the cheap interim now (done: spinner + two-frame yield before the build, f234d1b); the full worker comes later (this card stays To Do).
