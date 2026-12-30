// MD-196: monsters heal each other (Cure Wounds) and send out a Spiritual Weapon with their bonus action. How much was healed stays with the DM unless the house rule tells it.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { cleanRow } from '../src/dmkit.js';
import { monsterInfo } from '../src/hooks.js';
import { normalizePack } from '../src/packs.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { spells } from '../src/rulesets/5e/threat.js';
import { playTurn } from '../src/table/botrun.js';
import { foeSpells, bladeOf, tickHolds } from '../src/table/foecast.js';

const M = Object.fromEntries(normalizePack(PACK_SRD51).pack.monsters.map(m => [m.name, m]));
/** foes: {key: {x, y, cur?, max?}}; the first one's turn. */
function world(foes, heroes, heal = '') {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'x' }, ops: [], emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d, a: 'dm', s: ++t.n }, { host: 'dm', isActive: () => true }); if (t.g !== was) t.ops.push([k, d]); return t.g !== was; } };
  t.submit('g/map', { enc: encode(makeMap(30, 20)), label: 'Yard' }); if (heal) t.g = { ...t.g, allow: { ...t.g.allow, heal } };
  for (const [id, p] of Object.entries(heroes)) { t.submit('g/seat', { bot: true, card: { cid: id, name: id, cls: 'Fighter', level: 5, hp: { cur: 40, max: 40 }, ac: 5, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:' + id, ...p }); }
  for (const [key, { x, y }] of Object.entries(foes)) t.submit('g/place', { key, x, y }); t.submit('g/enc', {});
  t.submit('g/init', { rolls: [...Object.keys(foes), ...Object.keys(heroes).map(k => 'c:' + k)].map((key, i) => ({ key, total: 30 - i })) });
  const rows = Object.entries(foes).map(([k, f]) => ({ name: k.slice(2), total: 9, hp: { cur: f.cur ?? 30, max: f.max ?? 30 } })), pd = { bag: { characters: [], init: { rows } }, save() {}, monsterInfo: n => monsterInfo(M[n]) };
  const first = Object.keys(foes)[0]; return { t, pd, rows, first, turn: () => playTurn(t, t.g, first, pd, { rng: () => .6, say: (text, _quiet, ev) => t.submit('g/elog', { text, ...(ev ? { ev } : {}) }) }), again() { for (let i = 0; i < rows.length + Object.keys(heroes).length - 1; i++) t.submit('g/endturn', {}); }, did: k => t.ops.filter(o => o[0] === k).map(o => o[1]) };
}
const casts = w => w.did('g/cast').map(c => c.name);

test('@quick MD-196: who heals and who sends out a weapon, with the ability of the stat block', () => {
  const by = kind => Object.keys(M).filter(n => ((spells(n) || {}).list || []).some(s => s.kind === kind)).sort();
  expect(by('heal')).toEqual(['Acolyte', 'Couatl', 'Guardian Naga', 'Priest']); expect(by('blade')).toEqual(['Cult Fanatic', 'Mummy Lord', 'Priest']);
  for (const kind of ['heal', 'blade']) for (const n of by(kind)) { const a = M[n].abilities, mod = Math.floor(((n === 'Couatl' ? a.cha : a.wis) - 10) / 2); expect(spells(n).list.find(s => s.kind === kind).dmg, n).toBe(`1d8+${mod}`); }
});
test('@quick MD-196: an acolyte walks to a badly hurt friend and heals it; nobody is told how much', async () => {
  const w = world({ 'm:Acolyte 1': { x: 2, y: 5 }, 'm:Goblin 1': { x: 6, y: 5, cur: 2 } }, { ada: { x: 14, y: 5 } }); await w.turn();
  expect(w.did('g/cast')).toEqual([expect.objectContaining({ name: 'Cure Wounds', on: 'm:Goblin 1' })]); expect(w.rows[1].hp.cur).toBe(2 + 7); expect(w.rows[0].cast).toEqual({ 1: 1 });
  const e = w.t.g.events.find(e => e.k === 'heal'); expect(e).toMatchObject({ a: 'm:Acolyte 1', t: 'm:Goblin 1' }); expect(e.n).toBeUndefined(); expect(e.x).toBeUndefined(); expect(w.t.g.elog.join(' ')).toContain('Goblin 1 looks better.'); expect(JSON.stringify(w.t.g)).not.toMatch(/regains|"heal":7/);
});
test('@quick MD-196: the house rule may tell the number, or nothing at all', async () => {
  const set = async heal => { const w = world({ 'm:Acolyte 1': { x: 2, y: 5 }, 'm:Goblin 1': { x: 3, y: 5, cur: 2 } }, { ada: { x: 14, y: 5 } }, heal); await w.turn(); expect(w.rows[1].hp.cur).toBe(9); return w.t.g; };
  expect((await set('number')).events.find(e => e.k === 'heal').n).toBe(7); const none = await set('none'); expect(none.events.some(e => e.k === 'heal')).toBe(false); expect(none.elog.join(' ')).not.toMatch(/looks better|regains/);
});
test('@quick MD-196: no healing for the undead, the fallen, the lightly hurt, or without a slot; itself it may heal', async () => {
  const one = async (f, prep = () => {}) => { const w = world({ 'm:Acolyte 1': { x: 2, y: 5 }, ...f }, { ada: { x: 14, y: 5 } }); prep(w); await w.turn(); return casts(w); };
  expect(await one({ 'm:Zombie 1': { x: 3, y: 5, cur: 2 } })).toEqual(['Sacred Flame']); expect(await one({ 'm:Goblin 1': { x: 3, y: 5, cur: 15 } })).toEqual(['Sacred Flame']);
  expect(await one({ 'm:Goblin 1': { x: 3, y: 5, cur: 0 } }, w => w.t.submit('g/down', { key: 'm:Goblin 1' }))).toEqual(['Sacred Flame']); expect(await one({ 'm:Goblin 1': { x: 3, y: 5, cur: 2 } }, w => { w.rows[0].cast = { 1: 3 }; })).toEqual(['Sacred Flame']);
  expect(await one({}, w => { w.rows[0].hp.cur = 9; })).toEqual(['Cure Wounds']);
});
test('@quick MD-196: a priest sends out a Spiritual Weapon and adds a cantrip; next turn the weapon strikes again beside a real spell', async () => {
  const w = world({ 'm:Priest 1': { x: 2, y: 5 } }, { ada: { x: 10, y: 5 } }); await w.turn();
  expect(casts(w)).toEqual(['Spiritual Weapon', 'Sacred Flame']); expect(w.did('g/strike')).toHaveLength(1); expect(w.rows[0].cast).toEqual({ 2: 1 }); expect(w.rows[0].blade).toMatchObject({ dmg: '1d8+3', bonus: 5, x: 10, y: 5, end: 10 }); expect(w.t.g.events.find(e => ['shot', 'hit', 'miss', 'crit'].includes(e.k)).w, 'not "(off hand)"').toBe('Spiritual Weapon');
  expect(JSON.stringify(w.t.g)).not.toContain('"blade":'); w.again(); expect(w.t.g.enc.round).toBe(2); await w.turn(); expect(w.did('g/strike')).toHaveLength(3); expect(casts(w)).toHaveLength(2); expect(w.rows[0].cast, 'Guiding Bolt for the action').toEqual({ 1: 1, 2: 1 });
});
test('@quick MD-196: the weapon flies 20 feet a turn, is gone after ten rounds and in the next fight', async () => {
  const w = world({ 'm:Priest 1': { x: 2, y: 5 } }, { ada: { x: 10, y: 5 } }); await w.turn(); const P = 'm:Priest 1', b = w.rows[0].blade, g = w.t.g, at = round => bladeOf({ ...g, enc: { ...g.enc, round } }, P, w.pd);
  expect(at(10)).toBe(b); expect(at(11)).toBeNull(); expect(bladeOf({ ...g, combats: g.combats + 1 }, P, w.pd)).toBeNull(); expect(foeSpells(g, P, w.pd).map(s => s.name)).toContain('Spiritual Weapon');
  w.again(); b.x = 16; const n = w.did('g/strike').length; await w.turn(); expect(w.did('g/strike'), '30 ft off: only the bolt').toHaveLength(n + 1);
  expect(cleanRow({ name: 'x', total: 1, blade: b }).blade).toEqual(b); expect(cleanRow({ name: 'x', total: 1, blade: { ...b, dmg: '<b>' } }).blade).toBeUndefined();
});
test('@quick MD-196: a cult fanatic up close stabs twice beside its weapon', async () => {
  const w = world({ 'm:Cult Fanatic 1': { x: 5, y: 5 } }, { ada: { x: 6, y: 5 } }); await w.turn(); expect(casts(w)).toEqual(['Spiritual Weapon']); expect(w.did('g/strike')).toHaveLength(3); expect(w.rows[0].cast).toEqual({ 2: 1 });
});

/* MD-197: a bot cleric does the same from the sheet. */
const K = 'c:pia', SW = 'satk:sp-spiritual-weapon', MACE = { key: 'atk:x', label: 'Mace attack', reach: 5, damageKey: 'dmg:x', bonus: 4 }, FORCE = { key: SW, label: 'Spiritual Weapon spell attack', bonus: 5, ranged: false, reach: 60, range: 0, slot: 2, spell: true, type: 'force', damageKey: 'sdmg:sp-spiritual-weapon' };
function cleric({ foes = [[9, 4], [12, 4]], slots = [4, 2], friend = 20, hp = 20, foeHp = 30 } = {}) {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'cl' }, ops: [], emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d, a: 'dm', s: ++t.n }, { host: 'dm', isActive: () => true }); if (t.g !== was) t.ops.push([k, d]); return t.g !== was; } };
  t.submit('g/map', { enc: encode(makeMap(30, 20)), label: 'Yard' }); const rolls = [], chars = [];
  for (const [id, cls, cur, x] of [['pia', 'Cleric', hp, 8], ['f', 'Fighter', friend, 6]]) { chars.push({ id, name: id, system: '5e', class: cls, level: 3, stats: { wis: 16 }, hp: { cur, max: 20 }, items: [], active: {} }); t.submit('g/seat', { bot: true, card: { cid: id, name: id, cls, level: 3, hp: { cur, max: 20 }, ac: 16, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:' + id, x, y: 4 }); }
  foes.forEach(([x, y], i) => t.submit('g/place', { key: `m:Orc ${i + 1}`, x, y })); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: K, total: 30 }, { key: 'c:f', total: 20 }, ...foes.map((_, i) => ({ key: `m:Orc ${i + 1}`, total: 9 - i }))] });
  tickHolds(t, { ...t.g, enc: null }, {});   // no fight on: a weapon of an earlier game is forgotten
  const left = () => slots.map((n, i) => n > 0 ? i + 1 : 0).filter(n => n >= 2), all = () => slots.reduce((a, n) => a + n, 0);
  const pd = { bag: { characters: chars, init: { rows: foes.map((_, i) => ({ name: `Orc ${i + 1}`, ac: 13, total: 9, hp: { cur: foeHp, max: 50 } })) } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [] }), attacksOf: id => id === 'pia' ? [MACE, FORCE] : [MACE], powersOf: () => [], healFor: id => id === 'pia' && all() ? { kind: 'slot', left: all() } : { kind: 'none' },
    spellsOf: id => id === 'pia' ? [{ id: 'sp-spiritual-weapon', name: 'Spiritual Weapon', level: 2, time: 'bonus', range: 60, kind: 'other', slots: left(), blade: { key: SW, fly: 20, lasts: 10, more: '1d8', per: 2 } }] : [], castNow: (_c, _id, at) => { slots[at - 1]--; return { ok: true, level: at }; }, castHeal: () => { slots[0]--; return { ok: true, level: 1 }; }, rollAttack: (_c, k) => { rolls.push(k); return { ok: true, total: k.includes('dmg') ? 5 : 18 }; } };
  return { t, pd, rolls, slots, turn: () => playTurn(t, t.g, K, pd, { rng: () => .5, say() {} }), again() { for (let i = 0; i < foes.length + 1; i++) t.submit('g/endturn', {}); }, casts: () => t.ops.filter(o => o[0] === 'g/cast').map(o => [o[1].name, o[1].time, o[1].level]) };
}
test('@quick MD-197: a bot cleric sends out a Spiritual Weapon with the bonus action and still strikes; next turn the weapon strikes without a slot', async () => {
  const w = cleric(); await w.turn(); expect(w.casts()).toEqual([['Spiritual Weapon', 'bonus', 2]]); expect(w.slots).toEqual([4, 1]); expect(w.rolls).toEqual([SW, FORCE.damageKey, 'atk:x', 'dmg:x']);
  w.again(); expect(w.t.g.enc.round).toBe(2); w.rolls.length = 0; await w.turn(); expect(w.casts()).toHaveLength(1); expect(w.slots).toEqual([4, 1]); expect(bladeOf(w.t.g, K, w.pd)).toBeTruthy(); expect(bladeOf(w.t.g, K, { ...w.pd, attacksOf: () => [MACE] }), 'somebody else of the same name in another game').toBeNull(); expect(w.rolls).toEqual([SW, FORCE.damageKey, 'atk:x', 'dmg:x']);
});
test('@quick MD-213: a higher slot adds a die for every two levels, and only then; the weapon is still there after a reload, in its own fight', async () => {
  const cast = async slots => { const w = cleric({ slots }); await w.turn(); return bladeOf(w.t.g, K, w.pd); }; expect((await cast([4, 0, 2])).own.plus).toBeUndefined(); expect((await cast([4, 0, 0, 2])).own.plus).toEqual([{ damage: '1d8', type: 'force', why: 'level 4 slot' }]); expect((await cast([4, 0, 0, 0, 0, 2])).own.plus[0].damage).toBe('2d8');
  const store = new Map(), was = globalThis.localStorage; globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  try {
    const w = cleric(); await w.turn(); const b = bladeOf(w.t.g, K, w.pd); expect(b).toBeTruthy(); const F = await import('../src/table/foecast.js?reloaded'); expect(F.bladeOf(w.t.g, K, w.pd)).toBeNull(); await F.tickHolds(w.t, w.t.g, w.pd); expect(F.bladeOf(w.t.g, K, w.pd)).toEqual(JSON.parse(JSON.stringify(b)));
    expect(F.bladeOf({ ...w.t.g, combats: (w.t.g.combats | 0) + 1 }, K, w.pd)).toBeNull(); await F.tickHolds(w.t, { ...w.t.g, enc: null }, w.pd); expect(store.size).toBe(0);
  } finally { if (was === undefined) delete globalThis.localStorage; else globalThis.localStorage = was; }
});
test('@quick MD-197: not when a friend needs healing, badly hurt, for one foe nearly beaten, or with the last slot', async () => {
  for (const o of [{ friend: 8 }, { hp: 4 }, { foes: [[9, 4]], foeHp: 10 }, { slots: [0, 1] }]) { const w = cleric(o); await w.turn(); expect(w.casts().map(c => c[0]), JSON.stringify(o)).not.toContain('Spiritual Weapon'); expect(w.rolls).not.toContain(SW); }
});
test('MD-197: the real sheet of a Life cleric: a weapon of force from level 3, 1d8 + Wisdom; only the cast costs a slot', async ({ page, app }) => {
  await app.open({ query: 'tablenet=loopback' }); const got = await page.evaluate(() => {
    const pd = window.__pd, id = pd.charOps.create('Pia'); pd.charOps.edit(id, { class: 'Cleric', subclass: 'Life Domain', level: 3, stats: { wis: { base: 16 } } });
    const own = () => pd.spellsOf(id).find(s => s.name === 'Spiritual Weapon'), s = own(), a = pd.attacksOf(id).find(a => a.key === s.blade.key), dice = pd.diceFor(id, a.damageKey);
    const before = JSON.stringify(pd.charOps.find(id).slots || {}), r = pd.rollAttack(id, a.key, { paid: true }), after = JSON.stringify(pd.charOps.find(id).slots || {}), cast = pd.castNow(id, s.id, 2), spent = JSON.stringify(pd.charOps.find(id).slots || {}); let hits = 0; for (let i = 0; i < 12; i++) hits = Math.max(hits, pd.rollAttack(id, a.damageKey, {}).total);
    return { time: s.time, slots: s.slots, type: a.type, bonus: a.bonus, words: dice && dice.words, rolled: r.ok, free: before === after, cast: cast.ok, paid: spent !== after, hits: hits > 3 && hits <= 11 };
  });
  expect(got).toEqual({ time: 'bonus', slots: [2], type: 'force', bonus: 5, words: '1d8+3', rolled: true, free: true, cast: true, paid: true, hits: true });
});
