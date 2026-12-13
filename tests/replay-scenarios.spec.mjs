// Replay step 5: every recorded scenario in docs/scenarios replays strictly, on a phone and on a desktop viewport (the regression net for the audit).
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { runReplay } from '../scripts/replay-lib.mjs';
const dir = new URL('../docs/scenarios/', import.meta.url);
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
for (const f of files) {
  const blob = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
  for (const vp of blob.devices || ['390x844']) {
    test(`scenario ${blob.id} replays strictly at ${vp}`, async ({ browser, baseURL }) => {
      test.setTimeout(150000);
      const ctx = await browser.newContext(), page = await ctx.newPage(), [w, h] = vp.split('x').map(Number);
      const rep = await runReplay(page, blob, { baseURL, vp: { w, h } });
      await ctx.close();
      expect(rep.failures, JSON.stringify(rep.failures)).toEqual([]);
      expect(rep.rollActions).toBe(blob.steps.filter(s => s.k === 'roll').length);
    });
  }
}
