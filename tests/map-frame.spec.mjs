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

test.use({ deviceScaleFactor: 3 });   // as phones are
const look = page => page.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'), cv = d.querySelector('canvas'), r = cv.getBoundingClientRect(), b = d.getBoundingClientRect(), C = r.width / +cv.dataset.w, g = window.__pdTable.view().game;
  return { cell: Math.round(cv.offsetWidth / +cv.dataset.w), still: !cv.getAnimations().some(a => a.playState === 'running'), all: Object.values(g.pos).every(p => r.left + p.x * C >= b.left - 1 && r.left + (p.x + 1) * C <= b.right + 1 && r.top + p.y * C >= b.top - 1 && r.top + (p.y + 1) * C <= b.bottom + 1) }; });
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
test('MD-84: a badge stays on its token while the map zooms, slides or is dragged', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); const near = await settled(page, l => l.cell > 18 && l.all);
  /** The furthest the badge is from the middle of its token, in squares, over `ms`, while `act` moves the map; how far the token itself went on the screen, in px. */
  const watch = act => page.evaluate(async act => { const { showPops, showDice } = await import('/src/table/pops.js'), t = window.__pdTable, cv = document.querySelector('#tabledrawer canvas[data-map]'), at = () => { const r = cv.getBoundingClientRect(), C = r.width / +cv.dataset.w, p = t.view().game.pos[window.__k]; return { x: r.left + (p.x + .5) * C, y: r.top + (p.y + .5) * C, C }; };
    const g = t.view().game, ev = [...(g.events || [])]; showDice(t, { ...g, events: ev }, true); showDice(t, { ...g, events: [...ev, { id: 'zz' + act, k: 'roll', a: window.__k, n: 14 }] }, true);
    for (let i = 0; i < 20 && !document.querySelector('.hpop'); i++) await new Promise(r => requestAnimationFrame(r)); const d = document.querySelector('.hpop'); if (!d) return null; d.style.animation = 'none'; d.style.margin = '0'; const a = at(); let off = 0, went = 0;
    if (act === 'zoom') t.submit('g/place', { key: 'm:Orc', x: 28, y: 28 }); else cv.parentElement.scrollBy({ left: 60, top: 40 });
    for (const end = Date.now() + 900; Date.now() < end && d.isConnected;) { await new Promise(r => requestAnimationFrame(r)); await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); const b = at(), q = d.getBoundingClientRect(); off = Math.max(off, Math.hypot(q.left + q.width / 2 - b.x, q.top + q.height / 2 - b.y) / b.C); went = Math.max(went, Math.hypot(b.x - a.x, b.y - a.y)); }
    return { off, went }; }, act);
  for (const act of ['drag', 'zoom']) { const r = await watch(act); expect(r, act).not.toBe(null); expect(r.went, `${act}: the token moved on the screen`).toBeGreaterThan(20); expect(r.off, act).toBeLessThan(.35); await expect(page.locator('.hpop')).toHaveCount(0, { timeout: 4000 }); }
  expect((await look(page)).cell).toBeLessThan(near.cell);
});
test('MD-160: somebody who moves while the map zooms in is still brought into view', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page);
  await page.waitForFunction(() => { const cv = document.querySelector('#tabledrawer canvas[data-map]'); if (!cv.getAnimations().some(a => a.playState === 'running')) return false; const t = window.__pdTable; t.submit('g/place', { key: window.__k, x: 4, y: 4 }); t.submit('g/place', { key: 'm:Orc', x: 7, y: 5 }); return true; }, null, { polling: 'raf' });
  await settled(page, l => l.cell > 18 && l.all);
});
test('MD-145: on a slow device the view still ends where it was going, whatever is redrawn on the way', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: window.__k, x: 8, y: 8 }); t.submit('g/place', { key: 'm:Orc', x: 11, y: 9 }); }); await page.waitForTimeout(2500); const near = await settled(page, l => l.cell > 18 && l.all);
  /* a slide that takes three seconds, and ends, as in a browser, as soon as anybody sets the place; a redraw every 100 ms */
  await page.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'), real = d.scrollTo.bind(d); let run = 0; window.__slides = 0;
    for (const p of ['scrollLeft', 'scrollTop']) { const was = Object.getOwnPropertyDescriptor(Element.prototype, p); Object.defineProperty(d, p, { configurable: true, get() { return was.get.call(d); }, set(v) { run++; was.set.call(d, v); } }); }
    d.scrollTo = o => { const my = ++run; if (o.behavior !== 'smooth') return real({ ...o, behavior: 'instant' }); window.__slides++; const a = [d.scrollLeft, d.scrollTop], t0 = Date.now(), step = () => { if (my !== run) return; const k = Math.min(1, (Date.now() - t0) / 3000); real({ left: a[0] + (o.left - a[0]) * k, top: a[1] + (o.top - a[1]) * k, behavior: 'instant' }); if (k < 1) setTimeout(step, 30); }; step(); };
    setInterval(() => window.__pdTable.emit('state'), 100); });
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: window.__k, x: 17, y: 18 }); t.submit('g/place', { key: 'm:Orc', x: 20, y: 19 }); }); await page.waitForTimeout(4000);
  const end = await look(page); expect([end.cell, end.all, await page.evaluate(() => window.__slides > 0)]).toEqual([near.cell, true, true]);
});

const turns = (page, n = 2) => page.evaluate(n => { const t = window.__pdTable; for (let i = 0; i < n; i++) t.submit('g/endturn', {}); }, n);
const spot = page => page.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'), cv = d.querySelector('canvas'); return [Math.round(d.scrollLeft), Math.round(d.scrollTop), Math.round(cv.offsetWidth / +cv.dataset.w)]; });
/** A finger drags the map: the browser scrolls it by itself and tells of the touch. */
const drag = (page, x, y) => page.evaluate(([x, y]) => { const d = document.querySelector('#tabledrawer .mapscroll'), cv = d.querySelector('canvas'), T = (cx, cy) => new Touch({ identifier: 1, target: cv, clientX: cx, clientY: cy }), say = (k, cx, cy) => cv.dispatchEvent(new TouchEvent(k, { bubbles: true, touches: k === 'touchend' ? [] : [T(cx, cy)], changedTouches: [T(cx, cy)] }));
  say('touchstart', 200, 200); say('touchmove', 200 - x, 200 - y); d.scrollLeft += x; d.scrollTop += y; say('touchend', 200 - x, 200 - y); }, [x, y]);
test('MD-159: a map dragged by hand in a fight stays there turn after turn; Follow hands it back, and so does the end of the fight', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); await settled(page, l => l.cell > 18 && l.all); const follow = page.locator('#tabledrawer [data-follow]'); await expect(follow).toBeHidden();
  await drag(page, -140, -160); await page.waitForTimeout(500); const put = await spot(page); await expect(follow).toBeVisible(); expect((await follow.boundingBox()).height).toBeGreaterThanOrEqual(44); await page.screenshot({ path: 'test-results/shots/follow-390.png' });
  await turns(page); await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc', x: 27, y: 27 })); await turns(page); await page.waitForTimeout(1200); expect(await spot(page)).toEqual(put);
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc', x: 16, y: 15 })); await follow.click(); await expect(follow).toBeHidden(); await settled(page, l => l.all && l.cell > 18);
  await drag(page, -140, -160); await expect(follow).toBeVisible(); await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'm:Orc' })); await expect(follow).toBeHidden(); await settled(page, l => l.cell === 18);
});
test('MD-159: a map zoomed by hand neither zooms nor slides; Follow goes back to the fight', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); await settled(page, l => l.cell > 18 && l.all);
  for (let i = 0; i < 6; i++) await page.evaluate(() => document.querySelector('#tabledrawer .mapscroll').dispatchEvent(new WheelEvent('wheel', { deltaY: -120, clientX: 60, clientY: 200, cancelable: true }))); await page.waitForTimeout(500); const put = await spot(page);
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc', x: 27, y: 27 })); await turns(page, 3); await page.waitForTimeout(1200); expect(await spot(page)).toEqual(put);
  await page.locator('#tabledrawer [data-follow]').click(); await settled(page, l => l.cell !== put[2]); await expect(page.locator('#tabledrawer [data-follow]')).toBeHidden();
});
test('MD-159: the badges are part of the map: a stretch of the map under two fingers takes them along at once, and they make it no larger', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); await settled(page, l => l.cell > 18 && l.all);
  const r = await page.evaluate(async () => { const { showDice } = await import('/src/table/pops.js'), t = window.__pdTable, d = document.querySelector('#tabledrawer .mapscroll'), cv = d.querySelector('canvas'), g = t.view().game; showDice(t, g, true); showDice(t, { ...g, events: [...(g.events || []), { id: 'zz', k: 'roll', a: 'm:Orc', n: 14 }] }, true);
    await new Promise(r => setTimeout(r, 120)); const p = d.querySelector('.hpop'); p.style.animation = 'none'; p.style.margin = '0'; const was = [d.scrollWidth, d.scrollHeight], off = () => { const c = cv.getBoundingClientRect(), C = c.width / +cv.dataset.w, q = p.getBoundingClientRect(), o = g.pos['m:Orc']; return Math.hypot(q.left + q.width / 2 - c.left - (o.x + .5) * C, q.top + q.height / 2 - c.top - (o.y + .5) * C) / C; };
    const a = off(); cv.style.width = cv.offsetWidth * 1.7 + 'px'; cv.style.height = cv.offsetHeight * 1.7 + 'px'; d.scrollLeft += 90; const b = off(); p.remove(); return { a, b, was, now: [cv.offsetWidth, cv.offsetHeight] }; });
  expect(r.a).toBeLessThan(.05); expect(r.b).toBeLessThan(.05); expect(r.was[0]).toBeGreaterThan(0);
});
test('MD-179: the party row keeps its room while it is drawn anew, so the map never has it, not even for a moment', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await fight(page); await settled(page, l => l.cell > 18);
  const r = await page.evaluate(() => { const q = s => document.querySelector('#tabledrawer ' + s), slot = q('.hrowslot'), row = slot.firstElementChild, map = q('.hmap'), was = map.clientHeight, tall = row.getBoundingClientRect().height; row.remove(); const gone = map.clientHeight; slot.append(row); return { was, gone, tall, held: parseFloat(slot.style.minHeight) }; });   // what Safari does by itself between the two goes of its layout
  expect(r.tall).toBeGreaterThanOrEqual(62); expect(r.held).toBeCloseTo(r.tall, 1); expect(r.gone).toBe(r.was);
});
