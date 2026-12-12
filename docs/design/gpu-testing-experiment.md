# GPU vs CPU test rendering experiment (PD-142.14.44)

Question: can non-pixel specs run on the WSL2 GPU for speed, with goldens and other pixel readers staying on SwiftShader?

Switch: `PD_GPU=1 npm test ...` (playwright.config.mjs). Default is unchanged (SwiftShader). Verified renderer strings:
- default: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`
- PD_GPU=1: `ANGLE (Microsoft Corporation, D3D12 (NVIDIA GeForce RTX 3060), OpenGL ES 3.1)`

Rules: CPU run is the authority for qualifying a card; GPU run is data only. Pixel readers (golden.spec and others using toHaveScreenshot/getImageData/toDataURL/screenshot) are not run on GPU. Decision after about three clusters: promote the split if saving >= 30% and no new flakes.

| Date | Cluster | Specs | CPU | GPU | Pass/fail difference |
|---|---|---|---|---|---|
| 2026-12-11 | 2 (baseline) | characters-select (6 tests) | 14 s | 17 s | none (6/6 both) |

Notes: tiny specs are dominated by browser and page start, so no speedup is expected there; the full-suite `fast-ui` comparison is the real measure.
