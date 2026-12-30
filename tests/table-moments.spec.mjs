// MD-208: people the party deals with speak in a bubble over them, and a coin is tossed for money bought with, sold for or found.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, createMap } from './helpers/table.mjs';
import { coinOf, newMoments, sayMs } from '../src/table/moments.js';
import { cleanEvent } from '../src/table/events.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const world = () => { let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(10, 10)), label: 'T' }); g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30 } }, 'pa'); return red(red(g, 'g/place', { key: 'c:a', x: 2, y: 3 }), 'g/enc', {}); };
const last = g => g.events.at(-1), WHO = { id: 'h1', x: 3, y: 3, who: true, name: 'Mira', text: 'A cook: muddy.' };

test('@quick MD-208: somebody talked to says it over their own square; with nothing to say, three dots; a thing says nothing', () => {
  const ask = red(red(world(), 'g/feats', { list: [WHO] }), 'g/featlook', { id: 'h1', key: 'c:a', total: 12 }, 'pa'), req = ask.feats[0].ask.id, tell = d => last(red(ask, 'g/feattold', { id: 'h1', req, ...d }));
  expect(tell({ text: 'They stole my bell!' }).say).toEqual({ x: 3, y: 3, by: 'Mira', t: 'They stole my bell!' }); expect(tell({}).say).toEqual({ x: 3, y: 3, by: 'Mira' }); expect(coinOf(tell({ text: 'Here.', loot: '20 gp' }))).toBe('gp'); expect(coinOf(tell({ text: 'He owed 400 gp.' }))).toBe('');
  const { who: _w, ...desk } = WHO, thing = red(red(world(), 'g/feats', { list: [desk] }), 'g/featlook', { id: 'h1', key: 'c:a', total: 12 }, 'pa'); expect(last(red(thing, 'g/feattold', { id: 'h1', req: thing.feats[0].ask.id, text: 'Dust.' })).say).toBeUndefined();
});

test('@quick MD-208: a trader has a word for every deal, and a freed captive for the rescuer, unless they are out cold', () => {
  const shop = { ...WHO, id: 'p2', trade: 'arms', wares: [{ name: 'Shield', type: 'shield', cp: 1000, q: 2 }] }, g = red(red(world(), 'g/feats', { list: [shop] }), 'g/trade', { id: 'p2', key: 'c:a', act: 'buy', name: 'Shield', cp: 1000 }, 'pa');
  expect(last(g).say).toMatchObject({ x: 3, y: 3, t: expect.stringMatching(/\w/) }); expect(coinOf(last(g))).toBe('gp');
  const free = awake => red(red(world(), 'g/loot', { id: 'k', x: 3, y: 4, kind: 'npc', label: 'Bo (bound captive)', awake }), 'g/take', { id: 'k', key: 'c:a' }, 'pa'); expect(last(free(true)).say).toEqual({ x: 3, y: 4, by: 'Bo', t: 'Thank you!' }); expect(free(true).found.at(-1)).toMatchObject({ x: 3, y: 4 }); expect(last(free(false)).say).toBeUndefined();
});

test('@quick MD-208: which lines are money, what is new, and only clean fields travel', () => {
  const e = (k, w, a = 'c:a') => ({ id: w, k, a, w }); expect([e('loot', 'searches Orc 1: 12 gp and a comb'), e('loot', 'takes a pouch of 1,040 sp'), e('loot', 'takes a gem worth 50 gp'), e('loot', 'sells A cup worth 40 gp to Bo for 20 gp'), e('loot', 'takes a rope'), e('talk', 'has 3 gp'), e('loot', 'x 3 gp', 'm:Orc 1')].map(coinOf)).toEqual(['gp', 'sp', '', 'gp', '', '', '']);
  const ev = [{ id: '1', k: 'talk', say: { x: 1, y: 1, t: 'a' } }, { id: '2', k: 'talk', say: { x: 1, y: 1, t: 'b' } }, e('loot', 'takes 5 gp')]; expect(newMoments(ev, null)).toEqual({ says: [], coins: [] }); expect(newMoments(ev, 'gone')).toEqual({ says: [], coins: [] }); expect(newMoments(ev, '1')).toEqual({ says: [{ x: 1, y: 1, t: 'b' }], coins: [{ key: 'c:a', metal: 'gp' }] });
  expect(cleanEvent({}, { k: 'talk', w: 'x', say: { x: 1, y: 2, t: 'DC 14 is high', hp: 3 } }).say).toEqual({ x: 1, y: 2, t: 'is high' }); expect(cleanEvent({}, { k: 'talk', w: 'x', say: { x: -1, y: 2 } }).say).toBeUndefined(); expect([sayMs(''), sayMs('x'.repeat(20)), sayMs('x'.repeat(200))]).toEqual([1800, 3700, 13600]);
});

for (const width of [390, 320]) test(`MD-208 on a ${width} px phone: a long clue is readable in its bubble, inside the map, and goes away; found coin is tossed`, async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, id = window.__pd.charOps.create('Wren'); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 1, hp: { max: 8, cur: 8 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/feats', { list: [{ id: 'h1', x: 0, y: 0, who: true, name: 'Mira', text: 'A cook.' }, { id: 'h2', x: 9, y: 6, who: true, name: 'Bo', text: 'A carter.' }] }); window.__cid = id; });
  await page.waitForTimeout(900);
  const LONG = 'I measured the river twice. Then somebody rubbed it out. What the Mapmaker draws comes true, and what is erased was never there.', say = (x, y, t) => page.evaluate(([x, y, t]) => window.__pdTable.submit('g/elog', { text: 'somebody speaks', ev: { k: 'talk', w: 'somebody speaks', say: { x, y, ...(t ? { t } : {}) } } }), [x, y, t]);
  const words = page.locator('.npcword'), measure = async () => { await page.waitForTimeout(700); return page.evaluate(() => { const m = document.querySelector('#tabledrawer .mapscroll').getBoundingClientRect(), b = document.querySelector('.npcword'), r = b.getBoundingClientRect(); return { in: r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1, tip: (([p, c]) => { const q = p.getPointAtLength(0), n = p.getAttribute('d').match(/L([-\d.]+) ([-\d.]+)L/), o = p.closest('.npcsay').getBoundingClientRect(), W = +c.dataset.w, k = c.getBoundingClientRect(), C = k.width / W, [sx, sy] = p.closest('.npcsay').dataset.spot.split(',').map(Number); return { x: Math.floor((o.left + +n[1] - k.left) / C) - sx, y: Math.floor((o.top + +n[2] - k.top) / C) - sy, far: p.closest('.npcsay').querySelector('.npcword').getBoundingClientRect().bottom <= k.top + sy * C + 1 || p.closest('.npcsay').querySelector('.npcword').getBoundingClientRect().top >= k.top + (sy + 1) * C - 1 }; })([document.querySelector('.npctail path'), document.querySelector('#tabledrawer canvas[data-map]')]), w: r.width, px: parseFloat(getComputedStyle(b).fontSize), cut: b.scrollHeight > b.clientHeight + 1 }; }); };
  await say(0, 0, LONG); await say(9, 6, LONG); await say(9, 6);   // MD-210: three at once are heard one after another; a tap goes on to the next
  for (const spot of ['0,0', '9,6']) { await expect(page.locator(`.npcsay[data-spot="${spot}"]:not(.dots)`)).toHaveCount(1); await expect(words).toHaveCount(1); const r = await measure(); expect(r).toMatchObject({ in: true, cut: false, tip: { x: 0, y: 0, far: true } });   /* MD-212: the tail ends in the speaker's square, and the words leave it free */ expect(r.px).toBeGreaterThanOrEqual(14); expect(r.w).toBeGreaterThan(150); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/say-${width}-${spot[0]}.png` }); await words.click(); }
  await expect(page.locator('.npcsay.dots')).toHaveCount(1); await expect(words).toHaveCount(1);
  await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'loot', a: 'c:' + window.__cid, w: 'takes a pouch of 12 gp' } })); await expect(page.locator('.hpops .cointoss.gp')).toHaveCount(1); await page.waitForTimeout(350); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/toss-${width}.png` });
  await expect(page.locator('.cointoss')).toHaveCount(0); await expect(page.locator('.npcsay')).toHaveCount(0, { timeout: 12000 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('MD-210: nothing goes on by itself while somebody speaks; the end of the time or a tap lets it', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map); await page.waitForTimeout(900);
  const waits = () => page.evaluate(async () => (await import('/src/table/decide.js')).waits(window.__pdTable)), say = t => page.evaluate(t => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'talk', w: 'x', say: { x: 4, y: 4, ...(t ? { t } : {}) } } }), t);
  expect(await waits()).toBe(false); await say('The well is dry.'); await expect(page.locator('.npcword')).toHaveCount(1); expect(await waits()).toBe(true); await page.locator('.npcword').click(); await expect(page.locator('.npcword')).toHaveCount(0); expect(await waits()).toBe(false);
  await say(); await expect(page.locator('.npcword')).toHaveCount(1); expect(await waits()).toBe(true); await expect(page.locator('.npcword')).toHaveCount(0, { timeout: 5000 }); expect(await waits()).toBe(false);
});

test('MD-212: whoever was just freed has left the map, and is still to be seen for as long as they speak; the name stands with the words', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, id = window.__cid = window.__pd.charOps.create('Wren'); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 1, hp: { max: 8, cur: 8 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 4, y: 4 }); t.submit('g/loot', { id: 'k', x: 5, y: 4, kind: 'npc', label: 'Bo (bound captive)', awake: true }); }); await page.waitForTimeout(900);
  await page.evaluate(() => window.__pdTable.submit('g/take', { id: 'k', key: 'c:' + window.__cid })); await expect(page.locator('.npcword b')).toHaveText('Bo'); await expect(page.locator('.npcword span')).toHaveText('Thank you!'); await expect(page.locator('.npcring.who')).toHaveText('B'); await page.waitForTimeout(500); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/freed.png` });
  await page.locator('.npcword').click(); await expect(page.locator('.npcring')).toHaveCount(0);
  await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'x', ev: { k: 'talk', w: 'x', say: { x: 4, y: 4, by: 'Wren', t: 'Hm.' } } })); await expect(page.locator('.npcring')).toHaveCount(1); await expect(page.locator('.npcring.who')).toHaveCount(0);
});
