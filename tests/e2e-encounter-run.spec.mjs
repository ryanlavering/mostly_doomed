// PD-342 E5: one person, a table with no invites, three bot characters and the scene populated: the whole flow through the UI to the end of the fight, op log kept as a replay.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, createMap, openSheet, closeSheet, fullAuto } from './helpers/table.mjs';
import fs from 'node:fs';

test('solo table: start game, party of three bots, populate, start encounter, play to the end', async ({ app, page }, info) => {
  test.setTimeout(240000);
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await fullAuto(page);   // PD-466
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  for (let i = 0; i < 3; i++) {
    await randomIntoParty(page);
    await page.waitForFunction(k => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).length === k, i + 1);
  }
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => c.bot); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i * 2 })); });
  await openSheet(page, 'turns'); await page.getByRole('button', { name: 'Populate scene' }).click(); await closeSheet(page);
  await page.waitForFunction(() => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'm'));
  await page.evaluate(() => window.__pdTable.submit('g/enc', {}));
  // free movement: bots follow nobody (no human), so the DM walks the scene by releasing nothing; the monsters are already in view, so initiative starts at once
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase !== 'free'; }, null, { timeout: 20000 });
  const done = await page.waitForFunction(() => {
    const g = window.__pdTable.view().game, e = g.enc; if (!e) return 'stopped';
    if (e.phase === 'free') return 'ended';
    if (e.defeat) return 'defeat';   // the party fell: the turns stop and the DM chooses (run-1 F3)
    const live = Object.keys(g.pos).filter(k => k[0] === 'c' && !e.down[k]).length;
    return e.round > 12 ? 'rounds' : null;
  }, null, { timeout: 200000 }).then(h => h.jsonValue());
  const replay = await page.evaluate(() => [...window.__pdTable.ops.values()].sort((a, b) => a.l - b.l));
  fs.mkdirSync('test-results/replays', { recursive: true }); fs.writeFileSync('test-results/replays/e2e-solo.json', JSON.stringify(replay));
  await info.attach('replay', { path: 'test-results/replays/e2e-solo.json' });
  const kinds = new Set(replay.map(o => o.k));
  expect(['ended', 'rounds', 'defeat']).toContain(done);
  for (const k of ['g/enc', 'g/init', 'g/endturn', 'g/seat', 'g/move']) expect(kinds.has(k), k).toBe(true);
});
