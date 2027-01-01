// MD-59 (owner, 2026-12-24): orders to the party while bots play it: target this foe, stand, flee, explore over here, leave this way; by alignment some go their own way.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until, openSheet, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { heedOf } from '../src/rulesets/5e/nerve.js';
import { heeds, lingers, orderWords, pinPlan, planOf, whoIsDeaf } from '../src/table/orders.js';
import { plan } from '../src/table/bots.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** Three bots at x 5 to 7 and a person's Ann at x 4; foes as given; free movement, or a fight. */
function table(foes = [], map = makeMap(24, 9)) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(map), label: 'T' });
  g = { ...g, cards: Object.fromEntries('abcd'.split('').map((c, i) => [i ? 's' + c : 'ann', { ...(i ? { seat: true, bot: true } : {}), card: { cid: c, name: c.toUpperCase(), cls: 'Fighter', level: 1, hp: { cur: 10, max: 10 }, ac: 12, speed: 30, conds: [] } }])) };
  'abcd'.split('').forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c, x: 4 + i, y: 4 }); }); for (const [k, x, y] of foes) g = red(g, 'g/place', { key: 'm:' + k, x, y });
  g = red(g, 'g/enc', {}); return foes.length ? red(g, 'g/init', { rolls: [...'abcd'].map((c, i) => ({ key: 'c:' + c, total: 30 - i })).concat(foes.map(([k], i) => ({ key: 'm:' + k, total: 5 - i }))) }) : g;
}
const log = g => (g.elog || []).map(x => x.text || x).join('\n'), order = (g, d, a) => red(g, 'g/order', d, a);
const sword = { key: 'sword', label: 'Sword', reach: 5, range: 0 }, me = (key, o = {}) => ({ key, hp: 10, maxHp: 10, speed: 30, role: 'melee', attacks: [sword], powers: [], hands: [], ...o });

test('@quick target: only the DM\'s device, only a foe in sight; it ends with the foe, and with the fight', () => {
  const g = table([['Orc 1', 10, 4], ['Orc 2', 12, 7]]); expect(order(g, { k: 'foe', key: 'm:Orc 2' }, 'ann')).toBe(g); expect(order(g, { k: 'foe', key: 'm:Nobody' })).toBe(g); expect(order(g, { k: 'foe', key: 'c:a' })).toBe(g);
  const o = order(g, { k: 'foe', key: 'm:Orc 2', deaf: ['c:c', 'c:a', 'm:Orc 1'] }); expect(o.orders.foe).toBe('m:Orc 2'); expect(o.orders.deaf.foe).toEqual(['c:c']); expect(log(o)).toContain('Order: all on Orc 2.'); expect(log(o)).toContain('C has other ideas.'); expect(orderWords(o)).toBe('Target Orc 2');
  expect([heeds(o, 'c:b', 'foe'), heeds(o, 'c:c', 'foe')]).toEqual([true, false]); expect(red(o, 'g/down', { key: 'm:Orc 2' }).orders).toBe(null); expect(red(o, 'g/enc', { stop: true }).orders).toBe(null); expect(order(o, { k: 'off', what: 'foe' }).orders).toBe(null);
  const dark = makeMap(24, 9); setKind(dark, 12, 7, 'u'); const h = table([['Orc 1', 10, 4], ['Orc 2', 12, 7]], dark); expect(order(h, { k: 'foe', key: 'm:Orc 2' })).toBe(h);   // never one the party cannot see
});
test('@quick a bot goes for the target past a nearer foe; not away from one at its side when it is out of reach; who does not listen hits the nearest', () => {
  const at = (g, key) => { const s = plan(g, me(key), planOf(g, key)); return [(s.find(x => x.t === 'attack') || {}).target, (s.find(x => x.t === 'move') || { path: [] }).path.length]; };
  let g = table([['Orc 1', 9, 4], ['Orc 2', 10, 6]]); expect(at(g, 'c:d')[0]).toBe('m:Orc 1'); g = order(g, { k: 'foe', key: 'm:Orc 2', deaf: ['c:c'] }); expect(at(g, 'c:d')[0]).toBe('m:Orc 2'); expect(at(g, 'c:c')[0]).toBe('m:Orc 1');
  g = order(table([['Orc 1', 8, 4], ['Orc 2', 21, 4]]), { k: 'foe', key: 'm:Orc 2' }); expect(at(g, 'c:d')).toEqual(['m:Orc 1', 0]);
});
test('@quick stand: nobody breaks away, the vote is not asked, and a flight is called off; flee: at once, without a vote', () => {
  let g = table([['Orc 1', 8, 4]]); const hurt = me('c:d', { hp: 1 }), kinds = g => plan(g, hurt, planOf(g, 'c:d')).map(s => s.t); expect(kinds(g)).toContain('disengage'); g = order(g, { k: 'stand' }); expect(kinds(g)).toContain('attack'); expect(kinds(g)).not.toContain('disengage');
  for (const c of 'ab') g = red(g, 'g/down', { key: 'c:' + c }); expect(g.flight).toBe(null);
  let f = table([['Orc 1', 12, 4]]); expect(order(f, { k: 'flee' })).toBe(f); f = order(f, { k: 'flee', x: 0, y: 4, dir: 'w', deaf: ['c:c'] }); expect(f.flight).toMatchObject({ st: 'flee', at: { x: 0, y: 4, dir: 'w' } }); expect(log(f)).toContain('Order: flee, to the west.');
  expect([lingers(f, 'c:c'), lingers(f, 'c:b')]).toEqual([true, false]); expect(lingers({ ...f, enc: { ...f.enc, round: 2 } }, 'c:c')).toBe(false); expect(order(f, { k: 'stand' }).flight.st).toBe('stand');
});
test('@quick by alignment: the lawful always listen, the chaotic not always, and never does nobody', () => {
  expect(['lg', 'ln', 'n', 'ng', 'cg', 'ce', ''].map(a => heedOf({ alignment: a }))).toEqual([1, 1, .9, .9, .67, .67, 1]);
  const g = table(); expect(whoIsDeaf(g, () => 1, () => .99)).toEqual([]); expect(whoIsDeaf(g, k => k === 'c:c' ? .67 : 1, () => .8)).toEqual(['c:c']); expect(whoIsDeaf(g, () => 0, () => .5)).toEqual(['c:c', 'c:d']); expect(whoIsDeaf(red(g, 'g/allowset', { heed: 'all' }), () => 0, () => .5)).toEqual([]);
});
test('@quick a pin: only between fights, the search starts again; walked to in steps, through doors, and to the edge nearest an unseen spot', () => {
  const m = makeMap(24, 9); for (let y = 0; y < 9; y++) setKind(m, 12, y, y === 4 ? 'D' : 's'); let g = table([], m); g = { ...g, enc: { ...g.enc, idle: 9 } }; g = order(g, { k: 'pin', x: 20, y: 4 }); expect(g.enc.idle).toBe(0); expect(g.orders.go).toEqual({ k: 'pin', x: 20, y: 4 }); expect(order(g, { k: 'pin', x: 24, y: 4 })).toBe(g);
  const p = pinPlan(g, ['c:b', 'c:d'], () => ({ speed: 30 }), g.orders.go), d = p.steps.find(s => s.key === 'c:d'); expect(d.path.at(-1)).toMatchObject({ x: 11, y: 4 });
  const by = { ...g, pos: { ...g.pos, 'c:d': { ...g.pos['c:d'], x: 11, y: 4 } } }; expect(pinPlan(by, ['c:d'], () => ({ speed: 30 }), g.orders.go).steps).toEqual([{ key: 'c:d', door: { x: 12, y: 4, act: 'open' } }]);
  const there = { ...g, pos: { ...g.pos, 'c:d': { ...g.pos['c:d'], x: 19, y: 4 } } }; expect(pinPlan(there, ['c:d'], () => ({}), g.orders.go).done).toBe(true);
  const dark = makeMap(24, 9); for (let y = 0; y < 9; y++) for (let x = 15; x < 24; x++) setKind(dark, x, y, 'u'); expect(pinPlan(table([], dark), ['c:d'], () => ({ speed: 30 }), { x: 22, y: 7 }).goal).toEqual({ x: 14, y: 7 });
  const fight = table([['Orc 1', 12, 4]]); expect(order(fight, { k: 'pin', x: 2, y: 2 })).toBe(fight); expect(red(g, 'g/leave', {}).orders).toBe(null);
});
test('@quick MD-138: to the surface, or deep: it holds through fights and from place to place, until taken back, there, or all are down', () => {
  const g = table(), up = order(g, { k: 'head', to: 'up' }); expect(orderWords(up)).toBe('To the surface'); expect(log(up)).toContain('Order: go to the surface.'); expect(order(up, { k: 'head', to: 'up' })).toBe(up); expect(order(g, { k: 'head', to: 'sideways' })).toBe(g); expect(order(g, { k: 'head', to: 'up' }, 'ann')).toBe(g);
  expect(orderWords(order(up, { k: 'head', to: 'down' }))).toBe('Go deep'); expect(order(up, { k: 'off' }).orders).toBe(null); const way = order(up, { k: 'way', dir: 'n' }); expect(orderWords(way)).toBe('Leave north'); expect(orderWords(order(way, { k: 'off', what: 'go' }))).toBe('To the surface');
  const next = red(red(order(way, { k: 'pin', x: 9, y: 4 }), 'g/leave', {}), 'g/map', { enc: encode(makeMap(20, 9)), label: 'U' }); expect(next.orders).toMatchObject({ head: 'up', at: 'U' }); expect(next.orders.go).toBe(undefined);
  const there = order(red(next, 'g/enc', {}), { k: 'there' }); expect(there.orders).toBe(null); expect(log(there)).toContain('The party is on the surface.'); expect(order(g, { k: 'there' })).toBe(g);
  let f = red(up, 'g/place', { key: 'm:Orc 1', x: 12, y: 4 }); f = red(f, 'g/init', { rolls: [...[...'abcd'].map((c, i) => ({ key: 'c:' + c, total: 30 - i })), { key: 'm:Orc 1', total: 5 }] }); expect(f.enc.phase).toBe('combat'); expect(f.orders.head).toBe('up'); f = order(f, { k: 'foe', key: 'm:Orc 1' }); expect(orderWords(f)).toBe('Target Orc 1'); expect(orderWords(order(f, { k: 'off', what: 'foe' }))).toBe('To the surface');
});

test('@quick MD-269: an order for a place on the world map holds through fights and from place to place, until there, lost or taken back', () => {
  const at = (id, n, kind) => ({ id, place: kind, name: kind, at: [n, 0, 0], enc: '', ways: [] }), g = { ...table(), world: { w: 'a', here: 'p1', places: { p1: at('p1', 0, 'cave'), p2: at('p2', 1, 'street-market') } } }, to = order(g, { k: 'place', id: 'p2' });
  expect(orderWords(to)).toBe('Go to the street market'); expect(log(to)).toContain('Order: go to the street market.'); for (const id of ['p1', 'p9', 'constructor', 7]) expect(order(g, { k: 'place', id })).toBe(g); expect(order(to, { k: 'place', id: 'p2' })).toBe(to); expect(order(g, { k: 'place', id: 'p2' }, 'ann')).toBe(g);
  expect(order(to, { k: 'head', to: 'up' }).orders.place).toBe(undefined); expect(order(order(g, { k: 'head', to: 'up' }), { k: 'place', id: 'p2' }).orders.head).toBe(undefined); expect(order(to, { k: 'off', what: 'place' }).orders).toBe(null); expect(orderWords(order(order(to, { k: 'pin', x: 9, y: 4 }), { k: 'off', what: 'go' }))).toBe('Go to the street market');
  const next = red(red(to, 'g/leave', {}), 'g/map', { enc: encode(makeMap(20, 9)), label: 'U' }); expect(next.orders).toMatchObject({ place: { id: 'p2' }, at: 'U' }); const in2 = red(next, 'g/enc', {});
  const there = order(in2, { k: 'came' }); expect(there.orders).toBe(null); expect(log(there)).toContain('The party has come to the street market.'); expect(log(order(in2, { k: 'came', lost: true }))).toContain('The party knows no way to the street market from here.'); expect(order(g, { k: 'came' })).toBe(g);
  let f = red(to, 'g/place', { key: 'm:Orc 1', x: 12, y: 4 }); f = red(f, 'g/init', { rolls: [...[...'abcd'].map((c, i) => ({ key: 'c:' + c, total: 30 - i })), { key: 'm:Orc 1', total: 5 }] }); expect(f.enc.phase).toBe('combat'); expect(orderWords(f)).toBe('Go to the street market');
});

async function hall(app, page, w = 390, mode = 'auto') {
  await page.setViewportSize({ width: w, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  for (let i = 0; i < 3; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/mode', { pace: 'faster' }); t.submit('g/allowset', { heed: 'all', feats: 'off' }); });
  await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="DM decisions"]').selectOption(mode); await closeSheet(page);
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable;
    loadMapRecord(t, { enc: encode({ w: 20, h: 16, cells: Array(320).fill('o') }), unrevealed: [], secret: [], name: 'Old hall', entries: [{ x: 1, y: 8, name: 'In' }, { x: 18, y: 8, name: 'Out' }, { x: 9, y: 0, name: 'Up north' }] }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; window.__told = ''; window.__near = {}; t.on('state', () => { const g = t.view().game; if (!g.map || g.map.label !== 'Old hall') return; window.__told += (g.elog || []).map(x => x.text || x).join('|'); for (const [k, p] of Object.entries(g.pos)) if (k[0] === 'c' && Math.abs(p.x - 15) <= 2 && Math.abs(p.y - 13) <= 2) window.__near[k] = 1; });
    Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2, y: 7 + i })); });
}
const chip = page => page.locator('#tabledrawer [data-orderchip]'), word = page => chip(page).locator('> span').nth(1), told = page => page.evaluate(() => window.__told);
const tap = async (page, x, y) => { const b = await page.locator('#tabledrawer canvas[data-map]').boundingBox(); await page.mouse.click(b.x + (x + .5) * b.width / 20, b.y + (y + .5) * b.height / 16); };
for (const w of [390, 320]) test(`Full auto at ${w} px: a tap on the map sends the party there`, async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page, w); await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await expect(chip(page)).toBeVisible(); const r = await chip(page).boundingBox(); expect(r.height).toBeGreaterThanOrEqual(44); expect(r.x + r.width).toBeLessThanOrEqual(w);
  await expect(page.locator('#tabledrawer canvas[data-map]')).not.toHaveAttribute('data-fitting', ''); await tap(page, 15, 13); await page.locator('#tabledrawer .abtns').getByRole('button', { name: 'Explore here' }).click();
  await expect(word(page)).toHaveText('Explore there'); await page.screenshot({ path: `test-results/shots/md59-pin-${w}.png` });
  await expect.poll(() => page.evaluate(() => Object.keys(window.__near).length), { timeout: 20000 }).toBeGreaterThan(0); await expect(word(page)).toHaveText('Orders', { timeout: 10000 }); expect(await told(page)).toContain('Order: explore over there.');
});
test('Big moments: the way out is an order too, also with the question open whether to move on', async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page, 390, 'big'); await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await expect(page.locator('#tabledrawer [data-question] [data-decide="onward"]')).toBeVisible({ timeout: 40000 }); await chip(page).locator('select').selectOption('way:n'); await expect(word(page)).toHaveText('Leave north'); await page.screenshot({ path: 'test-results/shots/md59-way-390.png' });
  await expect.poll(() => told(page), { timeout: 20000 }).toContain('The party moves on, to the north.'); expect(await told(page)).toContain('Order: leave to the north.'); expect(await told(page)).not.toContain('Nothing new here');
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.map || {}).label || 'Old hall'), { timeout: 40000 }).not.toBe('Old hall'); await expect(word(page)).toHaveText('Orders', { timeout: 20000 });
});
test('Full auto in a fight: tap a foe, Target; the chip says so; Stand; Flee from the chip', async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page);
  await page.evaluate(() => { const t = window.__pdTable; window.__pd.bag.init = { round: 1, turn: 0, rows: ['Ogre 1', 'Ogre 2'].map(name => ({ name, total: 1, kind: 'npc', ac: 11, hp: { cur: 90, max: 90 } })) }; localStorage.setItem('md.table.automon', '0');
    t.submit('g/mode', { pace: 'slow' }); t.submit('g/place', { key: 'm:Ogre 1', x: 12, y: 8 }); t.submit('g/place', { key: 'm:Ogre 2', x: 14, y: 12 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [...Object.keys(t.view().game.pos)].map((key, i) => ({ key, total: key[0] === 'c' ? 20 - i : 1 })) }); });
  await expect(page.locator('#tabledrawer canvas[data-map]')).not.toHaveAttribute('data-fitting', ''); await tap(page, 14, 12); await page.locator('#tabledrawer .abtns').getByRole('button', { name: 'Target' }).click();
  await expect(word(page)).toHaveText('Target Ogre 2'); await page.screenshot({ path: 'test-results/shots/md59-target-390.png' });
  await chip(page).locator('select').selectOption('stand'); await expect(word(page)).toHaveText('Target Ogre 2, Stand');
  await chip(page).locator('select').selectOption('flee'); await expect(word(page)).toHaveText('Flee'); expect(await page.evaluate(() => window.__pdTable.view().game.flight.st)).toBe('flee');
  await expect.poll(() => told(page), { timeout: 60000 }).toContain('is out.');
});

test('MD-137: a button on the map lets the party show through it, and is solid again when they are elsewhere', async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page, 390); await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await expect(chip(page)).toBeVisible(); await expect(page.locator('#tabledrawer canvas[data-map]')).not.toHaveAttribute('data-fitting', '');
  const put = under => page.evaluate(under => { const t = window.__pdTable, g = t.view().game, c = document.querySelector('#tabledrawer canvas[data-map]').getBoundingClientRect(), r = document.querySelector('#tabledrawer [data-orderchip]').getBoundingClientRect(), k = c.width / g.map.w;
    const x = Math.floor((r.left + r.width / 2 - c.left) / k), y = Math.floor((r.top + r.height / 2 - c.top) / k), list = Object.keys(g.pos).filter(q => q[0] === 'c'), real = t.view.bind(t); window.__view = window.__view || real;
    t.view = () => { const v = window.__view(); return { ...v, game: { ...v.game, pos: Object.fromEntries(Object.entries(v.game.pos).map(([q, p]) => [q, q[0] !== 'c' ? p : { ...p, x: under ? x : x < g.map.w / 2 ? g.map.w - 2 : 1, y: under ? y : y - 12 + list.indexOf(q) }])) } }; }; }, under);
  const op = () => chip(page).evaluate(e => +getComputedStyle(e).opacity);
  await put(true); await expect.poll(op).toBeCloseTo(.3); await page.screenshot({ path: 'test-results/shots/md137-390.png' });
  await chip(page).locator('select').focus(); await expect.poll(op).toBe(1); await chip(page).locator('select').blur(); await expect.poll(op).toBeCloseTo(.3);
  await page.locator('#tabledrawer [data-viewchip] select').focus(); await page.locator('#tabledrawer [data-viewchip] select').selectOption('party'); await expect.poll(() => page.evaluate(() => document.activeElement.tagName)).not.toBe('SELECT');   // a choice made: not solid for ever
  await put(false); await expect.poll(op).toBe(1);
});
test('MD-156: told to leave with the XP still open and one hero in hand, everybody goes, and the XP is given first', async ({ app, page }) => {
  test.setTimeout(90000); await hall(app, page); await page.evaluate(() => { const t = window.__pdTable, k = Object.keys(t.view().game.pos)[0]; localStorage.setItem('md.table.automon', '0'); window.__xp = 0; t.on('state', () => { if ((t.view().game.events || []).some(e => e.k === 'xp')) window.__xp = 1; });
    t.submit('g/autoplay', { cid: k.slice(2), on: false }); t.submit('g/place', { key: 'm:Goblin 1', x: 15, y: 13 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: Object.keys(t.view().game.pos).map((key, i) => ({ key, total: 20 - i })) }); t.submit('g/down', { key: 'm:Goblin 1' }); });
  await until(page, () => { const g = window.__pdTable.view().game; return !!g.award && g.enc && g.enc.phase === 'free' && Object.values(g.cards).filter(c => !c.bot).length === 1; });
  await page.waitForTimeout(1500); expect(await page.evaluate(() => !!window.__pdTable.view().game.award), 'with a hero in hand the XP waits for its player').toBe(true); await chip(page).locator('select').selectOption('way:n');
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.map || {}).label || 'Old hall'), { timeout: 25000 }).not.toBe('Old hall'); expect(await told(page)).toContain('The party moves on, to the north.'); expect(await page.evaluate(() => window.__xp)).toBe(1);
});
