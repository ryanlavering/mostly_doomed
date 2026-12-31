// MD-203: bots learn the spells a new level has room for, and cast Shield of Faith, Divine Favor, Hunter's Mark and Mass Healing Word with their bonus action.
import { test, expect } from './helpers/app.mjs';
import { auraWith } from '../src/table/spells.js';
import { catchesDue, layCatches, fromGround } from '../src/table/mire.js';
import { openTable, justMe } from './helpers/table.mjs';
import { spellAc, spellPlus, spellsOn, markMoves, tickBoons } from '../src/table/boons.js';
import { cleanBoons } from '../src/table/powers.js';
import { spellTargets, spellWhy, manyAt } from '../src/table/spells.js';
import { moreSpells, startSpells } from '../src/startkit.js';
import { settle } from '../src/rulesets/5e/settle.js';
import { plan } from '../src/table/bots.js';
import { playTurn, acOfKey } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const hero = (id, cls, hp = 20) => ({ id, name: id.toUpperCase(), system: '5e', class: cls, level: 5, stats: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 }, hp: { cur: hp, max: 20 }, items: [], active: {} });
function fight(chars, orcs) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(chars.map(c => ['s' + c.id, { seat: true, bot: true, card: { cid: c.id, name: c.name, cls: c.class, level: 5, hp: { ...c.hp }, ac: 12, speed: 30, conds: [] } }])) };
  chars.forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.id, x: 1 + i, y: 1 }); }); orcs.forEach((x, i) => { g = red(g, 'g/place', { key: `m:Orc ${i + 1}`, x, y: 1 }); });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: [...chars.map((c, i) => ({ key: 'c:' + c.id, total: 30 - i })), ...orcs.map((_, i) => ({ key: `m:Orc ${i + 1}`, total: 5 - i }))] });
}
const S = (name, boon, more = {}) => ({ id: name, name, level: 1, time: 'bonus', range: 60, conc: true, ends: '', kind: 'boon', boon, many: 1, slots: [1], ...more });
const SHIELD = S('Shield of Faith', 'shield-of-faith'), FAVOR = S('Divine Favor', 'divine-favor', { range: 0 }), MARK = S('Hunter’s Mark', 'hunters-mark', { range: 90, foe: true }), MASS = { id: 'mass', name: 'Mass Healing Word', level: 3, time: 'bonus', range: 60, ends: '', kind: 'heal', many: 6, dice: '1d4+3', per: { n: 1, sides: 4, plus: 0 }, slots: [3] };
const AXE = { key: 'atk:x', label: 'Axe', reach: 5, bonus: 20, dmg: '1d8+3', type: 'slashing' };
function world(chars, orcs, spells, slots = 3) {
  let g = fight(chars, orcs); const ops = [], said = [], find = id => chars.find(c => c.id === id), key = 'c:' + chars[0].id;
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); if (g !== o) ops.push([k, d]); return g !== o; } };
  const pd = { attacksOf: () => [AXE], handsOf: () => [], bag: { characters: chars, init: { rows: orcs.map((_, i) => ({ name: `Orc ${i + 1}`, hp: { cur: 50, max: 50 }, ac: 5 })) } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Claw', reach: 5, toHit: 3, damage: '1d6', type: 'slashing' }] }),
    healFor: () => ({ kind: 'slot', left: slots }), spellsOf: id => id === chars[0].id ? spells : [], castNow: (_c, id) => { slots--; return { ok: true, level: spells.find(s => s.id === id).level }; }, healChar: (id, k) => { const h = find(id).hp; h.cur = Math.min(h.max, h.cur + k); return true; } };
  return { t, pd, ops, said, find, key, turn: () => playTurn(t, g, key, pd, { rng: () => .5, isDM: true, say: x => said.push(x) }), did: k => ops.filter(o => o[0] === k).map(o => o[1]), get slots() { return slots; }, get g() { return g; }, set g(v) { g = v; } };
}

test('@quick MD-203: the three spells on the table: whom they reach, what they add, and that a snapshot keeps them', () => {
  let g = fight([hero('r1', 'Ranger'), hero('r2', 'Fighter')], [3, 4]); const pd = { bag: { characters: [], init: { rows: [] } }, monsterInfo: () => null };
  expect(red(g, 'g/boon', { key: 'c:r1', name: 'hunters-mark', on: ['c:r2'] })).toBe(g); expect(red(g, 'g/boon', { key: 'c:r1', name: 'shield-of-faith', on: ['m:Orc 1'] })).toBe(g); expect(red(g, 'g/boon', { key: 'c:r1', name: 'divine-favor', on: ['c:r2'] })).toBe(g);
  g = red(g, 'g/boon', { key: 'c:r1', name: 'shield-of-faith', on: ['c:r2'] }); expect(spellAc(g, 'c:r2')).toBe(2); expect(acOfKey(g, 'c:r2', pd)).toBe(14); expect(acOfKey(g, 'c:r1', pd)).toBe(12);
  g = red(g, 'g/boon', { key: 'c:r1', name: 'hunters-mark', on: ['m:Orc 1'] }); g = red(g, 'g/boon', { key: 'c:r1', name: 'hunters-mark', on: ['m:Orc 2'] });   // one at a time
  expect(spellsOn(g, 'm:Orc 1')).toEqual({}); expect(g.events.at(-1).w).toBe('marks Orc 2'); expect(spellPlus(g, 'c:r1', 'm:Orc 2', AXE)).toEqual([{ damage: '1d6', type: 'slashing', why: "Hunter's Mark" }]);
  expect(spellPlus(g, 'c:r2', 'm:Orc 2', AXE)).toEqual([]); expect(spellPlus(g, 'c:r1', 'm:Orc 1', AXE)).toEqual([]); expect(spellPlus(g, 'c:r1', 'm:Orc 2', { ...AXE, spell: true })).toEqual([]);
  expect(cleanBoons(JSON.parse(JSON.stringify(g.boons)))).toEqual(g.boons); expect(spellTargets(g, 'c:r1', MARK).map(x => x.k)).toEqual(['m:Orc 1', 'm:Orc 2']); expect(manyAt(MASS, 5)).toBe(6);
  expect(markMoves(g, 'c:r1')).toBe(false); expect(spellWhy(g, 'c:r1', { ...MARK, slots: [] })).toMatch(/slot left/); g = red(g, 'g/down', { key: 'm:Orc 2' }); expect(markMoves(g, 'c:r1')).toBe(true); expect(spellWhy(g, 'c:r1', { ...MARK, slots: [] })).toBe('');
});

test("@quick MD-203: a ranger marks the foe it strikes, a hit does d6 more, and the mark moves on without a slot when that foe falls", async () => {
  const w = world([hero('r3', 'Ranger')], [2, 3], [MARK]); await w.turn();
  expect(w.did('g/cast').map(c => [c.name, c.time])).toEqual([['Hunter’s Mark', 'bonus']]); expect(w.did('g/boon')[0]).toMatchObject({ name: 'hunters-mark', on: ['m:Orc 1'] }); expect(w.said.join()).toContain("(Hunter's Mark)"); expect(w.slots).toBe(2);
  MARK.ends = 'Hunter’s Mark'; w.g = red(w.g, 'g/down', { key: 'm:Orc 1' }); w.g = { ...w.g, enc: { ...w.g.enc, turn: 0, round: 2, acts: {} }, use: {} }; w.ops.length = 0;
  while (w.g.enc.order[w.g.enc.turn] !== w.key) w.g = { ...w.g, enc: { ...w.g.enc, turn: w.g.enc.turn + 1 } };
  await w.turn(); MARK.ends = ''; expect(w.did('g/cast')).toEqual([]); expect(w.did('g/boon')[0]).toMatchObject({ on: ['m:Orc 2'] }); expect(w.slots).toBe(2);
});

test('@quick MD-203: a paladin calls on divine favor before the blow; a cleric shields whoever has a foe at their side', async () => {
  const p = world([hero('p1', 'Paladin')], [2, 3], [FAVOR, SHIELD]); await p.turn(); expect(p.did('g/boon')[0]).toMatchObject({ name: 'divine-favor', on: ['c:p1'] }); expect(p.said.join()).toMatch(/plus \d radiant \(Divine Favor\)/);
  const c = world([hero('k1', 'Cleric'), hero('k2', 'Fighter', 14)], [3, 9], [SHIELD]); await c.turn(); expect(c.did('g/boon')[0]).toMatchObject({ name: 'shield-of-faith', on: ['c:k2'] });
  const last = world([hero('k3', 'Cleric'), hero('k4', 'Fighter')], [3, 9], [SHIELD], 1); await last.turn(); expect(last.did('g/boon')).toEqual([]);   // the last slot stays for healing
  const busy = world([hero('k5', 'Cleric'), hero('k6', 'Fighter')], [3, 9], [{ ...SHIELD, ends: 'Bless' }]); await busy.turn(); expect(busy.did('g/boon')).toEqual([]);   // it concentrates already
});

test('@quick MD-203: Mass Healing Word when three are badly hurt; one hurt friend is no reason', async () => {
  const w = world([hero('h1', 'Cleric', 9), hero('h2', 'Fighter', 6), hero('h3', 'Rogue', 8)], [20], [MASS]); await w.turn();
  expect(w.did('g/cast')[0]).toMatchObject({ name: 'Mass Healing Word', time: 'bonus', level: 3 }); expect(['h1', 'h2', 'h3'].map(id => w.find(id).hp.cur)).toEqual([15, 12, 14]);
  const one = world([hero('h4', 'Cleric'), hero('h5', 'Fighter', 9), hero('h6', 'Rogue')], [20], [MASS]); await one.turn(); expect(one.did('g/cast').map(c => c.name)).not.toContain('Mass Healing Word');
});

test('@quick MD-203: the sheet\'s concentration, with the book\'s curly apostrophe, keeps the mark', () => {
  const w = world([hero('q1', 'Ranger')], [2], []); const c = w.find('q1'); c.active = { 'conc:Hunter’s Mark': true }; w.pd.charOps = { find: w.find, edit: (id, p) => Object.assign(w.find(id), p), setConcentration: (id, x) => { w.find(id).active = x ? { ['conc:' + x]: true } : {}; } };
  w.t.submit('g/boon', { key: 'c:q1', name: 'hunters-mark', on: ['m:Orc 1'] }); const laid = new Set(), tick = () => tickBoons(w.t, w.g, 'dm', true, w.pd, laid, () => {});
  tick(); tick(); expect(spellsOn(w.g, 'm:Orc 1')['hunters-mark']).toBeTruthy(); c.active = {}; tick(); expect(w.g.boons).toEqual({});
});

test('@quick MD-203: a new level brings spells: up to what the class has room for, and no further', () => {
  const names = ch => moreSpells(ch).map(s => s.name), ch = (cls, level, spells = []) => ({ ...hero('l', cls), level, spells });
  expect(names(ch('Paladin', 1))).toEqual([]); expect(startSpells(ch('Paladin', 1))).toEqual([]); expect(names({ ...ch('Paladin', 2), stats: { cha: 14 } })).toEqual(['Divine Favor', 'Shield of Faith', 'Cure Wounds']); expect(names(ch('Ranger', 2))).toEqual(['Hunter’s Mark', 'Cure Wounds']);
  const one = ch('Cleric', 1), young = startSpells(one); expect(young.filter(s => s.prepared).map(s => s.name)).toEqual(['Cure Wounds', 'Healing Word', 'Guiding Bolt', 'Bless']); expect(names({ ...one, spells: young })).toEqual([]);
  const five = { ...ch('Cleric', 5, young) }; expect(names(five)).toEqual(['Mass Healing Word', 'Spirit Guardians', 'Spiritual Weapon', 'Hold Person']); const s = settle(five); expect(s.words).toContain('Mass Healing Word'); expect(moreSpells({ ...five, ...s.patch })).toEqual([]);
  expect(names(ch('Wizard', 5)).slice(0, 2)).toEqual(['Fireball', 'Shatter']); expect(names(ch('Sorcerer', 3, startSpells(ch('Sorcerer', 1))))).toEqual(['Shatter', 'Burning Hands']); expect(names({ ...ch('Cleric', 5), system: 'pf2' })).toEqual([]);
});

const SPIRITS = { id: 'sg', name: 'Spirit Guardians', level: 3, time: 'action', range: 0, conc: true, ends: '', kind: 'boon', boon: 'spirit-guardians', around: 15, many: 1, save: 'wis', dc: 13, dmg: '3d8', type: 'radiant', half: true, per: { n: 1, sides: 8, plus: 0 }, slots: [3] };
test('@quick MD-235: a cleric among two foes calls up guardian spirits, not for one of two, nor when a slot has to stay for healing', async () => {
  const w = world([hero('sg1', 'Cleric'), hero('sg2')], [3, 4], [SPIRITS]); await w.turn(); expect(w.did('g/cast')).toEqual([expect.objectContaining({ name: 'Spirit Guardians', level: 3 })]); expect(w.g.map.mire).toMatchObject([{ by: 'c:sg1', dmg: '3d8', type: 'radiant', dc: 13 }]);
  expect(spellTargets(w.g, 'c:sg1', SPIRITS)).toEqual([{ k: 'c:sg1', d: 0 }]); expect(spellWhy({ ...w.g, enc: { ...w.g.enc, acts: {} } }, 'c:sg1', SPIRITS)).toBe('It is still on.'); expect(auraWith(SPIRITS, 4)).toEqual({ dc: 13, dmg: '4d8', type: 'radiant' });
  expect(catchesDue(w.g), 'it is the turn of a friend').toEqual([]); w.t.submit('g/endturn', {}); expect(catchesDue(w.g).map(x => x.key)).toEqual(['m:Orc 1']); layCatches(w.t, w.g, () => 9); expect(w.g.tpl).toMatchObject([{ by: 'c:sg1', on: 'm:Orc 1', n: 9 }]); expect(fromGround(w.g.tpl[0]), 'the turn waits for it').toBe(true);
  const far = world([hero('sg3', 'Cleric')], [3, 20], [SPIRITS]); await far.turn(); expect(far.did('g/cast')).toEqual([]); const last = world([hero('sg4', 'Cleric')], [3, 4], [SPIRITS], 1); await last.turn(); expect(last.did('g/cast')).toEqual([]);
});

test('MD-203: the real sheet knows the spells it learned', async ({ page, app }) => {
  await app.open({ query: 'tablenet=loopback' }); const r = await page.evaluate(() => {
    const pd = window.__pd, out = {}; for (const [cls, level] of [['Paladin', 2], ['Ranger', 2], ['Cleric', 6]]) {
      const id = pd.charOps.create(cls); pd.charOps.edit(id, { class: cls, level, stats: { wis: { base: 16 }, cha: { base: 14 } }, hp: { cur: 20, max: 20 } }); for (let i = 0; i < 5 && pd.settle(id); i++);
      out[cls] = pd.spellsOf(id).filter(s => s.time === 'bonus' && (s.boon || s.many === 6)).map(s => [s.name, s.boon || s.dice]);
    } return out; });
  expect(r.Paladin).toEqual([['Divine Favor', 'divine-favor'], ['Shield of Faith', 'shield-of-faith']]); expect(r.Ranger).toEqual([['Hunter’s Mark', 'hunters-mark']]);
  expect(r.Cleric).toContainEqual(['Mass Healing Word', expect.stringMatching(/^1d4\+\d+$/)]); expect(r.Cleric).toContainEqual(['Shield of Faith', 'shield-of-faith']);
});

for (const [spell, cls, level] of [['Hunter’s Mark', 'Ranger', 2], ['Mass Healing Word', 'Cleric', 5]]) test(`MD-203 on a phone: a person casts ${spell} from the palette`, async ({ page, app }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const [c, f] = await page.evaluate(([enc, spell, cls, level]) => { const o = window.__pd.charOps, t = window.__pdTable, mk = (name, cls, x) => { const id = o.create(name); o.edit(id, { class: cls, level, stats: { str: 14, dex: 12, con: 12, int: 10, wis: 16, cha: 10 }, hp: { max: 30, cur: 5 }, ...x }); return id; }, ids = [mk('Wren', cls, { spells: [{ id: 's1', name: spell, mode: 'known', prepared: true }] }), mk('Holt', 'Fighter', {})];
    t.submit('g/map', { enc, label: 'T' }); for (const id of ids) t.submit('g/seat', { bot: false, card: { cid: id, name: o.find(id).name, cls: o.find(id).class, level, hp: { max: 30, cur: 5 }, speed: 30 } });
    ids.forEach((id, i) => t.submit('g/place', { key: 'c:' + id, x: 1 + i, y: 1 })); t.submit('g/place', { key: 'm:Orc 1', x: 9, y: 1 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + ids[0], total: 20 }, { key: 'c:' + ids[1], total: 15 }, { key: 'm:Orc 1', total: 5 }] }); return ids; }, [encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }), spell, cls, level]);
  const strip = page.locator('#tabledrawer [data-now]'), pal = page.locator('#tabledrawer [data-palette]'), hp = id => page.evaluate(i => window.__pd.charOps.find(i).hp.cur, id);
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  await strip.getByRole('button', { name: 'More…' }).click(); await pal.getByRole('button', { name: new RegExp('^' + spell) }).click();
  expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/md203-${cls}.png` });
  await pal.getByRole('button', { name: /^Cast/ }).click();
  if (cls === 'Ranger') await expect.poll(() => page.evaluate(() => ((window.__pdTable.view().game.boons['m:Orc 1'] || {}).spells || {})['hunters-mark'])).toMatchObject({ by: 'c:' + c });
  else { await expect.poll(() => hp(f), { timeout: 15000 }).toBeGreaterThan(5); expect(await hp(c)).toBe(await hp(f)); }
});
test('MD-235 on a phone: a person casts Spirit Guardians with a higher slot; the orc that begins its turn there is hurt; letting go ends it', async ({ page, app }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const c = await page.evaluate(enc => { const o = window.__pd.charOps, t = window.__pdTable, id = o.create('Wren'), hp = { max: 60, cur: 60 }; o.edit(id, { class: 'Cleric', level: 7, stats: { str: 14, dex: 12, con: 12, int: 10, wis: 16, cha: 10 }, hp, spells: [{ id: 's1', name: 'Spirit Guardians', mode: 'class', prepared: true }] }); window.__pd.bag.init = { rows: [{ name: 'Orc 1', total: 5, ac: 13, hp: { cur: 60, max: 60 } }] };
    t.submit('g/map', { enc, label: 'T' }); t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 7, hp, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 5, y: 2 }); t.submit('g/place', { key: 'm:Orc 1', x: 7, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + id, total: 20 }, { key: 'm:Orc 1', total: 5 }] }); return id; }, encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }));
  expect(await page.evaluate(id => window.__pd.spellsOf(id).map(({ name, kind, around, dc, dmg, slots, range }) => ({ name, kind, around, dc, dmg, slots, range })), c)).toEqual([{ name: 'Spirit Guardians', kind: 'boon', around: 15, dc: 14, dmg: '3d8', slots: [3, 4], range: 0 }]);
  const strip = page.locator('#tabledrawer [data-now]'), pal = page.locator('#tabledrawer [data-palette]'), mire = () => page.evaluate(() => (window.__pdTable.view().game.map.mire || []).map(a => a.dmg)), conc = () => page.evaluate(id => Object.keys(window.__pd.charOps.find(id).active || {}), c);
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  await strip.getByRole('button', { name: 'More…' }).click(); await pal.getByRole('button', { name: /^Spirit Guardians/ }).click(); await pal.getByLabel('Spell slot').selectOption('4'); await expect(pal.getByLabel('Cast on')).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/cast.png' }); expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1);
  await pal.getByRole('button', { name: /^Cast/ }).click(); await expect.poll(mire).toEqual(['4d8']); expect(await conc()).toContain('conc:Spirit Guardians'); await page.waitForTimeout(700); expect(await mire(), 'it stays').toEqual(['4d8']);
  await page.evaluate(() => window.__pdTable.submit('g/endturn', {})); await expect.poll(() => page.evaluate(() => window.__pd.bag.init.rows.find(r => r.name === 'Orc 1').hp.cur), { timeout: 15000 }).toBeLessThan(60);
  await page.evaluate(id => window.__pd.charOps.setConcentration(id, ''), c); await expect.poll(mire).toEqual([]); expect(await page.evaluate(() => Object.values(window.__pdTable.view().game.boons).some(b => (b.spells || {})['spirit-guardians']))).toBe(false);
});
