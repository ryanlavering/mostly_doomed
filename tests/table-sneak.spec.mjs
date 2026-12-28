// MD-152: a rogue's Sneak Attack at the table. 5e: once a turn, with advantage or a friend beside the foe, finesse or ranged. Second edition: every hit on somebody off-guard, and who is flanked is off-guard.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { playTurn } from '../src/table/botrun.js';
import { attacksOf } from '../src/hooks.js';
import { newCharacter } from '../src/characters.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { edgeText } from '../src/table/stance.js';
import { pickAttack } from '../src/table/attack.js';

let rooms = 0; const ref = { weapon: n => P.weapons.find(w => w.name === n) || null };
const rogue = (sys, level, weapon, o = {}) => ({ ...newCharacter('R', sys), id: 'r', class: 'Rogue', species: 'Human', level, items: [{ id: 'w', name: weapon, type: /bow/i.test(weapon) ? 'ranged' : 'melee', equipped: true }], ...o });
const dice = (...a) => attacksOf(rogue(...a), a[0] === '5e' ? ref : null)[0].sneak;
/** The rogue at (3,2) beside the orc at (4,2), a friend where `pal` says; `swings` attacks with a d20 of 15. The damage lines told. */
async function fight(sys, pal, { swings = 1, prone = false, sneak = sys === '5e' ? '2d6' : '1d6', type = 'piercing' } = {}) {
  let n = 0; const T = { g: { ...game.init(), dm: 'dm' } }, red = (k, d = {}) => { const was = T.g; T.g = game.reduce(was, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; }, rules = sys === 'pf2' ? { rules: 'pf2' } : {};
  if (sys === 'pf2') red('g/rules', { id: 'pf2' }); red('g/map', { enc: encode(makeMap(12, 8)), label: 'T' });
  for (const [cid, x, y] of [['r', 3, 2], ...(pal ? [['b', ...pal]] : [])]) { red('g/seat', { bot: true, card: { cid, name: cid.toUpperCase(), ...rules, cls: cid === 'r' ? 'Rogue' : 'Fighter', level: 3, hp: { cur: 30, max: 30 }, ac: 15, speed: 30, conds: [] } }); red('g/place', { key: 'c:' + cid, x, y }); }
  red('g/place', { key: 'm:Orc 1', x: 4, y: 2 }); red('g/enc'); red('g/init', { rolls: Object.keys(T.g.pos).map((key, i) => ({ key, total: 20 - (key === 'c:r' ? 0 : 1 + i) })) }); if (prone) red('g/cond', { key: 'm:Orc 1', name: 'prone', on: true });
  const said = [], pd = { bag: { characters: [], init: { rows: [{ name: 'Orc 1', ac: 12, hp: { cur: 200, max: 200 } }] } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [] }), attacksOf: () => [{ key: 'atk:w', label: 'Rapier attack', reach: 5, bonus: 9, type, damageKey: 'dmg:w', ...(sneak ? { sneak } : {}) }], rollAttack: (c, k) => ({ ok: true, total: k === 'atk:w' ? 15 : 5 }) };
  const t = { meta: { roomId: 'x' + ++rooms }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: red };
  await playTurn(t, T.g, 'c:r', pd, { rng: () => .5, say: x => said.push(x), steps: Array(swings).fill({ t: 'attack', target: 'm:Orc 1', attack: 'atk:w' }) }); return { said, hits: said.filter(x => /\b(hits|critical|crit)/i.test(x)).length, n: said.join(' ').split('Sneak Attack').length - 1, T, pd };
}

test('@quick MD-152: the dice by level and weapon; nobody but a rogue, and not twice when the sheet has them switched on', () => {
  expect([1, 3, 5, 20].map(l => dice('5e', l, 'Rapier'))).toEqual(['1d6', '2d6', '3d6', '10d6']); expect(dice('5e', 1, 'Shortbow')).toBe('1d6'); expect(dice('5e', 5, 'Greatclub')).toBeUndefined(); expect(dice('5e', 5, 'Rapier', { active: { 'offer:sneak': true } })).toBeUndefined(); expect(dice('5e', 5, 'Rapier', { class: 'Fighter' })).toBeUndefined();
  expect([1, 4].map(l => dice('pf2', l, 'Dagger'))).toEqual(['1d6', '1d6']); expect(dice('pf2', 1, 'Rapier')).toBe('1d6'); expect(dice('pf2', 1, 'Mace')).toBeUndefined();
});
test('@quick MD-152: 5e, a friend anywhere beside the foe is enough, once a turn; alone it is not', async () => {
  const a = await fight('5e', [4, 3], { swings: 2 }); expect(a.n).toBe(1); expect(a.said.join(' ')).toMatch(/plus \d+ piercing \(Sneak Attack\)/); expect((await fight('5e', null)).n).toBe(0); expect((await fight('5e', [8, 6])).n).toBe(0);
  expect((await fight('5e', [4, 3], { sneak: '' })).n).toBe(0); expect((await fight('5e', null, { prone: true })).n).toBe(1);
});
test('@quick MD-152: second edition, a friend on the other side makes the foe off-guard: +2 and the extra die, on every hit; a friend elsewhere does nothing', async () => {
  const a = await fight('pf2', [5, 2]); expect(a.n, a.said.join(' / ')).toBeGreaterThan(0); expect(a.n).toBe(a.hits); expect((await fight('pf2', [4, 3])).n).toBe(0); expect((await fight('pf2', null, { prone: true })).n).toBeGreaterThan(0);
});
