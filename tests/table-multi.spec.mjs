// MD-86: Multiattack and Extra Attack: more than one attack with one Attack action, for monsters by name, for characters by class and level.
import { test, expect } from './helpers/app.mjs';
import { blows, extraAttacks } from '../src/rulesets/5e/turn.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { monsterInfo } from '../src/hooks.js';
import { normalizePack } from '../src/packs.js';
import { formsFor } from '../src/rulesets/5e/shape.js';
import * as M from '../src/monsters.js';
import { playTurn, meOf } from '../src/table/botrun.js';
import { pickAttack, attackNow } from '../src/table/attack.js';
import { legalActions } from '../src/table/palette.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const srd = name => PACK_SRD51.monsters.find(m => m.name === name), who = name => { const i = monsterInfo(srd(name)); return { multi: i.multi, attacks: i.attacks.map((a, j) => ({ key: 'm' + j, label: a.name, ranged: a.ranged, thrown: a.thrown })) }; };
const after = (w, ...names) => { const r = blows(w, names.map(x => w.attacks.find(a => a.label === x).key)); return [r.n, r.keys.map(k => w.attacks.find(a => a.key === k).label).join()]; };
const hero = (id, cls, level) => ({ id, name: id.toUpperCase(), system: '5e', class: cls, level, stats: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, hp: { cur: 90, max: 90 }, items: [] });
/** One hero and one kind of monster; `up` acts. Damage 5 for the hero, dice at .5 for the rest. */
function table(ch, name, xs, up, { hp = 50 } = {}) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: { s1: { seat: true, bot: true, card: { cid: ch.id, name: ch.name, cls: ch.class, level: ch.level, hp: ch.hp, ac: 5, speed: 30, conds: [] } } } };
  g = red(g, 'g/place', { key: 'c:' + ch.id, x: 1, y: 1 }); xs.forEach((x, i) => { g = red(g, 'g/place', { key: `m:${name} ${i + 1}`, x, y: 1 }); });
  g = red(g, 'g/enc', {}); g = red(g, 'g/init', { rolls: [{ key: 'c:' + ch.id, total: up === 'c' ? 30 : 1 }, ...xs.map((_, i) => ({ key: `m:${name} ${i + 1}`, total: 20 - i }))] });
  const rows = xs.map((_, i) => ({ name: `${name} ${i + 1}`, hp: { cur: hp, max: hp }, ac: 5 })), blowsMade = [], said = [];
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); if (k === 'g/strike' && g !== o) blowsMade.push(d.target); return g !== o; } };
  const pd = { bag: { characters: [ch], init: { rows } }, save() {}, monsterInfo: x => monsterInfo(srd(x)), attacksOf: () => [{ key: 'atk:x', label: 'Longsword', reach: 5, damageKey: 'dmg:x', bonus: 9 }, { key: 'satk:y', label: 'Shocking Grasp', reach: 5, spell: true, damageKey: 'sdmg:y', bonus: 5 }], rollAttack: (c, k) => ({ ok: true, total: /dmg/.test(k) ? 5 : 15 }) };
  return { t, pd, rows, said, blowsMade, get g() { return g; }, play: key => playTurn(t, g, key, pd, { rng: () => .5, say: s => said.push(s) }), used: k => (g.enc.acts || {})[k] || {} };
}

test('@quick which attacks may follow, from the stat blocks', () => {
  expect(PACK_SRD51.monsters.filter(m => m.multi).length).toBe(132);
  expect(after(who('Brown Bear'), 'Bite')).toEqual([1, 'Claws']); expect(after(who('Brown Bear'), 'Claws')).toEqual([1, 'Bite']); expect(after(who('Brown Bear'), 'Claws', 'Bite')).toEqual([0, '']);
  expect(after(who('Troll'), 'Claw')).toEqual([2, 'Bite,Claw']); expect(after(who('Troll'), 'Claw', 'Claw')).toEqual([1, 'Bite']);
  expect(after(who('Bandit Captain'), 'Dagger')).toEqual([2, 'Scimitar,Dagger']); expect(after(who('Bandit Captain'), 'Dagger', 'Dagger')).toEqual([0, '']); expect(after(who('Bandit Captain'), 'Scimitar')).toEqual([2, 'Scimitar,Dagger']);
  expect(after(who('Scout'), 'Longbow')).toEqual([1, 'Longbow']); expect(after(who('Scout'), 'Shortsword')).toEqual([1, 'Shortsword']); expect(after(who('Medusa'), 'Longbow')).toEqual([1, 'Longbow']);
  expect(after(who('Vampire Spawn'), 'Bite')).toEqual([1, 'Claws']); expect(after(who('Wolf'), 'Bite')).toEqual([0, '']); expect(after(who('Knight'), 'Heavy Crossbow')).toEqual([0, '']);
  for (const m of PACK_SRD51.monsters.filter(x => x.multi)) for (const s of m.multi.flat().flatMap(x => x.split('|'))) expect(s[0] === '*' || m.attacks.some(a => a.name === s), `${m.name}: ${s}`).toBe(true);
  expect(srd('Fire Elemental').attacks.map(a => a.name)).toEqual(['Touch']); expect(srd('Water Elemental').multi).toEqual([['Slam', 'Slam']]);   // the one's attack stood with the other
});

test('@quick Extra Attack by class and level; not for a spell, and a crossbow shoots once', () => {
  expect([['Fighter', 4], ['Fighter', 5], ['fighter', 11], ['Fighter', 20], ['Ranger', 5], ['Monk', 4], ['Rogue', 20], ['Wizard', 9]].map(a => extraAttacks(...a))).toEqual([0, 1, 2, 3, 1, 0, 0, 0]);
  const w = { extra: 1, attacks: [{ key: 'a', label: 'Longsword' }, { key: 'b', label: 'Light crossbow', loading: true }, { key: 's', label: 'Fire Bolt', spell: true }] };
  expect(blows(w, ['a'])).toEqual({ n: 1, keys: ['a', 'b'] }); expect(blows(w, ['b'])).toEqual({ n: 1, keys: ['a'] }); expect(blows(w, ['s']).n).toBe(0); expect(blows(w, ['a', 'a']).n).toBe(0); expect(blows({ ...w, extra: 0 }, ['a']).n).toBe(0);
});

test('@quick a bear bites and claws on its turn, a wolf bites once, a fighter of level 5 strikes twice', () => {
  const bear = table(hero('v', 'Rogue', 1), 'Brown Bear', [2], 'm'); bear.play('m:Brown Bear 1'); expect(bear.blowsMade).toEqual(['c:v', 'c:v']); expect(bear.said.join()).toMatch(/Bite/i); expect(bear.said.join()).toMatch(/Claws/i);
  const wolf = table(hero('v', 'Rogue', 1), 'Wolf', [2], 'm'); wolf.play('m:Wolf 1'); expect(wolf.blowsMade.length).toBe(1);
  for (const [lvl, k] of [[4, 1], [5, 2], [11, 3]]) { const f = table(hero('v', 'Fighter', lvl), 'Orc', [2], 'c'); f.play('c:v'); expect(f.blowsMade.length, 'level ' + lvl).toBe(k); }
});

test('@quick the second blow goes to the next foe when the first falls, with a step or two when that one is out of reach', () => {
  const f = table(hero('v', 'Fighter', 5), 'Orc', [2, 6], 'c', { hp: 5 }); f.play('c:v'); expect(f.blowsMade).toEqual(['m:Orc 1', 'm:Orc 2']); expect(f.g.pos['c:v'].x).toBeGreaterThan(1);
  const far = table(hero('v', 'Fighter', 5), 'Orc', [2, 20], 'c', { hp: 5 }); far.play('c:v'); expect(far.blowsMade).toEqual(['m:Orc 1']);
});

test('@quick a person attacks again by hand: the button comes back, for weapons only, and no more than the rules give', () => {
  const f = table(hero('v', 'Fighter', 5), 'Orc', [2], 'c'), say = x => f.said.push(x); expect(meOf(f.g, 'c:v', f.pd).extra).toBe(1);
  expect(attackNow(f.t, f.g, 'c:v', f.pd, say)).toBe(true); expect(f.used('c:v')).toMatchObject({ action: true, more: 1, made: ['atk:x'] });
  const a = legalActions(f.g, 'c:v', f.pd); expect(a.find(x => x.id === 'attack')).toMatchObject({ label: 'Attack again', ok: true }); expect(a.find(x => x.id === 'dodge').ok).toBe(false);
  expect(pickAttack(f.g, 'c:v', f.pd).attacks.map(x => x.key)).toEqual(['atk:x']);
  expect(attackNow(f.t, f.g, 'c:v', f.pd, say)).toBe(true); expect(f.blowsMade.length).toBe(2); expect(f.used('c:v').more).toBe(0); expect(legalActions(f.g, 'c:v', f.pd).find(x => x.id === 'attack').ok).toBe(false);
  const g = f.g; expect(red(g, 'g/eact', { key: 'c:v', act: 'action', next: true, atk: 'atk:x', more: 5 })).toBe(g);   // none left
  const s = table(hero('v', 'Fighter', 5), 'Orc', [2], 'c'); attackNow(s.t, s.g, 'c:v', s.pd, say, { attack: 'satk:y' }); expect(s.used('c:v').action).toBe(true); expect(s.used('c:v').more).toBeUndefined();
  const o = table(hero('w', 'Fighter', 5), 'Orc', [2], 'c'); o.t.submit('g/eact', { key: 'c:w', act: 'action', atk: 'atk:x', more: 1 }); o.t.submit('g/power', { key: 'c:w', kind: 'again', name: 'Action Surge' }); expect(o.used('c:w')).toMatchObject({ action: false, more: 0 });   // a new action, not what was left of the old one
});

test('@quick a beast form and a monster of one\'s own keep it; the form asks how many attacks a turn', () => {
  const bear = formsFor({ class: 'Druid', level: 8 }, [srd('Brown Bear')], m => monsterInfo(m))[0]; expect(bear.multi).toEqual([['Bite', 'Claws']]);
  const own = m => M.recordOf(m).monster, f = { ...M.blankForm(), name: 'Gnasher' }; expect(own(f).multi).toBeUndefined();
  const three = own({ ...f, times: '3' }); expect(three.multi).toBe(3); expect(M.formOf(three).times).toBe('3'); expect(normalizePack(M.ownPack([three])).pack.monsters[0].multi).toBe(3);
  const w = { multi: 3, attacks: [{ key: 'm0', label: 'Strike' }] }; expect(blows(w, ['m0']).n).toBe(2); expect(blows(w, ['m0', 'm0', 'm0']).n).toBe(0);
  const copy = M.formOf(srd('Troll')); expect(copy.times).toBe('book'); expect(M.recordOf({ ...copy, name: 'Bog Troll' }, { base: srd('Troll') }).monster.multi).toEqual(srd('Troll').multi); expect(M.recordOf({ ...copy, name: 'Bog Troll', times: '1' }, { base: srd('Troll') }).monster.multi).toBeUndefined();
  expect(M.average(M.quick('5', 2).damage)).toBeLessThan(M.average(M.quick('5').damage));
});
