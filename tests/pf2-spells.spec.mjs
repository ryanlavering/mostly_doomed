// MD-141 (step 6b of docs/design/second-edition.md), first part: slots, the spells answered with a save and Force Barrage, what they cost in actions, and the bots' choice of them.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe } from './helpers/table.mjs';
import { newCharacter, slotMax, slotsLeft } from '../src/characters.js';
import { spellsOf } from '../src/spellcast.js';
import { attacksOf } from '../src/hooks.js';
import { sheetRolls } from '../src/characters.js';
import { pickAttack } from '../src/table/attack.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { playTurn } from '../src/table/botrun.js';
import { applyHit } from '../src/table/castrun.js';
import { spellTargets, spellWhy, costText, diceAt } from '../src/table/spells.js';
import { bestCast } from '../src/table/castplan.js';
import { auraPlus } from '../src/table/boons.js';

const hero = (id, cls, level = 1, o = {}) => ({ ...newCharacter(id.toUpperCase(), 'pf2'), id, class: cls, species: 'Human', level, stats: { str: 10, dex: 14, con: 12, int: 18, wis: 18, cha: 10 }, hp: { cur: 40, max: 40 }, items: [], ...o });
const by = l => Object.fromEntries(l.map(s => [s.name, s])), ORC = 'm:Orc Scrapper 1', ORC2 = 'm:Orc Scrapper 2', ZOM = 'm:Zombie Shambler 1';
/** W the caster at (2,2), whose turn it is. */
function table(chars, foes = {}, at = {}, rules = 'pf2') {
  const ops = [], rows = Object.keys(foes).map(k => ({ name: k.slice(2), ac: 18, hp: { cur: 50, max: 50 } })), find = id => chars.find(c => c.id === id);
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'x' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a: 'dm', s: ++t.n }, { host: 'dm', isActive: () => true }); if (t.g !== was) ops.push([k, d]); return t.g !== was; } };
  t.submit('g/rules', { id: rules }); t.submit('g/map', { enc: encode(makeMap(40, 14)), label: 'Yard' });
  for (const c of chars) t.submit('g/seat', { bot: true, card: { cid: c.id, name: c.name, rules, cls: c.class, level: c.level, hp: c.hp, ac: 15, speed: 25, conds: [] } });
  chars.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.id, ...(at[c.id] || { x: 2, y: 2 + 3 * i }) })); for (const [key, p] of Object.entries(foes)) t.submit('g/place', { key, ...p }); t.submit('g/enc', {});
  t.submit('g/init', { rolls: [...chars.map(c => 'c:' + c.id), ...Object.keys(foes)].map((key, i) => ({ key, total: 30 - i })) });
  const pd = { bag: { characters: chars, init: { rows } }, save() {}, monsterInfo: n => ({ kind: /zombie/i.test(n) ? 'undead' : 'humanoid', attacks: [], speed: 25 }), healFor: () => ({ kind: 'none' }), powersOf: () => [], attacksOf: () => [{ key: 'atk:m', label: 'Staff attack', reach: 5, bonus: 3, damageKey: 'dmg:m' }], rollAttack: () => ({ ok: true, total: 1 }),
    spellsOf: id => spellsOf(find(id)), castNow: (id, sid, lv) => { const c = find(id), s = spellsOf(c).find(x => x.id === sid); if (s.level) c.slots = { used: { ...((c.slots || {}).used || {}), [lv]: (((c.slots || {}).used || {})[lv] || 0) + 1 } }; return { ok: true, level: s.level ? lv : 0 }; } };
  return { t, pd, ops, find, turn: () => playTurn(t, t.g, 'c:w', pd, { rng: () => .5, say() {} }), cast: () => ops.filter(([k]) => k === 'g/cast').map(([, d]) => d), kinds: () => ops.map(([k]) => k) };
}

test('@quick MD-141: slots by level, for those who cast; nobody else has any', () => {
  for (const cls of ['Wizard', 'Cleric']) expect([1, 2, 3, 4].map(l => slotMax(hero('w', cls, l)).slice(0, 3))).toEqual([[2, 0, 0], [3, 0, 0], [3, 2, 0], [3, 3, 0]]);
  for (const cls of ['Fighter', 'Rogue']) { expect(slotMax(hero('w', cls, 4)).some(Boolean)).toBe(false); expect(spellsOf(hero('w', cls, 4))).toEqual([]); }
  expect(slotsLeft(hero('w', 'Wizard', 3, { slots: { used: { 1: 2 } } })).slice(0, 2)).toEqual([1, 2]);
});
test('@quick MD-141: the numbers of each spell: a cantrip grows with the rank, a spell with its slot', () => {
  const w1 = by(spellsOf(hero('w', 'Wizard', 1))), w3 = by(spellsOf(hero('w', 'Wizard', 3))), c3 = by(spellsOf(hero('w', 'Cleric', 3)));
  expect(Object.keys(w1)).toEqual(['Electric Arc', 'Frostbite', 'Telekinetic Projectile', 'Breathe Fire', 'Force Barrage', 'Fear']); expect(Object.keys(w3)).toContain('Acid Grip');
  expect(w1['Electric Arc']).toMatchObject({ kind: 'save', acts: 2, dmg: '2d4', save: 'dex', dc: 17, half: true, many: 2, range: 30, slots: [] }); expect(w3['Electric Arc']).toMatchObject({ dmg: '3d4', dc: 19 });
  expect(w1['Breathe Fire']).toMatchObject({ kind: 'area', shape: 'cone', size: 15, range: 0, slots: [1] }); expect(diceAt('2d6', w3['Breathe Fire'], 2)).toBe('4d6'); expect(w3['Breathe Fire'].slots).toEqual([1, 2]);
  expect(w1['Force Barrage'].ways.map(w => w.dmg)).toEqual(['1d4+1', '2d4+2', '3d4+3']); expect(diceAt('3d4+3', w3['Force Barrage'], 2), 'no more darts before rank 3').toBe('3d4+3');
  expect(c3).toMatchObject({ Daze: { dmg: '1d6', save: 'wis' }, 'Vitality Lash': { dmg: '3d6', only: 'undead' }, 'Noise Blast': { dmg: '2d10', shape: 'sphere', slots: [2] } });
  expect([costText(w1['Electric Arc']), costText(w1['Force Barrage'])]).toEqual(['cantrip, 2 actions', 'rank 1, 1 to 3 actions']);
});
test('@quick MD-141: a cast takes its actions and is not begun without them; the other rules pay as before', () => {
  const T = table([hero('w', 'Wizard')], { [ORC]: { x: 5, y: 2 } }), s = by(T.pd.spellsOf('w')), used = () => T.t.g.enc.acts['c:w'].used, go = acts => T.t.submit('g/cast', { key: 'c:w', name: 'Frostbite', time: 'action', level: 0, acts });
  for (const n of [0, 4, 1.5, '2', null]) expect(go(n), String(n)).toBe(false); expect(go(2)).toBe(true); expect(used()).toBe(2); expect(go(2)).toBe(false); expect(spellWhy(T.t.g, 'c:w', s.Frostbite, T.pd)).toBe('Takes 2 actions.'); expect(spellWhy(T.t.g, 'c:w', s['Force Barrage'], T.pd)).toBe('');
  expect(T.t.submit('g/cast', { key: 'c:w', name: 'Force Barrage', time: 'action', level: 1, acts: 1 })).toBe(true); expect(used()).toBe(3); expect(T.t.g.elog.at(-1)).toContain('(rank 1 slot)'); expect(spellWhy(T.t.g, 'c:w', s['Force Barrage'], T.pd)).toBe('Your three actions are used.');
  const five = table([hero('w', 'Wizard')], { [ORC]: { x: 5, y: 2 } }, {}, '5e'); expect(five.t.submit('g/cast', { key: 'c:w', name: 'X', time: 'action', level: 0, acts: 2 })).toBe(false); expect(five.t.submit('g/cast', { key: 'c:w', name: 'X', time: 'action', level: 1 })).toBe(true); expect(five.t.g.enc.acts['c:w']).toMatchObject({ action: true, leveled: true }); expect(five.t.g.elog.at(-1)).toContain('(level 1 slot)');
});
test('@quick MD-141: Vitality Lash reaches only the undead, and says so', () => {
  const T = table([hero('w', 'Cleric')], { [ORC]: { x: 5, y: 2 } }), lash = by(T.pd.spellsOf('w'))['Vitality Lash']; expect(spellWhy(T.t.g, 'c:w', lash, T.pd)).toBe('It hurts only the undead.');
  T.t.submit('g/place', { key: ZOM, x: 6, y: 3 }); expect(spellTargets(T.t.g, 'c:w', lash, T.pd).map(x => x.k)).toEqual([ZOM]);
});
test('@quick MD-141: a bot wizard: Electric Arc on two, each with a save of its own and the same damage', async () => {
  const T = table([hero('w', 'Wizard', 1, { slots: { used: { 1: 2 } } })], { [ORC]: { x: 6, y: 2 }, [ORC2]: { x: 6, y: 6 } }); await T.turn();
  expect(T.cast()).toMatchObject([{ name: 'Electric Arc', acts: 2, level: 0 }]); const x = T.t.g.tpl; expect(x.map(e => e.on).sort()).toEqual([ORC, ORC2]); expect(x.map(e => [e.hits.length, e.save, e.dc, e.half, e.auto])).toEqual([[1, 'dex', 17, true, true], [1, 'dex', 17, true, true]]); expect(x[0].n).toBe(x[1].n);
});
test('@quick MD-141: a bot wizard far off walks up and casts; with a foe beside it, it casts and steps away', async () => {
  const far = table([hero('w', 'Wizard', 1, { slots: { used: { 1: 2 } } })], { [ORC]: { x: 17, y: 2 } }); await far.turn(); expect(far.t.g.pos['c:w'].x).toBeGreaterThan(2); expect(far.cast()).toMatchObject([{ name: 'Frostbite', acts: 2 }]);
  const near = table([hero('w', 'Wizard', 1, { slots: { used: { 1: 2 } } })], { [ORC]: { x: 3, y: 2 } }, { w: { x: 2, y: 2 } }); await near.turn(); expect(near.cast().length).toBe(1); const p = near.t.g.pos['c:w']; expect(Math.max(Math.abs(p.x - 3), Math.abs(p.y - 2))).toBeGreaterThan(1); expect(near.kinds()).not.toContain('g/strike');
});
test('@quick MD-141: a slot goes where it is worth it, and no friend is caught in a cone', () => {
  const foes = { [ORC]: { x: 4, y: 2 }, [ORC2]: { x: 5, y: 2 }, 'm:Orc Scrapper 3': { x: 5, y: 3 } }, T = table([hero('w', 'Wizard')], foes), pick = T => bestCast(T.t.g, 'c:w', T.pd.spellsOf('w'));
  const c = pick(T); expect(c.spell.name).toBe('Breathe Fire'); expect(c.on.length).toBe(3); expect(c.area).toMatchObject({ shape: 'cone', size: 15 });
  const pal = table([hero('w', 'Wizard'), hero('a', 'Fighter')], foes, { a: { x: 4, y: 3 } }), d = pick(pal); if (d.area) expect(d.on).not.toContain('c:a'); expect(d.on.every(k => k[0] === 'm')).toBe(true);
  expect(bestCast(T.t.g, 'c:w', T.pd.spellsOf('w'), { acts: 1 })).toMatchObject({ acts: 1, spell: { name: 'Force Barrage' } }); expect(bestCast(T.t.g, 'c:w', T.pd.spellsOf('w'), { acts: 0 })).toBeNull();
});
test('@quick MD-141: a bot cleric keeps to the weapon beside a foe, casts at one out of reach, and burns the undead', async () => {
  const make = f => { const T = table([hero('w', 'Cleric')], f); T.pd.attacksOf = () => [{ key: 'atk:m', label: 'Mace attack', reach: 5, bonus: 7, damageKey: 'dmg:m' }]; return T; };
  const beside = make({ [ORC]: { x: 3, y: 2 } }); await beside.turn(); expect(beside.cast()).toEqual([]); expect(beside.kinds()).toContain('g/strike');
  const off = make({ [ORC]: { x: 12, y: 2 } }); await off.turn(); expect(off.cast()).toMatchObject([{ name: 'Daze' }]);
  const dead = make({ [ZOM]: { x: 5, y: 2 } }); dead.find('w').level = 3; await dead.turn(); expect(dead.cast()).toMatchObject([{ name: 'Vitality Lash', acts: 2 }]); expect(dead.t.g.tpl[0]).toMatchObject({ type: 'vitality', dmg: '3d6', on: ZOM });
});
test('@quick MD-141: a critical failure takes double, a critical success nothing', () => {
  const T = table([hero('w', 'Wizard')], { [ORC]: { x: 5, y: 2 } }), hp = () => T.pd.bag.init.rows[0].hp.cur, x = { id: 'x', spell: 'Frostbite', by: 'c:w', save: 'con', dc: 17, dmg: '2d4', type: 'cold', half: true, auto: true, hits: [ORC] };
  applyHit(T.t, T.t.g, { ...x, saves: { [ORC]: false }, degs: { [ORC]: -1 } }, ORC, 6, T.pd); expect(hp()).toBe(38); applyHit(T.t, T.t.g, { ...x, saves: { [ORC]: true }, degs: { [ORC]: 2 } }, ORC, 6, T.pd); expect(hp()).toBe(38); applyHit(T.t, T.t.g, { ...x, saves: { [ORC]: true } }, ORC, 6, T.pd); expect(hp()).toBe(35);
});
test('@quick MD-141: the spells that roll to hit stand beside the weapons: numbers, two actions, one step of the attack penalty', () => {
  const at = (cls, l) => attacksOf(hero('w', cls, l), {}).find(a => a.spell), dmg = (cls, l) => sheetRolls(hero('w', cls, l), {}).find(r => /^sdmg:/.test(r.key));
  expect(at('Wizard', 1)).toMatchObject({ label: 'Telekinetic Projectile attack', bonus: 7, ranged: true, range: 30, acts: 2, type: 'bludgeoning', damageKey: 'sdmg:pf2:telekinetic-projectile' }); expect(at('Cleric', 3)).toMatchObject({ label: 'Divine Lance attack', bonus: 9, range: 60, type: 'spirit' });
  expect(dmg('Wizard', 1)).toMatchObject({ terms: [{ count: 2, sides: 6 }], bonus: 0, critAll: true }); expect(dmg('Cleric', 3).terms).toEqual([{ count: 3, sides: 4 }]); expect(at('Fighter', 3)).toBeUndefined();
  const T = table([hero('w', 'Wizard')], { [ORC]: { x: 6, y: 2 } }); T.pd.attacksOf = id => attacksOf(T.find(id), {}); const s = by(T.pd.spellsOf('w'))['Telekinetic Projectile'], p = () => pickAttack(T.t.g, 'c:w', T.pd); expect(p().attack.key).toBe(s.key);
  for (const acts of [1, 4, '2', 2.5]) expect(T.t.submit('g/eact', { key: 'c:w', act: 'action', atk: s.key, acts }), String(acts)).toBe(false);
  expect(T.t.submit('g/eact', { key: 'c:w', act: 'action', atk: s.key, acts: 2 })).toBe(true); expect(T.t.g.enc.acts['c:w']).toMatchObject({ used: 2, strikes: 1 }); expect(T.t.submit('g/eact', { key: 'c:w', act: 'action', atk: s.key, acts: 2 })).toBe(false); expect(p().attacks.some(a => a.acts)).toBe(false); expect(spellWhy(T.t.g, 'c:w', s, T.pd)).toBe('Takes 2 actions.');
});
test('@quick MD-141: a bot wizard throws at one foe near by and steps away from one beside it; it strikes once', async () => {
  const make = (at, foe) => { const T = table([hero('w', 'Wizard', 1, { slots: { used: { 1: 2 } } })], { [ORC]: foe }, { w: at }); T.pd.attacksOf = id => attacksOf(T.find(id), {}); T.pd.rollAttack = (id, k) => ({ ok: true, total: /^sdmg/.test(k) ? 7 : 25 }); return T; };
  const T = make({ x: 2, y: 2 }, { x: 6, y: 2 }); await T.turn(); expect(T.ops.filter(([k]) => k === 'g/eact')).toMatchObject([[, { atk: 'satk:pf2:telekinetic-projectile', acts: 2 }]].map(([, d]) => ['g/eact', d])); expect(T.pd.bag.init.rows[0].hp.cur).toBe(43); expect(T.cast()).toEqual([]);
  const near = make({ x: 5, y: 5 }, { x: 6, y: 5 }); await near.turn(); expect(near.kinds().filter(k => k === 'g/strike').length).toBe(1); const p = near.t.g.pos['c:w']; expect(Math.max(Math.abs(p.x - 6), Math.abs(p.y - 5))).toBeGreaterThan(1);
});
test('@quick MD-141: Fear leaves as much as the save says, wears off, and a corrected save takes it back', () => {
  const T = table([hero('w', 'Wizard')], { [ORC]: { x: 5, y: 2 } }), marks = () => (T.t.g.enc.stance[ORC] || {}).conds || {}, lay = (ok, deg) => { T.t.submit('g/tpl', { shape: 'sphere', x: 5, y: 2, size: 5, by: 'c:w', spell: 'Fear', save: 'wis', dc: 17, on: ORC, leaves: 'frightened', auto: true }); const id = T.t.g.tpl.at(-1).id; T.t.submit('g/tplsave', { id, key: ORC, ok, ...(deg ? { deg } : {}) }); return id; };
  lay(true, 2); expect(marks()).toEqual({}); lay(true); expect(marks()).toMatchObject({ frightened: { n: 1 } }); const id = lay(false, -1); expect(marks()).toMatchObject({ frightened: { n: 3 }, fleeing: { src: 'Fear' } });
  lay(true); expect(marks().frightened.n, 'the worse one stays').toBe(3); T.t.submit('g/endturn', {}); T.t.submit('g/endturn', {}); expect(marks().fleeing).toBeUndefined(); expect(marks().frightened.n).toBe(2);
  const F = table([hero('w', 'Wizard')], { [ORC]: { x: 5, y: 2 } }, {}, '5e'); F.t.submit('g/tpl', { shape: 'sphere', x: 5, y: 2, size: 5, by: 'c:w', spell: 'Fear', save: 'wis', dc: 17, on: ORC, leaves: 'frightened' }); expect(F.t.g.tpl.at(-1).leaves).toBeUndefined(); expect(id).toBeTruthy();
});
test('@quick MD-141: Bless is +1 to hit for its caster and the friends within 15 ft of them, wherever they stand, and ends when the caster falls', () => {
  const T = table([hero('w', 'Cleric'), hero('a', 'Fighter')], { [ORC]: { x: 3, y: 2 } }, { a: { x: 4, y: 3 } }), up = k => auraPlus(T.t.g, k); expect(up('c:a')).toBe(0);
  T.t.submit('g/boon', { key: 'c:w', name: 'blessing', on: ['c:w'] }); expect([up('c:w'), up('c:a'), up(ORC)]).toEqual([1, 1, 0]); expect(T.t.g.elog.at(-1)).toContain('blesses everybody near'); expect(spellWhy(T.t.g, 'c:w', by(T.pd.spellsOf('w')).Bless, T.pd)).toBe('It is still on.');
  expect(pickAttack(T.t.g, 'c:w', T.pd)).toMatchObject({ less: 1, lessWhy: '+1: Bless' }); T.t.submit('g/place', { key: 'c:a', x: 12, y: 3 }); expect(up('c:a')).toBe(0); T.t.submit('g/down', { key: 'c:w' }); T.t.submit('g/place', { key: 'c:a', x: 4, y: 3 }); expect(up('c:a')).toBe(0);
});
test('@quick MD-141: a bot cleric blesses with two friends near, once; a wizard with four friends frightens a tough, fresh foe and not a weak one', async () => {
  const pals = [hero('w', 'Cleric'), hero('a', 'Fighter'), hero('b', 'Fighter')], T = table(pals, { [ORC]: { x: 14, y: 3 } }, { a: { x: 3, y: 3 }, b: { x: 3, y: 1 } }); await T.turn(); expect(T.cast()).toMatchObject([{ name: 'Bless', acts: 2, level: 1 }]); expect(auraPlus(T.t.g, 'c:a')).toBe(1);
  expect((bestCast(T.t.g, 'c:w', T.pd.spellsOf('w')) || { spell: {} }).spell.name).not.toBe('Bless');
  const W = table([hero('w', 'Wizard'), hero('a', 'Fighter'), hero('b', 'Fighter'), hero('c', 'Rogue')], { [ORC]: { x: 7, y: 2 } }), few = bestCast(W.t.g, 'c:w', W.pd.spellsOf('w'), { tough: () => true }).spell.name; expect(few, 'three friends: the sure darts do a little more').toBe('Force Barrage');
  W.t.submit('g/seat', { bot: true, card: { cid: 'd', name: 'D', rules: 'pf2', cls: 'Fighter', level: 1, hp: { cur: 9, max: 9 }, ac: 15, speed: 25, conds: [] } }); W.t.submit('g/place', { key: 'c:d', x: 3, y: 12 }); const pick = tough => bestCast(W.t.g, 'c:w', W.pd.spellsOf('w'), { tough: () => tough }).spell.name; expect(pick(true)).toBe('Fear'); expect(pick(false)).not.toBe('Fear'); await W.turn(); expect(W.t.g.tpl[0]).toMatchObject({ spell: 'Fear', leaves: 'frightened', save: 'wis', on: ORC }); expect(W.t.g.tpl[0].dmg).toBeUndefined();
});
for (const width of [390, 320]) test(`MD-141: a person casts out of More: two targets, a choice of actions, the slot is spent, ${width} px`, async ({ page, app }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.automon', '0'); t.submit('g/rules', { id: 'pf2' });
    t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' }); pd.bag.init = { rows: [1, 2].map(n => ({ name: 'Orc Scrapper ' + n, ac: 18, hp: { cur: 200, max: 200 } })) };
    pd.bag.characters.push({ ...newCharacter('Wim', 'pf2'), id: 'w', class: 'Wizard', species: 'Human', level: 1, stats: { str: 10, dex: 14, con: 12, int: 18, wis: 12, cha: 10 }, hp: { cur: 40, max: 40 }, items: [] }); t.submit('g/seat', { bot: false, card: { cid: 'w', name: 'Wim', rules: 'pf2', cls: 'Wizard', level: 1, hp: { cur: 40, max: 40 }, ac: 15, speed: 25, conds: [] } });
    t.submit('g/place', { key: 'c:w', x: 2, y: 2 }); t.submit('g/place', { key: 'm:Orc Scrapper 1', x: 6, y: 2 }); t.submit('g/place', { key: 'm:Orc Scrapper 2', x: 6, y: 5 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:w', total: 25 }, { key: 'm:Orc Scrapper 1', total: 3 }, { key: 'm:Orc Scrapper 2', total: 2 }] }); });
  const strip = page.locator('#tabledrawer'), form = strip.locator('[data-group="cast"]'), flat = async () => expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const open = async re => { await strip.getByRole('button', { name: 'More…' }).click(); await strip.locator('[data-palette]').getByRole('button', { name: re }).click(); }, state = () => page.evaluate(() => { const g = window.__pdTable.view().game; return [(g.enc.acts['c:w'] || {}).used || 0, window.__pd.spellsOf('w').find(s => s.name === 'Force Barrage').slots.length, (window.__pd.charOps.find('w').slots || { used: {} }).used[1] || 0]; });
  await open(/^Force Barrage/); await expect(form.getByLabel('Actions')).toHaveValue('3'); await flat(); await form.getByLabel('Actions').selectOption('1'); await expect(form).toContainText('1d4+1 force'); await page.screenshot({ path: `test-results/shots/pf2-barrage-${width}.png` });
  await form.getByRole('button', { name: /^Cast/ }).click(); await expect.poll(state).toEqual([1, 1, 1]);
  await open(/^Electric Arc/); await expect(form).toContainText('DC 17 Reflex save'); await expect(form.locator('[aria-pressed="true"]')).toHaveCount(2); await flat(); await page.screenshot({ path: `test-results/shots/pf2-arc-${width}.png` });
  await form.getByRole('button', { name: /^Cast/ }).click(); await expect.poll(async () => (await state())[0]).toBe(3); await expect.poll(() => page.evaluate(() => window.__pd.bag.init.rows.map(r => r.hp.cur < 200 || (window.__pdTable.view().game.elog || []).join().includes('Electric Arc')))).toEqual([true, true]);
});
test('MD-141: a person throws Telekinetic Projectile from the turn strip: two actions, the damage lands', async ({ page, app }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.automon', '0'); t.submit('g/rules', { id: 'pf2' });
    t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' }); pd.bag.init = { rows: [{ name: 'Orc Scrapper 1', ac: 1, hp: { cur: 200, max: 200 } }] };
    pd.bag.characters.push({ ...newCharacter('Wim', 'pf2'), id: 'w', class: 'Wizard', species: 'Human', level: 1, stats: { str: 10, dex: 14, con: 12, int: 18, wis: 12, cha: 10 }, hp: { cur: 40, max: 40 }, items: [] }); t.submit('g/seat', { bot: false, card: { cid: 'w', name: 'Wim', rules: 'pf2', cls: 'Wizard', level: 1, hp: { cur: 40, max: 40 }, ac: 15, speed: 25, conds: [] } });
    t.submit('g/place', { key: 'c:w', x: 2, y: 2 }); t.submit('g/place', { key: 'm:Orc Scrapper 1', x: 6, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:w', total: 25 }, { key: 'm:Orc Scrapper 1', total: 3 }] }); });
  const strip = page.locator('#tabledrawer'); await expect(strip).toContainText('Telekinetic Projectile on Orc Scrapper 1, +7 to hit, 2 actions'); expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); await page.screenshot({ path: 'test-results/shots/pf2-throw-320.png' });
  await strip.getByRole('button', { name: /^Attack/ }).first().click(); await expect.poll(() => page.evaluate(() => { const u = window.__pdTable.view().game.enc.acts['c:w'] || {}, lost = 200 - window.__pd.bag.init.rows[0].hp.cur, e = (window.__pdTable.view().game.events || []).findLast(x => ['hit', 'shot', 'crit', 'miss'].includes(x.k)); return [u.used, u.strikes, !!e && (e.k === 'miss' ? lost === 0 : lost >= (e.k === 'crit' ? 4 : 2) && lost <= 24)]; })).toEqual([2, 1, true]);   // AC 1: a 1 misses, a 2 or 3 hits, more is a critical hit
});
test('MD-141: the sheet shows the slots by rank and names the spells; there is no list to pick from', async ({ app, page }) => {
  await page.setViewportSize({ width: 320, height: 700 }); await app.open({ seed: 5 });
  await app.run(async pd => { const o = pd.charOps, { newCharacter } = await import('/src/characters.js'); o.list().slice().forEach(c => o.remove(c.id)); pd.bag.characters.push({ ...newCharacter('Wim', 'pf2'), id: 'w', class: 'Wizard', species: 'Human', level: 3, hp: { cur: 30, max: 30 }, items: [], slots: { used: { 1: 1 } } }); });
  await app.nav.openSheet(); await expect(page.locator('#chslots')).toContainText('Rank 2'); await expect(page.locator('#chslots .ch-pip')).toHaveCount(5); await expect(page.locator('#chslots .ch-pip.spent')).toHaveCount(1);
  await expect(page.locator('#chownspells')).toContainText('Acid Grip (rank 2)'); await expect(page.locator('[data-sub="spells"]')).toHaveCount(0); expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); await page.locator('#chslots').screenshot({ path: 'test-results/shots/pf2-slots.png' });
});
test('MD-141: in the running game a bot wizard fights by spells: slots go, foes are hurt, nothing is left open', async ({ page, app }) => {
  test.setTimeout(150000); const errors = []; page.on('pageerror', e => errors.push(String(e))); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; t.submit('g/rules', { id: 'pf2' });
    t.submit('g/map', { enc: encode(makeMap(14, 9)), label: 'Yard' }); pd.bag.init = { rows: [1, 2, 3].map(n => ({ name: 'Orc Scrapper ' + n, ac: 15, hp: { cur: 14, max: 14 } })) };
    for (const [id, name, cls, y] of [['w', 'Wim', 'Wizard', 2], ['a', 'Ada', 'Fighter', 5]]) { pd.bag.characters.push({ ...newCharacter(name, 'pf2'), id, class: cls, species: 'Human', level: 3, stats: { str: 18, dex: 14, con: 14, int: 18, wis: 12, cha: 10 }, hp: { cur: 60, max: 60 }, items: [] }); t.submit('g/seat', { bot: true, card: { cid: id, name, rules: 'pf2', cls, level: 3, hp: { cur: 60, max: 60 }, ac: 18, speed: 25, conds: [] } }); t.submit('g/place', { key: 'c:' + id, x: 2, y }); }
    [1, 2, 3].forEach(n => t.submit('g/place', { key: 'm:Orc Scrapper ' + n, x: 8 + n, y: 1 + 2 * n })); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:w', total: 25 }, { key: 'c:a', total: 20 }, ...[1, 2, 3].map(n => ({ key: 'm:Orc Scrapper ' + n, total: 9 - n }))] }); });
  const look = () => page.evaluate(() => { const g = window.__pdTable.view().game, c = window.__pd.charOps.find('w'); return { round: g.enc && g.enc.round, phase: g.enc && g.enc.phase, defeat: !!(g.enc && g.enc.defeat), tpl: g.tpl.length, spent: Object.values((c.slots || { used: {} }).used || {}).reduce((a, b) => a + b, 0), hp: window.__pd.bag.init.rows.map(r => r.hp.cur), log: (g.ev || []).filter(e => e.k === 'spell').map(e => e.w) }; });
  await expect.poll(async () => { const s = await look(); return s.spent > 0 && s.hp.some(h => h < 14); }, { timeout: 60000 }).toBe(true); await expect.poll(async () => { const s = await look(); return s.phase !== 'combat' || s.round > 2; }, { timeout: 70000 }).toBe(true); await expect.poll(async () => (await look()).tpl, { timeout: 15000 }).toBe(0); expect(errors).toEqual([]);
});
