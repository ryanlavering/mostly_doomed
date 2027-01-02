// Owner, 2026-12-23: when three quiet rounds brought nothing new, the party walks out and arrives in a newly rolled scene: by itself in Full auto, offered in Big moments (docs/design/table-panel-mobile.md, section 12).
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, openSheet, closeSheet, until, justMe } from './helpers/table.mjs';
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
  const far = stretch(g, 'c:a', { x: 18, y: 1 }); expect(far.length).toBe(17); expect(far.at(-1)).not.toEqual({ x: 13, y: 1 }); expect(stretch({ ...g, pos: { 'c:a': { x: 1, y: 1, sz: 1 }, 'c:b': { x: 5, y: 1, sz: 1 } } }, 'c:a', { x: 5, y: 1 }).at(-1)).not.toEqual({ x: 5, y: 1 }); expect(stretch(g, 'c:a', { x: 1, y: 1 })).toEqual([]);   // the whole way in one go (MD-40), and never onto a friend
});

test('@quick a short rest on the way, a long one when somebody alive is spent', async () => {
  const { spentOf } = await import('../src/resources.js'), { restFor } = await import('../src/table/scenepane.js');
  const ch = (cls, o = {}) => ({ id: 'x', system: '5e', class: cls, level: 1, stats: {}, hitDie: 8, hp: { max: 10, cur: 10 }, ...o });
  expect(spentOf(ch('Fighter'))).toBe(''); expect(spentOf(ch('Fighter', { hp: { max: 10, cur: 0 } }))).toBe('out of hit points'); expect(spentOf(ch('Fighter', { pools: { secondwind: 1 } }))).toBe('');
  expect(spentOf(ch('Wizard', { slots: { used: { 1: 1 } } }))).toBe(''); expect(spentOf(ch('Wizard', { slots: { used: { 1: 2 } } }))).toBe('out of spell slots'); expect(spentOf(ch('Warlock', { slots: { used: { 1: 1 } } }))).toBe('');   // pact slots come back on a short rest
  expect(spentOf(ch('Fighter', { hp: { max: 10, cur: 4 } }))).toBe(''); expect(spentOf(ch('Fighter', { hp: { max: 10, cur: 4 }, hdUsed: 1 }))).toBe('hurt and out of Hit Dice'); expect(spentOf(ch('Barbarian', { pools: { rage: 2 } }))).toBe('out of Rages');
  expect(spentOf(ch('Paladin', { pools: { layonhands: 5 } }))).toBe('');   // hit points to hand out: gone in nearly every fight, and each time the party slept a night
  const g = { cards: { a: { card: { cid: 'a', name: 'Ann' } }, b: { card: { cid: 'b', name: 'Bob' } } }, dying: {} }, pd = { spent: c => c === 'b' ? 'out of spell slots' : '' };
  expect(restFor(g, pd)).toEqual({ kind: 'long', why: 'Bob is out of spell slots: the party takes a long rest.' }); expect(restFor({ ...g, dying: { 'c:b': { st: 'dead' } } }, pd)).toEqual({ kind: 'short' });
});

test('@quick MD-220: by day only a short rest, unless half of the living are down; from 8 in the evening a night when somebody is worn, past midnight always; the house rule brings the old way back', async () => {
  const { wornOf } = await import('../src/resources.js'), { restFor } = await import('../src/table/scenepane.js'), ch = (cls, o = {}) => ({ id: 'x', system: '5e', class: cls, level: 1, stats: {}, hitDie: 8, hp: { max: 10, cur: 10 }, ...o });
  expect(wornOf(ch('Fighter'))).toEqual({ down: false, tired: false, slots: 1 }); expect(wornOf(ch('Fighter', { hp: { max: 10, cur: 4 } }))).toMatchObject({ down: false, tired: true }); expect(wornOf(ch('Fighter', { hp: { max: 10, cur: 4 }, hdUsed: 1 })).down, 'patched up to little, and no Hit Dice').toBe(true); expect(wornOf(ch('Fighter', { hp: { max: 10, cur: 0 } })).down).toBe(true);
  expect(wornOf(ch('Wizard', { slots: { used: { 1: 1 } } }))).toEqual({ down: false, tired: true, slots: .5 }); expect(wornOf(ch('Warlock', { slots: { used: { 1: 1 } } })).slots).toBe(1);
  const H = 3600, cards = Object.fromEntries(['Ann', 'Bob', 'Cat', 'Dan'].map(n => [n, { card: { cid: n, name: n } }])), at = (h, down = '', tired = '', o = {}) => restFor({ cards, dying: {}, clock: { t: h * H, moon: 5 }, ...o }, { spent: c => tired.includes(c[0]) ? 'out of spell slots' : '', worn: c => ({ down: down.includes(c[0]), tired: (down + tired).includes(c[0]), slots: 1 }) });
  expect(at(10)).toEqual({ kind: 'short' }); expect(at(10, '', 'B')).toEqual({ kind: 'short', why: 'Bob is out of spell slots, but the day is not over: the party takes a short rest.' }); expect(at(19.9, '', 'B').kind).toBe('short'); expect(at(20, '', 'B')).toEqual({ kind: 'long', why: 'Night has fallen, and Bob is out of spell slots: the party takes a long rest.' }); expect(at(44).kind, '8 in the evening, nobody worn').toBe('short');
  expect(at(10, 'A').kind).toBe('short'); expect(at(10, 'AB')).toEqual({ kind: 'long', why: 'Half the party cannot go on like this: the party takes a long rest.' }); expect(at(10, 'A', '', { dying: { 'c:Cat': { st: 'dead' }, 'c:Dan': { st: 'dead' } } }).kind, 'the dead do not count').toBe('long'); expect(at(10, 'A', '', { dying: { 'c:Bob': { st: 'stable' } } }).kind).toBe('long');
  expect(at(26)).toEqual({ kind: 'long', why: 'It is past midnight: the party takes a long rest.' }); expect(at(29).kind).toBe('short'); expect(at(10, '', 'B', { allow: { nights: 'spent' } })).toEqual({ kind: 'long', why: 'Bob is out of spell slots: the party takes a long rest.' });
});
test('@quick MD-220: by day a slot is dearer while the fight goes well, and is spent as ever when it does not, at night, or by the house rule', async () => {
  const { thriftOf, heroHarm } = await import('../src/table/castplan.js'), card = (cid, cur) => [cid, { card: { cid, name: cid, hp: { cur, max: 20 } } }], world = (hp, o = {}) => ({ clock: { t: 36000, moon: 5 }, cards: Object.fromEntries(hp.map((n, i) => card('h' + i, n))), pos: { 'm:Orc 1': { x: 1, y: 1 }, ...Object.fromEntries(hp.map((_, i) => ['c:h' + i, { x: i, y: 3 }])) }, dying: {}, enc: { phase: 'combat', down: {} }, ...o }), orc = n => ({ 'm:Orc 1': n });
  expect(thriftOf(world([20, 20]), orc(15))).toBe(2); expect(thriftOf(world([20, 20]), orc(60)), 'a big one').toBe(1); expect(thriftOf(world([10, 10]), orc(15)), 'half gone').toBe(1); expect(thriftOf(world([20, 20], { dying: { 'c:h1': { st: 'dying' } } }), orc(5))).toBe(1);
  expect(thriftOf(world([20, 20], { clock: { t: 21 * 3600, moon: 5 } }), orc(15)), 'they sleep soon').toBe(1); expect(thriftOf(world([20, 20], { clock: null }), orc(15))).toBe(1); expect(thriftOf(world([20, 20], { allow: { nights: 'spent' } }), orc(15))).toBe(1);
  const bolt = [{ id: 'mm', name: 'Magic Missile', kind: 'sure', time: 'action', level: 1, slots: [1], dmg: '3d4+3' }]; expect([1, 2].map(k => heroHarm(bolt, [], true, k)[0].price)).toEqual([4, 8]);
});

async function table(app, page, mode, n = 2) {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  for (let i = 0; i < n; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'fast' }));
  await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="DM decisions"]').selectOption(mode); await closeSheet(page);
  // an open hall with nothing in it, the way in on the left and another way out on the right
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable;
    loadMapRecord(t, { enc: encode({ w: 24, h: 6, cells: Array(24 * 6).fill('o') }), unrevealed: [], secret: [], name: 'Old hall', entries: [{ x: 1, y: 2, name: 'In' }, { x: 22, y: 2, name: 'Out' }] }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2, y: 1 + i })); t.submit('g/enc', {});
    window.__right = 0; window.__told = ''; window.__rests = []; t.on('state', () => { const g = t.view().game; if (g.rest && window.__rests.at(-1) !== g.rest.kind) window.__rests.push(g.rest.kind); if (g.map && g.map.label === 'Old hall') { for (const p of Object.values(g.pos)) window.__right = Math.max(window.__right, p.x); window.__told += (g.elog || []).map(x => x.text || x).join('|'); } }); });
}
const label = page => page.evaluate(() => { const g = window.__pdTable.view().game; return g.map && g.map.label; });
const arrived = page => expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.map && g.map.label !== 'Old hall' && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2 && !!g.enc; }), { timeout: 90000 }).toBe(true);
const ask = page => page.locator('#tabledrawer [data-question] [data-decide="onward"]');

test('Full auto: with nothing left here the party walks to the other way out and arrives in a new scene', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'auto'); await page.evaluate(() => localStorage.setItem('md.table.tough', 'easy')); await arrived(page); expect(await page.evaluate(() => localStorage.getItem('md.table.tough'))).toBe('easy');   // moving on keeps the danger as it was set
  const s = await page.evaluate(() => [window.__right, window.__told]); expect(s[0]).toBeGreaterThanOrEqual(20); expect(s[1]).toContain('The party moves on, to the east.'); expect(s[1]).not.toMatch(/\bOut\b/); expect(await page.evaluate(() => window.__rests)).toEqual(['short']); await expect(ask(page)).toHaveCount(0); await shot(page, 'onward-auto-390x700');
});
for (const [what, act] of [['a character is taken over', () => { const t = window.__pdTable; t.submit('g/autoplay', { cid: Object.values(t.view().game.cards)[0].card.cid, on: false }); }], ['Big moments is chosen', () => { const t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'big'); t.emit('state'); }]]) test(`Full auto: the party is already on its way out when ${what}: it stays`, async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'auto'); await expect.poll(() => page.evaluate(() => (window.__told || '').includes('The party moves on')), { timeout: 60000, intervals: [100] }).toBe(true);
  await page.evaluate(act); await page.waitForTimeout(12000); expect(await label(page)).toBe('Old hall'); await expect(page.locator('.sceneveil')).toHaveCount(0);
});
test('Big moments: it is offered and waits; Keep exploring is asked once', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'big'); await expect(ask(page)).toContainText('Nothing new here. Go on', { timeout: 40000 }); await shot(page, 'onward-ask-390x700');
  // all heights in one look: the panel is drawn anew as time passes, and a button held from before has no box
  await expect.poll(() => ask(page).getByRole('button').evaluateAll(bs => bs.length && Math.min(...bs.map(b => b.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(40);
  await page.waitForTimeout(6000); await expect(ask(page)).toBeVisible(); expect(await label(page)).toBe('Old hall');
  await ask(page).getByRole('button', { name: 'Keep exploring' }).click(); await page.waitForTimeout(9000); await expect(ask(page)).toHaveCount(0); expect(await label(page)).toBe('Old hall');
});
test('Big moments: Next place goes, also when the page was reloaded with the question open', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'big'); await expect(ask(page)).toBeVisible({ timeout: 40000 });
  await page.reload(); await app.ready();
  await expect(ask(page)).toBeVisible({ timeout: 40000 }); await ask(page).getByRole('button', { name: 'Next place' }).click(); await arrived(page);
});
test('MD-199: after a fight the first button walks on to the next place; nothing offers to start somewhere else', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page, 'manual'); await page.evaluate(() => { const t = window.__pdTable, k = Object.keys(t.view().game.pos)[0]; t.submit('g/place', { key: 'm:Rat', x: 6, y: 5 }); t.submit('g/init', { rolls: [{ key: k, total: 20 }, { key: 'm:Rat', total: 1 }] }); t.submit('g/down', { key: 'm:Rat' }); });
  const row = page.locator('#tabledrawer [data-now]'), go = row.getByRole('button', { name: 'Next place', exact: true });
  await until(page, () => !!window.__pdTable.view().game.award); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/award', { id: t.view().game.award.id, total: 0 }); });
  await expect(async () => { const x = row.getByRole('button', { name: 'Keep exploring', exact: true }); if (await x.count()) await x.click({ timeout: 1000 }).catch(() => {}); await expect(go).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 40000 });
  await expect(go).toHaveClass(/primary/); await expect(page.getByRole('button', { name: 'Next adventure' })).toHaveCount(0); await shot(page, 'moveon-390x700'); await go.click(); await arrived(page); expect(await page.evaluate(() => window.__right)).toBeGreaterThanOrEqual(20);
});
for (const [w, h] of [[390, 700], [320, 640], [1280, 800]]) test(`${w}x${h}: the danger slider on the scene card: starts at Hard, stays where it is put, is not rolled`, async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); const card = page.locator('#tabledrawer [data-key="sceneroll"]'), row = card.locator('[data-tough]'), dial = row.locator('input');
  await expect(row).toContainText('Danger'); await expect(row).toContainText('Hard'); await dial.focus(); await page.keyboard.press('ArrowRight'); await expect(row).toContainText('Deadly');
  await card.locator('[data-rollall]').click(); await page.waitForTimeout(800); await expect(row).toContainText('Deadly', { timeout: 15000 }); await row.scrollIntoViewIfNeeded(); await shot(page, `danger-${w}x${h}`);
  const box = await row.evaluate(r => { const o = r.querySelector('output'), d = document.querySelector('#tabledrawer'); return [r.querySelector('input').getBoundingClientRect().height, o.scrollWidth - o.clientWidth, d.scrollWidth - d.clientWidth]; }); expect(box[0]).toBeGreaterThanOrEqual(40); expect(box[1]).toBeLessThanOrEqual(1); expect(box[2]).toBeLessThanOrEqual(1);
  expect(await page.evaluate(async () => (await import('/src/table/tough.js')).toughNow())).toBe(2);
});

test('MD-289: the roll for initiative is asked for again when the fight still waits for it', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable, cid = Object.values(t.view().game.cards)[0].card.cid, real = t.submit.bind(t); window.__asked = 0; t.submit = (k, d) => k === 'g/init' && !window.__asked++ ? false : real(k, d);
    localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.submit('g/map', { enc: encode(makeMap(12, 10)), label: 'Yard' }); t.submit('g/place', { key: 'c:' + cid, x: 2, y: 2 }); t.submit('g/place', { key: 'm:Goblin 1', x: 9, y: 7 }); t.submit('g/enc', {}); });
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; }); expect(await page.evaluate(() => window.__asked)).toBeGreaterThanOrEqual(2);
});
