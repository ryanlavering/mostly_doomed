// PD-368 (run 8 friction 006): monsters have their SRD resistances, immunities and vulnerabilities, and table attacks apply them and say so.
import { test, expect } from './helpers/app.mjs';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { attacksOf, damageTaken, resistancesOf, monsterInfo } from '../src/hooks.js';
import { playTurn } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

const mon = n => PACK_SRD51.monsters.find(m => m.name === n), hit = (n, type, how = {}) => damageTaken(10, type, resistancesOf(mon(n)), how).applied, W = { weapon: true };
test('@quick the pack carries the text of the SRD: conditions on nonmagical, silvered and adamantine weapons', () => {
  expect(hit('Magmin', 'slashing', W)).toBe(5); expect(hit('Magmin', 'slashing', { ...W, magic: true })).toBe(10); expect(hit('Magmin', 'fire')).toBe(0); expect(hit('Magmin', 'bludgeoning')).toBe(10);   // a spell's bludgeoning is not a nonmagical weapon
  expect(hit('Skeleton', 'bludgeoning', W)).toBe(20); expect(hit('Skeleton', 'slashing', W)).toBe(10); expect(hit('Skeleton', 'poison')).toBe(0);
  expect(hit('Wererat', 'piercing', W)).toBe(0); expect(hit('Wererat', 'piercing', { ...W, silvered: true })).toBe(10); expect(hit('Wererat', 'piercing', { ...W, adamantine: true })).toBe(0);
  expect(hit('Gargoyle', 'piercing', W)).toBe(5); expect(hit('Gargoyle', 'piercing', { ...W, adamantine: true })).toBe(10); expect(hit('Salamander', 'fire')).toBe(0); expect(hit('Salamander', 'cold')).toBe(20);
  expect(hit('Goblin', 'slashing', W)).toBe(10); expect(mon('Rakshasa').vulnerable).toBeUndefined();
  const types = /^(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)( \(nonmagical(, not (silvered|adamantine))?\))?$/, all = PACK_SRD51.monsters.flatMap(m => ['resist', 'immune', 'vulnerable'].flatMap(k => m[k] || []));
  expect(all.length).toBeGreaterThan(300); expect(all.filter(x => !types.test(x))).toEqual([]);
});
test('@quick attacks know their damage type and what the weapon is made of', () => {
  const ref = { weapon: n => PACK_SRD51.weapons.find(w => w.name.toLowerCase() === String(n).toLowerCase()) || null, armor: () => null, spell: n => PACK_SRD51.spells.find(s => s.name.toLowerCase() === String(n).toLowerCase()) || null };
  const at = (items, x = {}) => attacksOf({ system: '5e', level: 1, class: 'Fighter', stats: { str: 14 }, items, ...x }, ref)[0], it = name => [{ id: 'i', name, type: 'melee', equipped: true }];
  expect(at(it('Longsword'))).toMatchObject({ type: 'slashing', how: { weapon: true } }); expect(at(it('Longsword')).how.magic).toBeUndefined(); expect(at(it('+1 Longsword'))).toMatchObject({ type: 'slashing', how: { magic: true } });
  expect(at(it('+1 Longsword')).bonus).toBe(at(it('Longsword')).bonus + 1); expect(at(it('Longsword +1')).how.magic).toBe(true); expect(at(it('Silvered dagger'))).toMatchObject({ type: 'piercing', how: { weapon: true, silvered: true } }); expect(at(it('Adamantine Mace')).how.adamantine).toBe(true);   // these had no attack row at all
  expect(at([])).toMatchObject({ type: 'bludgeoning', how: { weapon: true } }); expect(at([], { class: 'Monk', level: 6 }).how.magic).toBe(true);
  expect(monsterInfo(mon('Magmin'), ref).attacks[0].type).toBe('fire');
});
test('@quick a table attack halves, ignores or doubles, and says why; a raging character halves a weapon hit', () => {
  const run = (monster, type, how, who = {}) => {
    let g = { ...game.init(), dm: 'dm' }, n = 0; const said = [], row = { name: monster + ' 1', hp: { cur: 50, max: 50 }, ac: 5 }, ch = { id: 'a', name: 'Vex', hp: { cur: 30, max: 30 }, ...who };
    const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { g = game.reduce(g, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); } };
    t.submit('g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'T' }); g = { ...g, cards: { s: { seat: true, card: { cid: 'a', name: 'Vex', ac: 5, hp: { cur: 30, max: 30 }, conds: [] } } } };
    t.submit('g/place', { key: 'c:a', x: 1, y: 1 }); t.submit('g/place', { key: 'm:' + row.name, x: 2, y: 1 });
    const pd = { bag: { characters: [ch], init: { rows: [row] } }, save() {}, attacksOf: () => [{ key: 'atk:x', label: 'Mace', reach: 5, damageKey: 'dmg:x', type, how }], rollAttack: (c, k) => ({ ok: true, total: k.startsWith('dmg') ? 9 : 19 }), monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Slam', damage: '9', toHit: 9, reach: 5, type: 'slashing' }] }), damageFor: (tg, a, ty, h) => damageTaken(a, ty, resistancesOf(tg.cid ? ch : mon(tg.monster)), h) };
    const by = who.active ? 'm:' + row.name : 'c:a'; playTurn(t, g, by, pd, { rng: () => 0.5, say: x => said.push(x), steps: [{ t: 'attack', target: who.active ? 'c:a' : 'm:' + row.name, attack: who.active ? 'm0' : 'atk:x' }] }); return { said: said.join(), lost: 50 - row.hp.cur, ch };
  };
  expect(run('Magmin', 'bludgeoning', W)).toMatchObject({ lost: 4, said: 'Vex hits Magmin 1 with Mace for 4 (resistant to bludgeoning: half of 9).' });
  expect(run('Skeleton', 'bludgeoning', W)).toMatchObject({ lost: 18, said: 'Vex hits Skeleton 1 with Mace for 18 (vulnerable to bludgeoning: double of 9).' });
  expect(run('Wererat', 'bludgeoning', W)).toMatchObject({ lost: 0, said: 'Vex hits Wererat 1 with Mace for 0 (immune to bludgeoning).' });
  expect(run('Goblin', 'bludgeoning', W).said).toBe('Vex hits Goblin 1 with Mace for 9.');
  const r = run('Goblin', '', {}, { active: { rage: true } }); expect(r.ch.hp.cur).toBe(26); expect(r.said).toContain('resistant to slashing');
});
test('the page answers damageFor for a monster and a character', async ({ app, page }) => {
  await app.open(); expect(await page.evaluate(() => { const o = window.__pd.charOps, id = o.create('Dorn'); o.edit(id, { species: 'Hill Dwarf' }); return [window.__pd.damageFor({ monster: 'Magmin' }, 9, 'slashing', { weapon: true }), window.__pd.damageFor({ cid: id }, 9, 'poison'), window.__pd.damageFor({ monster: 'Nobody' }, 9, 'fire')]; })).toEqual([{ applied: 4, why: 'resistant' }, { applied: 4, why: 'resistant' }, { applied: 9, why: '' }]);
});
