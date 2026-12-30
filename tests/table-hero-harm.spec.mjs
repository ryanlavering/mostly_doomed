// MD-204: bots of the first rules spend slots on damage spells: Magic Missile, Burning Hands, Fireball, Guiding Bolt.
import { test, expect } from './helpers/app.mjs';
import { heroHarm } from '../src/table/castplan.js';
import { playTurn } from '../src/table/botrun.js';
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
const S = (name, level, kind, range, dmg, type, more = {}) => ({ id: name, name, level, time: 'action', range, conc: false, ends: '', kind, dmg, type, slots: level ? [level] : [], ...more });
const MISSILE = S('Magic Missile', 1, 'sure', 120, '3d4+3', 'force', { per: { n: 1, sides: 4, plus: 1 } }), HANDS = S('Burning Hands', 1, 'area', 0, '3d6', 'fire', { shape: 'cone', size: 15, save: 'dex', dc: 13, half: true }), BALL = S('Fireball', 3, 'area', 150, '8d6', 'fire', { shape: 'sphere', size: 20, save: 'dex', dc: 13, half: true });
const FLAME = S('Sacred Flame', 0, 'save', 60, '1d8', 'radiant', { save: 'dex', dc: 13 }), GUIDING = S('Guiding Bolt', 1, 'attack', 120, '4d6', 'radiant', { key: 'satk:g' });
const BOLT = { key: 'satk:f', label: 'Fire Bolt spell attack', spell: true, ranged: true, range: 120, bonus: 5, dmg: '1d10', type: 'fire' }, GROW = { key: 'satk:g', label: 'Guiding Bolt spell attack', spell: true, ranged: true, range: 120, bonus: 5, type: 'radiant', slot: 1 };
function world(chars, orcs, spells, { slots = 4, foeHp = 30, at = [BOLT] } = {}) {
  let g = fight(chars, orcs); const ops = [], find = id => chars.find(c => c.id === id), key = 'c:' + chars[0].id;
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); if (g !== o) ops.push([k, d]); return g !== o; } };
  const pd = { attacksOf: () => at, handsOf: () => [], bag: { characters: chars, init: { rows: orcs.map((_, i) => ({ name: `Orc ${i + 1}`, hp: { cur: foeHp, max: 30 }, ac: 5 })) } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Claw', reach: 5, toHit: 3, damage: '1d6', type: 'slashing' }] }),
    healFor: () => ({ kind: 'slot', left: slots }), spellsOf: id => id === chars[0].id ? spells : [], castNow: (_c, id) => { slots--; return { ok: true, level: spells.find(s => s.id === id).level }; }, healChar: () => true };
  return { ops, turn: () => playTurn(t, g, key, pd, { rng: () => .5, isDM: true }), casts: () => ops.filter(o => o[0] === 'g/cast').map(o => o[1].name), did: k => ops.filter(o => o[0] === k).map(o => o[1]), get slots() { return slots; } };
}

test('@quick MD-204: a wizard casts Magic Missile, but keeps the slot when the last foe is nearly down', async () => {
  const w = world([hero('w1', 'Wizard')], [8], [MISSILE]); await w.turn(); expect(w.casts()).toEqual(['Magic Missile']); expect(w.slots).toBe(3); expect(w.did('g/tpl')[0]).toMatchObject({ on: 'm:Orc 1', dmg: '3d4+3', type: 'force' });
  const low = world([hero('w2', 'Wizard')], [8], [MISSILE], { foeHp: 8 }); await low.turn(); expect(low.casts()).toEqual([]); expect(low.did('g/strike')).toHaveLength(1);   // a Fire Bolt does
});

test('@quick MD-204: an area for several foes, never over a friend', async () => {
  const w = world([hero('s1', 'Wizard')], [12, 13, 14], [MISSILE, BALL]); await w.turn(); expect(w.casts()).toEqual(['Fireball']); expect(w.did('g/tpl')[0]).toMatchObject({ spell: 'Fireball', save: 'dex', dmg: '8d6' });
  const near = world([hero('s2', 'Wizard'), hero('s3', 'Fighter')], [3], [MISSILE, HANDS, BALL]); await near.turn(); expect(near.casts()).toEqual(['Magic Missile']);   // the fighter stands between them
});

test('@quick MD-204: a cleric throws a Guiding Bolt only with slots to spare for healing, else a Sacred Flame', async () => {
  const at = [{ key: 'atk:m', label: 'Mace', reach: 5, bonus: 2, dmg: '1d6', type: 'bludgeoning' }, GROW];
  const w = world([hero('c1', 'Cleric')], [12], [FLAME, GUIDING], { at }); await w.turn(); expect(w.did('g/strike')).toHaveLength(1); expect(w.did('g/eact').at(-1)).toMatchObject({ leveled: true });
  const few = world([hero('c2', 'Cleric')], [12], [FLAME, GUIDING], { at, slots: 2 }); await few.turn(); expect(few.casts()).toEqual(['Sacred Flame']); expect(few.did('g/strike')).toHaveLength(0);
});

test('@quick MD-204: which spells count, and what a higher slot does', () => {
  const list = heroHarm([MISSILE, { ...HANDS, slots: [] }, { ...BALL, conc: true }, FLAME, GUIDING, { ...MISSILE, id: 'x', slots: [2, 3] }], [GROW]); expect(list.map(s => [s.name, s.at, s.dmg, s.price])).toEqual([['Magic Missile', 1, '3d4+3', 4], ['Sacred Flame', 0, '1d8', 0], ['Guiding Bolt', 1, '4d6', 4], ['Magic Missile', 2, '4d4+4', 6]]);
  expect(heroHarm([MISSILE, FLAME], [], false).map(s => s.name)).toEqual(['Sacred Flame']);
});

test('MD-204: on the real sheets every bot caster has a damage spell it can use', async ({ page, app }) => {
  await app.open({ query: 'tablenet=loopback' }); const r = await page.evaluate(async () => {
    const pd = window.__pd, { heroHarm } = await import(new URL('src/table/castplan.js', document.baseURI).href), { startSpells } = await import(new URL('src/startkit.js', document.baseURI).href), out = {};
    for (const cls of ['Wizard', 'Sorcerer', 'Warlock', 'Bard', 'Cleric', 'Druid']) { const id = pd.charOps.create(cls); pd.charOps.edit(id, { class: cls, level: 1, stats: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(a => [a, { base: 16 }])), hp: { cur: 20, max: 20 } }); pd.charOps.edit(id, { spells: startSpells(pd.charOps.find(id)) });
      out[cls] = [1, 5].map(level => { pd.charOps.edit(id, { level }); for (let i = 0; i < 5 && pd.settle(id); i++); return heroHarm(pd.spellsOf(id), pd.attacksOf(id)).map(s => [s.name, s.kind, s.dmg, s.type, s.shape || ''].join(' ').trim()); }); }
    return out; });
  if (process.env.SHOW) console.log('LOG ' + JSON.stringify(r));
  expect(r.Wizard[0]).toContain('Magic Missile sure 3d4+3 force'); expect(r.Wizard[0].join()).toMatch(/Burning Hands area 3d6 fire cone/); for (const c of ['Wizard', 'Sorcerer']) expect(r[c][1].join()).toMatch(/Fireball area 8d6 fire \w+/); for (const c of ['Warlock', 'Bard']) expect(r[c][1].join()).toMatch(/Shatter area \dd8 thunder \w+/);
  expect(r.Cleric[0].join()).toMatch(/Guiding Bolt attack 4d6 radiant/); expect(r.Druid[0].join()).toMatch(/Thunderwave area 2d8 thunder \w+/);
});

test('MD-204: a Guiding Bolt from the real sheet costs its slot', async ({ page, app }) => {
  await app.open({ query: 'tablenet=loopback' }); const left = await page.evaluate(async () => {
    const pd = window.__pd, id = pd.charOps.create('Pia'); pd.charOps.edit(id, { class: 'Cleric', level: 1, stats: { wis: { base: 16 } }, spells: [{ id: 'sp-guiding-bolt', name: 'Guiding Bolt', mode: 'class', prepared: true }] });
    const was = pd.healFor(id).left, r = await pd.rollAttack(id, 'satk:sp-guiding-bolt', {}); await pd.rollAttack(id, 'sdmg:sp-guiding-bolt', {}); return [r.ok, was - pd.healFor(id).left]; });
  expect(left).toEqual([true, 1]);
});
