// MD-132 (owner, 2026-12-26): when the leader of a group of monsters falls, the rest may lose heart and run.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { cleanRow } from '../src/dmkit.js';
import { monsterInfo } from '../src/hooks.js';
import { normalizePack } from '../src/packs.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { playTurn } from '../src/table/botrun.js';
import { tickMorale, headOf, canLoseHeart, dcNow, routed } from '../src/table/morale.js';
import { TABLE_RULES } from '../src/rulesets/table.js';

const M = Object.fromEntries(normalizePack(PACK_SRD51).pack.monsters.map(m => [m.name, m]));
let rooms = 0;
/** Foes in a yard with one hero, in a fight; `pass(name)`: who holds their nerve. */
function world(foes, pass = () => false, allow = null, [w, h, x, y] = [24, 12, 12, 5]) {
  const asked = [], t = { g: { ...game.init(), dm: 'dm', ...(allow ? { allow } : {}) }, n: 0, meta: { roomId: 'm' + ++rooms }, ops: [], emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a: 'dm', s: ++t.n, id: 'o' + t.n }, { host: 'dm', isActive: () => true }); if (t.g !== was) t.ops.push([k, d]); return t.g !== was; } };
  t.submit('g/map', { enc: encode(makeMap(w, h)), label: 'Yard' }); t.submit('g/seat', { bot: true, card: { cid: 'a', name: 'Ada', cls: 'Fighter', level: 3, hp: { cur: 40, max: 40 }, ac: 16, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:a', x, y });
  foes.forEach((n, i) => t.submit('g/place', { key: 'm:' + n, x: w < 9 ? i : 8 - (i >> 2), y: w < 9 ? 0 : 2 + 2 * (i % 4) })); t.submit('g/enc', {}); t.submit('g/init', { rolls: [...foes.map(n => 'm:' + n), 'c:a'].map((key, i) => ({ key, total: 30 - i })) });
  const rows = foes.map(n => ({ name: n, total: 9, hp: { cur: 20, max: 20 } })), pd = { bag: { characters: [], init: { rows } }, save() {}, monsterInfo: n => monsterInfo(M[n]), rollSave: (n, ab, o) => { asked.push([n, ab, o.dc]); return { ok: true, pass: pass(n) }; } };
  const fall = n => { rows.find(r => r.name === n).hp.cur = 0; t.submit('g/down', { key: 'm:' + n }); }, tick = (auto = true) => tickMorale(t, t.g, pd, auto), runs = () => rows.filter(r => routed(t.g, 'm:' + r.name, pd)).map(r => r.name);
  return { t, pd, rows, asked, fall, tick, runs };
}
const PACK = ['Bugbear 1', 'Goblin 1', 'Goblin 2', 'Goblin 3'];
test('@quick MD-132: the leader falls: a Wisdom save each, once; who fails runs, the table hears it in one line', () => {
  const w = world(PACK, n => n === 'Goblin 2'); w.tick(); expect(w.asked).toEqual([]); w.fall('Goblin 3'); w.tick(); expect(w.asked, 'it is not the leader').toEqual([]); w.fall('Bugbear 1'); w.tick(); w.tick();
  expect(w.asked).toEqual([['Goblin 1', 'wis', 12], ['Goblin 2', 'wis', 12]]); expect(w.runs()).toEqual(['Goblin 1']); expect(w.t.g.elog.at(-1)).toContain('Their leader is down: Goblin 1 loses heart and runs.'); expect(w.t.g.elog.filter(x => JSON.stringify(x).includes('heart'))).toHaveLength(1);
  expect(JSON.stringify(w.t.g), 'nothing of the leader or the save is shared').not.toMatch(/morale|"run"|routed/); expect(cleanRow(w.rows[1]).run).toBe(w.t.g.combats | 0); expect(routed({ ...w.t.g, combats: 99 }, 'm:Goblin 1', w.pd), 'a new fight, a new heart').toBe(false);
});
test('@quick MD-132: no clear leader, one that ran, the house rule, or a DM who plays them: nobody rolls', () => {
  const alike = world(['Goblin 1', 'Goblin 2', 'Goblin 3']); alike.fall('Goblin 1'); alike.tick(); expect(alike.asked).toEqual([]);
  const ran = world(PACK); ran.t.submit('g/down', { key: 'm:Bugbear 1', fled: true }); ran.tick(); expect(ran.asked).toEqual([]); const off = world(PACK, undefined, { heart: 'off' }); off.fall('Bugbear 1'); off.tick(); expect(off.asked).toEqual([]);
  const back = world(PACK), before = back.t.g; back.fall('Bugbear 1'); back.tick(); expect(back.asked).toHaveLength(3); back.t.g = before; back.rows[0].hp.cur = 20; back.fall('Goblin 1'); back.tick(); back.fall('Bugbear 1'); back.tick(); expect(back.asked, 'the fall was taken back: the next one counts').toHaveLength(5);
  const hand = world(PACK); hand.fall('Bugbear 1'); hand.tick(false); expect(hand.asked).toEqual([]); const dead = world(['Ogre 1', 'Skeleton 1', 'Goblin 1', 'Goblin 2']); dead.fall('Ogre 1'); dead.tick(); expect(dead.asked.map(x => x[0]), 'the dead have no heart to lose').toEqual(['Goblin 1', 'Goblin 2']); expect(dead.asked[0][2]).toBe(10);
});
test('@quick MD-132: who leads, by each rule set; who never runs', () => {
  const g = (rules, ...l) => ({ rules, enc: { order: l.map(k => 'm:' + k), down: {} } }), cr = k => +k.slice(2); expect(headOf(g('5e', '1', '0.25', '0.25'), cr)).toBe('m:1'); expect(headOf(g('5e', '1', '1.0'), cr)).toBe(''); expect(headOf(g('5e', '0.25', '0'), cr)).toBe(''); expect(headOf(g('5e', '5'), cr)).toBe('');
  expect(headOf(g('pf2', '3', '1', '1.0'), cr)).toBe('m:3'); expect(headOf(g('pf2', '2', '1'), cr)).toBe(''); expect(headOf(g('unheard-of', '9', '1'), cr)).toBe(''); expect(dcNow(g('pf2', '3', '1', '0'))).toBe(TABLE_RULES.pf2.threat.MORALE.dc); expect(dcNow(g('unheard-of', '3'))).toBe(0);
  for (const n of ['Goblin', 'Wolf', 'Orc', 'Ogre']) expect(canLoseHeart(monsterInfo(M[n])), n).toBe(true); for (const n of ['Zombie', 'Skeleton', 'Gray Ooze', 'Animated Armor', 'Swarm of Rats', 'Shrieker']) expect(canLoseHeart(monsterInfo(M[n])), n).toBe(false);
});
test('@quick MD-132: it runs from the hero without a blow and is gone within a few turns, which ends the fight', async () => {
  const w = world(['Bugbear 1', 'Goblin 1']); w.fall('Bugbear 1'); w.tick(); expect(w.runs()).toEqual(['Goblin 1']); let turns = 0;
  while (w.t.g.pos['m:Goblin 1'] && turns < 6) { const e = w.t.g.enc; if (e.phase !== 'combat') break; if (e.order[e.turn] === 'm:Goblin 1') { turns++; await playTurn(w.t, w.t.g, 'm:Goblin 1', w.pd, { rng: () => .5 }); if (w.t.g.enc.order[w.t.g.enc.turn] === 'm:Goblin 1') w.t.submit('g/endturn', {}); } else w.t.submit('g/endturn', {}); }
  expect(turns).toBeLessThanOrEqual(3); expect(w.t.g.pos['m:Goblin 1']).toBeUndefined(); expect(w.t.ops.some(o => o[0] === 'g/down' && o[1].fled)).toBe(true); expect(w.t.ops.some(o => o[0] === 'g/strike')).toBe(false); expect(w.t.g.enc.phase === 'combat' && !w.t.g.award).toBe(false);
});
test('@quick MD-132: with its back to the wall and the hero close it fights on', async () => {
  const w = world(['Bugbear 1', 'Goblin 1'], undefined, null, [5, 4, 3, 2]); w.fall('Bugbear 1'); w.tick(); expect(w.runs()).toEqual(['Goblin 1']);
  for (let i = 0; i < 4 && !w.t.ops.some(o => o[0] === 'g/strike'); i++) { while (w.t.g.enc.order[w.t.g.enc.turn] !== 'm:Goblin 1') w.t.submit('g/endturn', {}); await playTurn(w.t, w.t.g, 'm:Goblin 1', w.pd, { rng: () => .5 }); if (!w.t.g.pos['m:Goblin 1']) break; }
  expect(w.t.g.pos['m:Goblin 1'], 'no way out: it does not vanish').toBeDefined(); expect(w.t.ops.some(o => o[0] === 'g/strike')).toBe(true);
});
