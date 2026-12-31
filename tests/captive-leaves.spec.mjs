// MD-230 (owner, 2026-12-30): "When a captive is saved, 1) their badge should have a villager or basic human type picture, not letters, and 2) when they flee, they should be shown leaving through an exit (preferably toward the surface level)."
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { walkOff } from '../src/map/leave.js';
import { villager, foePic } from '../src/map/tokenpic.js';
import { SHEETS } from '../src/map/art/sheets.js';
import { makeMap, setKind } from '../src/map/grid.js';

const place = (label, ways, cut = null) => { const m = makeMap(12, 8, 'o'); if (cut !== null) for (let y = 0; y < 8; y++) setKind(m, cut, y, 's'); return { ...m, label, ways }; }, end = (m, x = 5, y = 4) => { const p = walkOff(m, { x, y }); return p && p.at(-1); };
const UP = { x: 9, y: 4, dir: 'up' }, DOWN = { x: 5, y: 6, dir: 'down' }, WEST = { x: 0, y: 4 }, EAST = { x: 11, y: 4 };
test('@quick MD-230: under ground they take the way up, else one that stays level, down only when there is nothing else; only by ways that can be reached', () => {
  expect(end(place('Cave, noon', [WEST, DOWN, UP]))).toEqual([9, 4]); expect(end(place('Cave, noon', [WEST, DOWN]))).toEqual([0, 4]); expect(end(place('Cave, noon', [DOWN]))).toEqual([5, 6]);
  expect(end(place('Upper floor, night', [WEST, DOWN, UP]))).toEqual([5, 6]); expect(end(place('Forest, noon', [UP, DOWN, WEST, EAST]))).toEqual([0, 4]); expect(end(place('My own map', [UP, EAST]))).toEqual([11, 4]);
  expect(end(place('Cave, noon', [WEST, UP], 7)), 'a wall before the way up').toEqual([0, 4]); expect(end(place('Cave, noon', [UP], 7))).toBe(null); expect(walkOff(place('Cave', []), { x: 1, y: 1 })).toBe(null); expect(walkOff(place('Cave', [WEST]), { x: 0, y: 4 })).toEqual([[0, 4]]);
  const p = walkOff(place('Cave, noon', [WEST]), { x: 5, y: 4 }); expect(p[0]).toEqual([5, 4]); for (let i = 1; i < p.length; i++) expect(Math.max(Math.abs(p[i][0] - p[i - 1][0]), Math.abs(p[i][1] - p[i - 1][1]))).toBe(1);
});
test('@quick MD-230: a face for every name, from both sets, never a monster', () => {
  const seen = new Set(); for (const n of ['Bo', 'Marta', 'Wolfgang', 'Odo', 'Ratko', 'Imp', 'Ada', 'Lichfield', 'Hilde']) for (const set of ['tiny', 'crawl']) { const p = villager(n, set); expect(p).toBe(villager(n, set)); seen.add(p); for (const x of p.split('/')[1].split('+')) expect(SHEETS[set].at[x], p).toBeTruthy(); }
  expect(seen.size).toBeGreaterThan(3); expect(foePic('Wolf', 'tiny')).toBe('tiny/wolf');
});
async function table(app, page) {
  await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, cid = Object.values(t.view().game.cards)[0].card.cid, entries = [{ x: 0, y: 4, name: 'Tunnel' }, { x: 10, y: 6, name: 'Shaft', dir: 'up' }]; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); localStorage.setItem('md.table.motion', '1');
    M.setSight(false); M.loadMapRecord(t, { enc: encode(makeMap(12, 8, 'o')), name: 'Cave, noon', entries }); t.submit('g/map', { enc: encode(makeMap(12, 8, 'o')), label: 'Cave, noon', ways: entries }); t.submit('g/place', { key: 'c:' + cid, x: 3, y: 3 }); t.submit('g/loot', { x: 4, y: 3, kind: 'npc', label: 'Bo (bound captive)', awake: true }); window.__cid = cid; t.emit('state'); });
  await until(page, () => (window.__pdTable.view().game.map.ways || []).length === 2 && window.__pdTable.view().game.loot.length === 1); await page.waitForTimeout(1000);
}
const watch = page => page.evaluate(() => { window.__seen = []; const f = () => { const cv = document.querySelector('#tabledrawer canvas[data-map]'), m = /n:Bo walk ([\d.]+),([\d.]+)/.exec((cv && cv.dataset.moving) || ''); if (m) window.__seen.push([+m[1], +m[2]]); window.__raf = requestAnimationFrame(f); }; f(); });
test('MD-230: freed outside a fight, they stand there as a villager and then walk out by the way up; nobody waits for it', async ({ app, page }) => {
  test.setTimeout(60000); await table(app, page); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/held.png` }); await watch(page);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/take', { id: t.view().game.loot[0].id, key: 'c:' + window.__cid }); t.submit('g/elog', { text: 'x', say: { x: 4, y: 3, by: 'Bo', t: 'Thank you!' } }); }); await page.waitForTimeout(700); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/freed.png` });
  expect(await page.evaluate(async () => { const t = window.__pdTable, M = await import('/src/map/motion.js'); return [M.lingers({ x: 4, y: 3 }), M.busyMs(t), Object.keys(t.view().game.pos).length, !!document.querySelector('.npcring.who')]; })).toEqual([true, 0, 1, false]);
  await page.locator('.npcword').click(); await expect.poll(() => page.evaluate(() => window.__seen.length)).toBeGreaterThan(5); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/leaving.png` });
  await expect.poll(() => page.evaluate(() => { const l = window.__seen.at(-1); return Math.hypot(l[0] - 10, l[1] - 6) < 1; })).toBe(true); await expect.poll(() => page.evaluate(async () => (await import('/src/map/motion.js')).lingers({ x: 10, y: 6 }))).toBe(false); expect(await page.evaluate(() => window.__seen[0][0])).toBeLessThan(5);
});
test('MD-230: freed in a fight and sent to safety, they walk out as well; without motion the one who speaks has a face, not a letter', async ({ app, page }) => {
  test.setTimeout(60000); await table(app, page); await watch(page);
  await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + window.__cid; localStorage.setItem('md.table.automon', '0'); t.submit('g/place', { key: 'm:Orc 1', x: 9, y: 1 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: k, total: 20 }, { key: 'm:Orc 1', total: 5 }] }); t.submit('g/take', { id: t.view().game.loot[0].id, key: k }); });
  await until(page, () => !!window.__pdTable.view().game.npcs['n:Bo']); await page.waitForTimeout(400); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ally.png` });
  expect(await page.evaluate(() => { const t = window.__pdTable; t.submit('g/npc', { key: 'n:Bo', gone: true }); return t.view().game.found.at(-1); })).toMatchObject({ kind: 'npc', x: 4, y: 3 }); await expect.poll(() => page.evaluate(() => { const l = window.__seen.at(-1); return !!l && Math.hypot(l[0] - 10, l[1] - 6) < 1; }), { timeout: 20000 }).toBe(true);
  await page.evaluate(() => { localStorage.setItem('md.table.motion', '0'); window.__pdTable.submit('g/elog', { text: 'x', say: { x: 6, y: 5, by: 'Bo', t: 'Goodbye!' } }); }); const ring = page.locator('.npcring.who'); await expect(ring).toHaveAttribute('data-face', /^tiny\/(wo)?man[12]$/, { timeout: 15000 }); await expect(ring).toHaveText(''); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ring.png` });
});
