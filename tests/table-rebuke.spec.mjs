// MD-293 (owner, 2027-01-01): Hellish Rebuke answers a blow, a Warlock's slots are spent freely, and heroes say something with their spells.
import { test, expect } from './helpers/app.mjs';
import { justMe, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { standing } from '../src/table/turns.js';
import { QUIPS, quipOf } from '../src/table/quips.js';
import { newQuips } from '../src/table/moments.js';
import { meOf } from '../src/table/botrun.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** Vex (player pa) at (2, 4), an orc at `x`, the orc's turn. */
const world = (x = 3) => { let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(30, 10)), label: 'T' }); g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', cls: 'Warlock', hp: { cur: 9, max: 9 }, speed: 30 } }, 'pa');
  g = red(red(g, 'g/place', { key: 'c:a', x: 2, y: 4 }), 'g/place', { key: 'm:Orc 1', x, y: 4 }); return red(red(g, 'g/enc', {}), 'g/init', { rolls: [{ key: 'm:Orc 1', total: 20 }, { key: 'c:a', total: 5 }] }); };
const blow = (g, o = {}) => red(g, 'g/elog', { text: 'Orc 1 hits Vex', ev: { k: 'hit', a: 'm:Orc 1', t: 'c:a', n: 5, ...o } }), id = g => g.events.at(-1).id, offer = (g, o = {}, a = 'pa') => red(g, 'g/rebuke', { key: 'c:a', by: 'm:Orc 1', ev: id(g), ...o }, a);

test('@quick a blow may be answered: by whoever was hurt, in reach and sight, with a reaction left, once a turn', () => {
  const g = blow(world()), on = offer(g); expect(on.oa).toMatchObject([{ reactor: 'c:a', mover: 'm:Orc 1', spell: 'Hellish Rebuke' }]); expect(offer(on)).toBe(on); expect(offer(g, {}, 'dm').oa).toHaveLength(1);
  expect(offer(g, {}, 'pb')).toBe(g); expect(offer(g, { ev: 'nothing' })).toBe(g); expect(offer(g, { key: 7 })).toBe(g); expect(offer(g, { key: 'm:Orc 1', by: 'c:a' })).toBe(g);
  for (const o of [{ k: 'miss', n: undefined }, { n: 0 }]) { const m = blow(world(), o); expect(offer(m)).toBe(m); }
  const edge = blow(world(14)), far = blow(world(15)); expect(offer(edge).oa).toHaveLength(1); expect(offer(far)).toBe(far);   // 60 ft and 65 ft
  const blind = red(g, 'g/cond', { key: 'c:a', name: 'blinded', on: true }); expect(blind).not.toBe(g); expect(red(blind, 'g/rebuke', { key: 'c:a', by: 'm:Orc 1', ev: id(g) }, 'pa')).toBe(blind);
});
test('@quick the offer outlives the turn of the blow, for a round at most; an opportunity attack does not', () => {
  const g = offer(blow(world())), next = red(g, 'g/endturn', {}); expect(next.enc.turn).toBe(1); expect(standing(next, next.oa[0])).toBe(true); expect(standing(next, { ...next.oa[0], spell: undefined })).toBe(false); expect(red(next, 'g/react', { id: next.oa[0].id, take: true }, 'pa').events.at(-1).w).toBe('Hellish Rebuke');
  expect(standing({ ...next, enc: { ...next.enc, round: 3 } }, next.oa[0])).toBe(false); expect(standing({ ...next, enc: { ...next.enc, phase: 'free' } }, next.oa[0])).toBe(false);
});
test('@quick taken, it costs the reaction and is told as a spell; let go, neither', () => {
  const g = offer(blow(world())), o = g.oa[0].id, yes = red(g, 'g/react', { id: o, take: true, level: 2 }, 'pa'), no = red(g, 'g/react', { id: o, take: false }, 'pa');
  expect(yes.oa).toEqual([]); expect(yes.reacted).toHaveProperty(['c:a']); expect(yes.events.at(-1)).toMatchObject({ k: 'spell', a: 'c:a', t: 'm:Orc 1', w: 'Hellish Rebuke', x: 'reaction, level 2 slot' }); expect(yes.elog.at(-1)).toBe('Vex answers Orc 1 with Hellish Rebuke.');
  expect(no.oa).toEqual([]); expect(no.reacted || {}).not.toHaveProperty(['c:a']); expect(no.events).toHaveLength(g.events.length);
  const again = blow(yes); expect(offer(again)).toBe(again);
});
test('@quick every phrase is short and clean, the same on every device, and not always the same', () => {
  for (const [k, l] of Object.entries(QUIPS)) { expect(l.length, k).toBeGreaterThan(1); expect(new Set(l).size, k).toBe(l.length); for (const t of l) { expect(t.length, t).toBeLessThanOrEqual(70); expect(t).not.toMatch(/\b(AC|DC|HP)\b|;|\bit'/); } }
  expect(quipOf('Vicious Mockery', 'e1')).toBe(quipOf('vicious mockery', 'e1')); expect(new Set(Array.from({ length: 40 }, (_, i) => quipOf('Vicious Mockery', 'p:' + i))).size).toBeGreaterThan(5); expect(quipOf('Tasha\'s Hideous Laughter', 'x')).toBeTruthy(); expect([quipOf('Fireball', 'x'), quipOf('constructor', 'x'), quipOf(undefined, 'x')]).toEqual(['', '', '']);
  const pos = { 'c:a': { x: 2, y: 4 } }, e = (i, o) => ({ id: i, k: 'spell', a: 'c:a', w: 'Command', ...o }), ev = [e('1'), e('2'), e('3', { a: 'm:Orc 1' }), e('4', { a: 'c:gone' }), e('5', { w: 'Fireball' })];
  expect(newQuips(ev, '1', pos, () => 'Vex')).toEqual([{ x: 2, y: 4, by: 'Vex', t: quipOf('Command', '2'), to: 'c:a', soft: true, quip: true }]); expect(newQuips(ev, null, pos, () => '')).toEqual([]); expect(newQuips(ev, 'gone', pos, () => '')).toEqual([]);
});
test('@quick a Warlock bot spends the last slots a Wizard keeps for a worse fight', () => {
  const base = world(4), g = { ...base, clock: { t: 10 * 3600, moon: 5 } }, shatter = { id: 's', name: 'Shatter', kind: 'area', time: 'action', slots: [2], level: 2, dmg: '3d8', type: 'thunder', save: 'con', dc: 13, shape: 'sphere', size: 10, range: 60 };
  const who = worn => { const pd = { bag: { characters: [{ id: 'a', hp: { cur: 9, max: 9 } }], init: { rows: [] } }, attacksOf: () => [], spellsOf: () => [shatter], worn: () => worn, monsterInfo: () => null }; return meOf(g, 'c:a', pd); };
  const a = who({ slots: .3 }), b = who({ slots: .3, pact: true }); expect(a.harm || []).toEqual([]); expect(b.harm).toMatchObject([{ name: 'Shatter', price: 3 }]);
});

const setup = async (app, page, { bot, width = 390, race, cls = 'Warlock', level = 1 }) => {
  await page.setViewportSize({ width, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await until(page, () => window.__pdTable.view().ready);
  const cid = await page.evaluate(async ({ bot, race, cls, level }) => { const P = await import('/src/table/party.js'), { encode, makeMap } = await import('/src/map/grid.js'), { loadMapRecord } = await import('/src/map/mappane.js'), { startSpells } = await import('/src/startkit.js'), t = window.__pdTable, pd = window.__pd, id = pd.charOps.create('Vex Ashdown');
    pd.charOps.edit(id, { class: cls, level, ...(race ? { species: race } : {}), stats: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(a => [a, { base: 16 }])), hp: { cur: 30, max: 30 } }); pd.charOps.edit(id, { spells: startSpells(pd.charOps.find(id)) }); pd.save();
    P.seatCharacter(t, pd.charOps.find(id), bot); t.submit('g/allowset', { quests: 'off', cast: 'off', beasts: 'off', pets: 'off', traps: 'off' }); loadMapRecord(t, { enc: encode(makeMap(12, 12, 'o')), unrevealed: [], secret: [], name: 'T' }); t.submit('g/map', { enc: encode(makeMap(12, 12, 'o')), label: 'T' }); t.submit('g/place', { key: 'c:' + id, x: 4, y: 5 }); t.submit('g/place', { key: 'm:Orc 1', x: 5, y: 5 });
    t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Orc 1', total: 20 }, { key: 'c:' + id, total: 5 }] }); return id; }, { bot, race, cls, level });
  const at = Date.now(); await page.waitForFunction(async () => (await import('/src/table/rebukerun.js')).looking(window.__pdTable.meta.roomId), null, { timeout: 8000, polling: 50 }); if (Date.now() - at < 300) await page.waitForTimeout(300); return cid;   // what happened before a device looked is not answered, and it looks by a clock: GitHub's computer was faster than that
};
const hit = (page, cid) => page.evaluate(cid => window.__pdTable.submit('g/elog', { text: 'Orc 1 hits Vex', ev: { k: 'hit', a: 'm:Orc 1', t: 'c:' + cid, n: 3 } }), cid), slots = (page, cid) => page.evaluate(async id => (await import('/src/characters.js')).slotsLeft(window.__pd.charOps.find(id)).join(''), cid);

for (const width of [390, 320]) test(`a hero played by hand is asked, at ${width} px; the flames cost a slot, and there are words with them`, async ({ app, page }) => {
  const cid = await setup(app, page, { bot: false, width }), was = Number((await slots(page, cid)).replace(/0+$/, '')); expect(was).toBe(1); await hit(page, cid);
  const cast = page.getByRole('button', { name: 'Cast Hellish Rebuke' }); await expect(cast).toBeVisible(); await expect(page.locator('#tabledrawer')).toContainText('can answer Orc 1 with Hellish Rebuke'); expect((await cast.boundingBox()).height).toBeGreaterThanOrEqual(44); await page.screenshot({ path: `test-results/shots/rebuke-ask-${width}.png` });
  await cast.click(); await expect(page.locator('.npcword')).toBeVisible(); await expect(page.locator('.npcword')).toContainText('Vex'); await page.waitForTimeout(350); await page.screenshot({ path: `test-results/shots/rebuke-say-${width}.png` });
  expect(await page.evaluate(async () => { const m = await import('/src/table/moments.js'); return { talking: m.talking(), held: m.readers(window.__pdTable).size, wide: document.documentElement.scrollWidth > innerWidth }; })).toEqual({ talking: false, held: 0, wide: false });
  expect(Number(await slots(page, cid))).toBe(0); const words = await page.evaluate(() => { const e = window.__pdTable.view().game.events.find(e => e.w === 'Hellish Rebuke' && e.k === 'spell'); return import('/src/table/quips.js').then(q => q.quipOf(e.w, e.id)); }); await expect(page.locator('.npcword')).toContainText(words);
  await expect(page.locator('.npcword')).toHaveCount(0, { timeout: 6000 }); await hit(page, cid); await page.waitForTimeout(500); await expect(cast).toHaveCount(0);
});
test('the blow was the last thing in that turn: the question is still there', async ({ app, page }) => {
  const cid = await setup(app, page, { bot: false }); await hit(page, cid); await until(page, () => window.__pdTable.view().game.oa.length > 0); await page.evaluate(() => { const t = window.__pdTable; if (t.view().game.enc.turn === 0) t.submit('g/endturn', {}); });
  await until(page, () => window.__pdTable.view().game.enc.turn === 1); await page.waitForTimeout(600); const cast = page.getByRole('button', { name: 'Cast Hellish Rebuke' }); await expect(cast).toBeVisible(); await cast.click(); await expect.poll(() => slots(page, cid)).toMatch(/^0/);
});
test('a bot answers by itself; a short rest brings the slot back', async ({ app, page }) => {
  const cid = await setup(app, page, { bot: true }); await hit(page, cid); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.events.some(e => e.k === 'spell' && e.w === 'Hellish Rebuke'))).toBe(true); expect(Number(await slots(page, cid))).toBe(0);
  expect(await page.evaluate(id => window.__pd.worn(id), cid)).toMatchObject({ pact: true }); await page.evaluate(id => window.__pd.charOps.rest(id, 'short'), cid); expect(Number(await slots(page, cid))).toBeGreaterThan(0);
});
test('a tiefling fighter has their own fire once, and a hero without the spell is not asked', async ({ app, page }) => {
  const cid = await setup(app, page, { bot: false, race: 'Tiefling', cls: 'Fighter', level: 3 }), first = await page.evaluate(id => [window.__pd.rebukeOf(id), window.__pd.castRebuke(id), window.__pd.rebukeOf(id)], cid);
  expect(first[0]).toMatchObject({ innate: true }); expect(first[1]).toMatchObject({ innate: true }); expect(first[2]).toBe(null);
  const f = await page.evaluate(() => { const o = window.__pd.charOps, id = o.create('Bo'); o.edit(id, { class: 'Fighter', level: 3 }); return window.__pd.rebukeOf(id); }); expect(f).toBe(null);
  expect(await page.evaluate(id => { const o = window.__pd.charOps; o.rest(id, 'long'); const up = !!window.__pd.rebukeOf(id); o.edit(id, { hp: { cur: 0, max: 30 } }); return [up, window.__pd.rebukeOf(id)]; }, cid)).toEqual([true, null]);
});
