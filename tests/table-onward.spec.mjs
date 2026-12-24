// Owner, 2026-12-23: when three quiet rounds brought nothing new, the party walks out and arrives in a newly rolled scene: by itself in Full auto, offered in Big moments (docs/design/table-panel-mobile.md, section 12).
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, openSheet, closeSheet, until } from './helpers/table.mjs';
import { makeMap, setKind } from '../src/map/grid.js';

const shot = (p, name) => p.screenshot({ path: `test-results/shots/${name}.png` });

test('@quick the way out: another way than they came, else outdoors an edge, else back; only what they have seen', async () => {
  const { wayOut, stretch } = await import('../src/table/onward.js');
  const m = makeMap(20, 10), from = { x: 10, y: 5 }, came = { x: 1, y: 5, name: 'In' }, back = { x: 18, y: 5, name: 'Back door' };
  expect(wayOut(m, from, [came, back])).toEqual({ x: 18, y: 5 }); expect(wayOut(m, from, [came])).toEqual({ x: 1, y: 5 }); expect(wayOut(m, from, [])).toBe(null);
  const edge = wayOut(m, from, [came], true); expect(Math.min(edge.x, edge.y, 19 - edge.x, 9 - edge.y)).toBeLessThanOrEqual(1); expect(Math.max(Math.abs(edge.x - 1), Math.abs(edge.y - 5))).toBeGreaterThanOrEqual(8);
  const dark = makeMap(20, 10); setKind(dark, 18, 5, 'u'); expect(wayOut(dark, from, [came, back])).toEqual({ x: 1, y: 5 });   // never a way out nobody has seen
  const shut = makeMap(20, 10); for (let y = 0; y < 10; y++) setKind(shut, 15, y, 's'); expect(wayOut(shut, from, [came, back])).toEqual({ x: 1, y: 5 });
  const g = { map: m, pos: { 'c:a': { x: 1, y: 1, sz: 1 }, 'c:b': { x: 13, y: 1, sz: 1 } }, enc: { phase: 'free', queue: [], down: {} }, loot: [], cards: {} };
  const far = stretch(g, 'c:a', { x: 18, y: 1 }); expect(far.length).toBe(12); expect(far.at(-1)).not.toEqual({ x: 13, y: 1 }); expect(stretch({ ...g, pos: { 'c:a': { x: 1, y: 1, sz: 1 }, 'c:b': { x: 5, y: 1, sz: 1 } } }, 'c:a', { x: 5, y: 1 }).at(-1)).not.toEqual({ x: 5, y: 1 }); expect(stretch(g, 'c:a', { x: 1, y: 1 })).toEqual([]);   // twelve squares at most, and never onto a friend
});

async function table(app, page, mode, n = 2) {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  for (let i = 0; i < n; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'fast' }));
  await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="Who decides"]').selectOption(mode); await closeSheet(page);
  // an open hall with nothing in it, the way in on the left and another way out on the right
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable;
    loadMapRecord(t, { enc: encode({ w: 24, h: 6, cells: Array(24 * 6).fill('o') }), unrevealed: [], secret: [], name: 'Old hall', entries: [{ x: 1, y: 2, name: 'In' }, { x: 22, y: 2, name: 'Out' }] }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2, y: 1 + i })); t.submit('g/enc', {});
    window.__right = 0; window.__told = ''; t.on('state', () => { const g = t.view().game; if (g.map && g.map.label === 'Old hall') { for (const p of Object.values(g.pos)) window.__right = Math.max(window.__right, p.x); window.__told += (g.elog || []).map(x => x.text || x).join('|'); } }); });
}
const label = page => page.evaluate(() => { const g = window.__pdTable.view().game; return g.map && g.map.label; });
const arrived = page => expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.map && g.map.label !== 'Old hall' && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2 && !!g.enc; }), { timeout: 90000 }).toBe(true);
const ask = page => page.locator('#tabledrawer [data-question] [data-decide="onward"]');

test('Full auto: with nothing left here the party walks to the other way out and arrives in a new scene', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'auto'); await arrived(page);
  const s = await page.evaluate(() => [window.__right, window.__told]); expect(s[0]).toBeGreaterThanOrEqual(20); expect(s[1]).toContain('The party moves on.'); expect(s[1]).not.toMatch(/\bOut\b/); await expect(ask(page)).toHaveCount(0); await shot(page, 'onward-auto-390x700');
});
test('Big moments: it is offered and waits; Keep exploring is asked once', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'big'); await expect(ask(page)).toContainText('Nothing new here. Move on', { timeout: 40000 }); await shot(page, 'onward-ask-390x700');
  for (const b of await ask(page).getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(40);
  await page.waitForTimeout(6000); await expect(ask(page)).toBeVisible(); expect(await label(page)).toBe('Old hall');
  await ask(page).getByRole('button', { name: 'Keep exploring' }).click(); await page.waitForTimeout(9000); await expect(ask(page)).toHaveCount(0); expect(await label(page)).toBe('Old hall');
});
test('Big moments: Move on goes, also when the page was reloaded with the question open', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'big'); await expect(ask(page)).toBeVisible({ timeout: 40000 });
  await page.reload(); await expect(page.locator('body')).not.toHaveClass(/design/, { timeout: 15000 }); await page.click('#partybtn');
  await expect(ask(page)).toBeVisible({ timeout: 40000 }); await ask(page).getByRole('button', { name: 'Move on' }).click(); await arrived(page);
});
