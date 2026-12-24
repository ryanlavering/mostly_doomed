// Test suite config. Design: docs/design/testing.md
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PD_PORT) || 8141;   // worktrees set PD_PORT so they do not reuse another checkout's server (8124 is Pretty Dice's: its pages must not be tested by mistake)
const inDocker = !!process.env.PD_DOCKER;

export default defineConfig({
  testDir: 'tests',
  timeout: process.env.CI ? 150_000 : 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.PD_WORKERS ? +process.env.PD_WORKERS : process.env.CI ? 1 : 2,
  retries: 1,   // a lone timeout under CPU load shows as 'flaky' instead of failing; real bugs fail both tries
  forbidOnly: !!process.env.CI,
  ignoreSnapshots: !inDocker,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],   // github: failures show as run annotations
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 960, height: 600 },
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
    launchOptions: { args: ['--disable-accelerated-2d-canvas'] },   // the map is a 2D canvas: draw it on the CPU, the same everywhere
  },
  projects: [{ name: 'fast', testMatch: /.*\.spec\.mjs/ }],
  webServer: { command: `node scripts/serve.mjs ${PORT}`, url: `http://127.0.0.1:${PORT}/index.html`, reuseExistingServer: !process.env.CI },
});
