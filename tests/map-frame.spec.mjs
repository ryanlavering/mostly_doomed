// MD-83 (owner, 2026-12-25): in combat the map zooms in as far as everybody involved stays in view, and goes back when they spread out or the fight ends.
import { test, expect } from './helpers/app.mjs';
import { openTable, until, createMap, randomIntoParty, justMe } from './helpers/table.mjs';
import { fightBox, roomy, cellFor, framing, CLOSE } from '../src/map/frame.js';

test('@quick MD-83: the box holds everybody in the fight whom one sees, and is nothing without both sides', () => {
  const at = (x, y, sz = 1) => ({ x, y, sz }), order = ['c:a', 'm:Orc', 'm:Ogre', 'm:Unseen'], shown = [['c:a', at(2, 3)], ['m:Orc', at(4, 3)], ['m:Ogre', at(6, 6, 2)], ['m:Bystander', at(20, 20)]];
  expect(fightBox(shown, order)).toEqual({ x0: 2, y0: 3, x1: 8, y1: 8 }); expect(fightBox(shown, order, { out: k => k === 'm:Ogre' })).toEqual({ x0: 2, y0: 3, x1: 5, y1: 4 });
  expect(fightBox(shown.slice(0, 1), order)).toBe(null); expect(fightBox(shown.slice(1), order)).toBe(null); expect(fightBox(shown, order, { mine: 'c:a' })).toEqual({ x0: -4, y0: -3, x1: 9, y1: 10 }); expect(fightBox(shown, order, { also: { x: 0, y: 11 } })).toEqual({ x0: 0, y0: 3, x1: 8, y1: 12 });
  const b = roomy({ x0: -4, y0: 3, x1: 5, y1: 4 }, 30, 30); expect(b).toEqual({ x0: 0, y0: 1.5, x1: 6.5, y1: 5.5 }); expect(cellFor(b, 325, 400)).toBe(50); expect(cellFor(b, 2000, 2000)).toBe(CLOSE);
});
test('@quick MD-83: when the map moves: closer once a turn and only when it is worth it, at once when somebody is out of view, back when they are too far apart', () => {
  const s = o => framing({ want: 40, cell: 14, base: 14, seen: true, framed: false, fresh: true, ...o });
  expect(s()).toBe('move'); expect(s({ fresh: false })).toBe('stay'); expect(s({ cell: 36, framed: true })).toBe('stay'); expect(s({ cell: 50, framed: true, seen: false, fresh: false })).toBe('move'); expect(s({ want: 12, cell: 50, framed: true })).toBe('out'); expect(s({ want: 12 })).toBe('');
});

const look = page => page.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'), cv = d.querySelector('canvas'), r = cv.getBoundingClientRect(), b = d.getBoundingClientRect(), C = r.width / +cv.dataset.w, g = window.__pdTable.view().game;
  return { cell: Math.round(cv.width / +cv.dataset.w), still: !cv.getAnimations().some(a => a.playState === 'running'), all: Object.values(g.pos).every(p => r.left + p.x * C >= b.left - 1 && r.left + (p.x + 1) * C <= b.right + 1 && r.top + p.y * C >= b.top - 1 && r.top + (p.y + 1) * C <= b.bottom + 1) }; });
const settled = async (page, ok) => { await expect.poll(async () => { const l = await look(page); return l.still && ok(l); }, { timeout: 8000 }).toBe(true); return look(page); };
async function fight(page) {
  await page.setViewportSize({ width: 390, height: 740 }); await page.evaluate(() => localStorage.setItem('md.table.automon', '0')); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'));
  await randomIntoParty(page); await createMap(page, '30'); await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, k = window.__k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: k, x: 14, y: 14 }); t.submit('g/place', { key: 'm:Orc', x: 17, y: 15 }); }); const base = (await settled(page, l => l.cell > 0)).cell;
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Orc', total: 20 }, { key: window.__k, total: 3 }] }); }); await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat'); return base;
}
for (const motion of ['no-preference', 'reduce']) test(`MD-83: the map closes in on a fight, goes out when they spread, and back after it (motion: ${motion})`, async ({ app, page }) => {
  test.setTimeout(60000); await page.emulateMedia({ reducedMotion: motion }); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); const base = 18;   // what a map this large opens with in play (MD-48)
  const near = await settled(page, l => l.cell > 18 && l.all); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frame-${motion}.png` }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc', x: 28, y: 28 })); const wide = await settled(page, l => l.cell < near.cell); expect(wide.cell).toBeGreaterThanOrEqual(base);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'm:Orc', x: 15, y: 15 }); t.submit('g/endturn', {}); t.submit('g/endturn', {}); }); await settled(page, l => l.cell > wide.cell && l.all);
  await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'm:Orc' })); await settled(page, l => l.cell === base);
});
test('MD-83: a zoom of the person\'s own is left alone', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); await settled(page, l => l.cell > 18);
  for (let i = 0; i < 9; i++) await page.evaluate(() => document.querySelector('#tabledrawer .mapscroll').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, clientX: 60, clientY: 200, cancelable: true })));
  const own = (await look(page)).cell; expect(own).toBeLessThan(18); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/endturn', {}); t.submit('g/endturn', {}); }); await page.waitForTimeout(1200); expect((await look(page)).cell).toBe(own);
});
test('MD-83: watching a fight of bots the map is closer than on a turn of one\'s own', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); const own = await settled(page, l => l.cell > 18 && l.all);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/pause', {}); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); localStorage.setItem('md.table.automon', '1'); t.submit('g/pause', {}); t.emit('state'); });
  await settled(page, l => l.cell > own.cell + 8 && l.all); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frame-watch.png` });
});
