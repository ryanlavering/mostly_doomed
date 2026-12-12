// Test suite config. Design: docs/design/testing.md
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PD_PORT) || 8124;   // worktrees set PD_PORT so they do not reuse another checkout's server
const STATE_SPECS = /(logic|physics)\.spec\.mjs$/;   // specs on the `shared` page only
const inDocker = !!process.env.PD_DOCKER;   // visual baselines are only made and compared inside the pinned image

export default defineConfig({
  testDir: 'tests',
  timeout: process.env.CI ? 150_000 : 90_000,   // software WebGL on a 4-core runner is slow
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  fullyParallel: true,
  workers: process.env.PD_WORKERS ? +process.env.PD_WORKERS : process.env.CI ? 1 : 4,   // PD-178: 4 is the knee on 16 cores once ?lite removed the idle rendering (2: 195 s, 4: 149 s, 6: 160 s, 8: 165 s on a 102-test sample); CI runners have 4 cores: 1
  retries: 1,   // a lone boot timeout under CPU load (software WebGL uses every core) shows as 'flaky' instead of failing; real bugs fail both tries
  forbidOnly: !!process.env.CI,
  ignoreSnapshots: !inDocker,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],   // github: failures show as run annotations
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 960, height: 600 },   // fewer pixels for software WebGL; visual specs set their own size
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
    // --disable-accelerated-2d-canvas (4.1 baseline, docs/design/v41-baseline.md): with software GL, Chrome rasterises every 2D canvas
    // (the number atlases, design pictures) in the swiftshader GPU process too; that work queues up unseen while the page is paused
    // (about 5 s per design build) and the next WebGL sync call waits for all of it, which froze tests for up to 90 s. On the CPU it takes milliseconds.
    // PD_GPU=1 (PD-142.14.44, experiment): WSL2 GPU through Mesa d3d12 instead of SwiftShader. Never for goldens or other pixel specs (docs/design/gpu-testing-experiment.md).
    launchOptions: process.env.PD_GPU
      ? { args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-accelerated-2d-canvas'],
          env: { ...process.env, GALLIUM_DRIVER: 'd3d12', LD_LIBRARY_PATH: '/usr/lib/wsl/lib:' + (process.env.LD_LIBRARY_PATH || ''), MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA' } }
      : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-accelerated-2d-canvas'] },
  },
  // Shared-page specs and fresh-page specs live in separate projects, so they run in separate workers and browsers:
  // in a browser that also holds the paused shared page, a new page's WebGL context takes ~18 s to create (PD-20.7).
  // The fixtures enforce this split (tests/helpers/app.mjs). `--project='fast-*'` runs both.
  projects: [
    { name: 'fast-state', testMatch: STATE_SPECS },
    { name: 'fast-ui', testIgnore: [/slow\//, STATE_SPECS] },
    { name: 'slow', testMatch: /slow\/.*\.spec\.mjs/ },
  ],
  webServer: { command: `node scripts/serve.mjs ${PORT}`, url: `http://127.0.0.1:${PORT}/index.html`, reuseExistingServer: !process.env.CI },
});
