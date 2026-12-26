// MD-98 (owner, 2026-12-25): memory must not grow with a long game. One listener on the canvas without its signal kept every redrawn page alive: 7 million nodes after six minutes.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';

test('MD-98: a hundred redraws leave no nodes and no listeners behind, on the map and on the open sheets', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback', seed: 71 }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual')); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; S.beginScene(t, t.view().game, { ...T.rollAll(), place: 1, size: 2 }); }); await page.waitForTimeout(1200);
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable');
  const held = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return { nodes: m.Nodes, listeners: m.JSEventListeners }; };
  const redraw = n => page.evaluate(async n => { for (let i = 0; i < n; i++) { window.__pdTable.emit('state'); await new Promise(r => setTimeout(r, 12)); } }, n);
  for (const s of ['', 'turns', 'party', 'log', 'world', 'settings', 'menu']) {
    await page.evaluate(async s => { const S = await import('/src/table/sheets.js'); S.homeSheets(); if (s) S.openSheet(s); }, s); await redraw(10); const a = await held(); await redraw(s ? 40 : 100); const b = await held();
    expect(b.nodes - a.nodes, `nodes, ${s || 'map'}`).toBeLessThan(6000); expect(b.listeners - a.listeners, `listeners, ${s || 'map'}`).toBeLessThan(400);
  }
});
