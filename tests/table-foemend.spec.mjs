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
import { foeSpells, bladeOf } from '../src/table/foecast.js';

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
  expect(JSON.stringify(w.t.g)).not.toContain('"blade"'); w.again(); expect(w.t.g.enc.round).toBe(2); await w.turn(); expect(w.did('g/strike')).toHaveLength(3); expect(casts(w)).toHaveLength(2); expect(w.rows[0].cast, 'Guiding Bolt for the action').toEqual({ 1: 1, 2: 1 });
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
