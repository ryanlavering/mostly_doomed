// MD-122: the second edition's monsters (src/rulesets/pf2/bestiary.js), how big a fight it asks for (threat.js) and what it brings (reward.js); and that a table of 5e never meets them.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { TABLE_RULES } from '../src/rulesets/index.js';
import { BESTIARY } from '../src/rulesets/pf2/bestiary.js';
import { makePacks } from '../src/packref.js';
import { monsterInfo, saveModOf, resistancesOf, damageTaken } from '../src/hooks.js';
import { pickMonsters, pickBoss, TOUGH } from '../src/map/scene.js';
import { PLACES, poolFor } from '../src/map/scenetables.js';
import { SAMPLES, sampleExport } from '../src/map/samples.js';
import { foeXp } from '../src/table/xppane.js';

const { threat: T, reward } = TABLE_RULES.pf2, mon = n => BESTIARY.find(m => m.name === n), seeded = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const at = rules => makePacks({ ops: () => ({ handGuard: { rules: () => rules } }) });
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };

test('@quick MD-122: every creature is whole, and its book is credited', () => {
  expect(BESTIARY.length).toBeGreaterThanOrEqual(45); expect(new Set(BESTIARY.map(m => m.name)).size).toBe(BESTIARY.length);
  for (const m of BESTIARY) {
    const i = monsterInfo(m); expect(m.cr >= -1 && m.cr <= 5 && m.ac >= 12 && m.hp >= 4 && i.speed >= 10, m.name).toBe(true); expect(i.attacks.length, m.name).toBeGreaterThan(0);
    for (const a of i.attacks) { expect(a.damage, `${m.name} ${a.name}`).toMatch(/^\d+d\d+([+-]\d+)?$/); expect(a.type && a.toHit > 0 && a.reach >= 5 && (!a.ranged || a.range >= 10), `${m.name} ${a.name}`).toBe(true); }
    expect(Object.keys(m).filter(k => /desc|text|note/i.test(k)), 'numbers only').toEqual([]);
  }
  expect(readFileSync(new URL('../NOTICE.md', import.meta.url), 'utf8')).toContain('Pathfinder Monster Core © 2024 Paizo Inc., Authors: Alexander Augunas, Dennis Baker');
});
test('@quick MD-122: a table meets the monsters of its own rules, by name too', () => {
  const five = at(''), two = at('pf2'); expect(two.monsterPool()).toBe(BESTIARY); expect(five.monsterPool().some(m => m.system === 'pf2')).toBe(false); expect(at('5e').monsterPool().length).toBe(five.monsterPool().length);
  expect([five.monsterByName('Wolf').cr, two.monsterByName('wolf').cr]).toEqual(['1/4', 1]); expect(five.monsterByName('Goblin Warrior')).toBe(null); expect(makePacks({ ops: () => null }).monsterByName('Wolf').cr).toBe('1/4');
});
test('@quick MD-122: bonuses, saves and sight are read as they are', () => {
  const w = mon('Wolf'), i = monsterInfo(w); expect(i.mods).toEqual(w.mods); expect(i.passive).toBe(w.passive); expect(['con', 'dex', 'wis'].map(a => saveModOf(w, a))).toEqual([w.saves.con, w.saves.dex, w.saves.wis]); expect(saveModOf(w, 'str')).toBe(w.mods.str);
  expect([i.sight, monsterInfo(mon('Goblin Warrior')).sight]).toEqual([0, 60]);
});
test('@quick MD-122: weakness and resistance are numbers, Hardness comes off everything', () => {
  const hit = (n, amount, type, how) => damageTaken(amount, type, resistancesOf(mon(n)), how);
  expect(hit('Zombie Shambler', 6, 'slashing')).toEqual({ applied: 11, why: 'weak to it' }); expect(hit('Zombie Shambler', 6, 'bludgeoning')).toEqual({ applied: 6, why: '' });
  expect(hit('Skeleton Guard', 7, 'piercing')).toEqual({ applied: 2, why: 'resistant' }); expect(hit('Skeleton Guard', 3, 'piercing').applied).toBe(0); expect(hit('Skeleton Guard', 9, 'poison')).toEqual({ applied: 0, why: 'immune' });
  expect(hit('Animated Armor', 12, 'fire').applied).toBe(3); expect(hit('Gargoyle', 12, 'slashing').applied).toBe(7); expect(hit('Gargoyle', 12, 'slashing', { weapon: true, adamantine: true }).applied).toBe(12);
  expect(hit('Werewolf', 8, 'slashing', { weapon: true, silvered: true }).applied).toBe(13); expect(hit('Werewolf', 8, 'slashing').applied).toBe(8); expect(hit('Zombie Shambler', 0, 'slashing').applied).toBe(0);
});
test('@quick MD-122: a fight is measured by levels, and its XP is not split', () => {
  expect([-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 6].map(d => T.worth(5 + d, [5, 5, 5, 5]))).toEqual([0, 10, 15, 20, 30, 40, 60, 80, 120, 160, 160]); expect(T.budget([1, 1, 1, 1])).toBe(80); expect([T.crowd(6), T.each(80, 4)]).toEqual([1, 80]);
  const g = { rules: 'pf2', cards: Object.fromEntries([1, 2, 3, 4].map(n => ['p' + n, { card: { cid: 'c' + n, level: 2 } }])), award: { cids: ['c1', 'c2', 'c3', 'c4'] } };
  expect(foeXp(['Wolf 1', 'Wolf 2', 'Ogre Warrior', 'Nobody'], BESTIARY, g)).toEqual({ total: 120, unknown: ['Nobody'] }); expect([reward.share(120, 4), reward.share(120, 0)]).toEqual([120, 0]);
});
test('@quick MD-122: every place has a fair fight for levels 1 to 4', () => {
  const rng = seeded(5);
  for (const p of PLACES) for (const lv of [1, 2, 3, 4]) for (const [tough, share] of Object.entries(TOUGH)) {
    const levels = [lv, lv, lv, lv], pool = poolFor(BESTIARY, p.id, m => T.worth(m.cr, levels) > 0 && m.cr <= lv + 1), worth = l => l.reduce((n, m) => n + T.worth(m.cr, levels), 0);
    for (let i = 0; i < 6; i++) { const l = pickMonsters(pool, levels, rng, { T, share, maxCount: 6 }), w = `${p.id}, level ${lv}, ${tough}: ${l.map(m => m.name)}`; expect(l.length, w).toBeGreaterThan(0); expect(worth(l), w).toBeLessThanOrEqual(Math.max(T.budget(levels) * share * 1.1, 30)); expect(l.every(m => m.cr <= lv + 1), w).toBe(true); }
  }
  const big = pickBoss(BESTIARY, [2, 2, 2, 2], rng, { T, share: 1.5 }); expect(big.length).toBeGreaterThan(1); expect(T.worth(big[0].cr, [2, 2, 2, 2])).toBeGreaterThanOrEqual(T.worth(big[1].cr, [2, 2, 2, 2]) * 3);
});
test('@quick MD-122: a scene rolled at a second-edition table is filled with its own monsters', async () => {
  const store = {}, was = globalThis.localStorage; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  try {
    const { populate } = await import('../src/table/encpane.js'), { loadMapRecord, loadLocal } = await import('../src/map/mappane.js'), names = new Set();
    for (let seed = 1; seed <= 12; seed++) {
      const s = SAMPLES[seed % SAMPLES.length], t = { meta: { roomId: 'pf2' + seed }, submit() {}, emit() {}, view: () => ({ me: 'dm', game: g }) }; loadMapRecord(t, { ...sampleExport(s), name: s.name });
      const m = loadLocal(t), i = m.cells.indexOf('o'), g = { rules: 'pf2', map: { w: m.w, h: m.h, label: s.name, cells: m.cells }, pos: { 'c:a': { x: i % m.w, y: Math.floor(i / m.w), sz: 1 } }, cards: Object.fromEntries([1, 2, 3, 4].map(n => ['p' + n, { card: { cid: n === 1 ? 'a' : 'b' + n, level: 1 } }])), loot: [] }, pd = { bag: {}, save() {}, monsterPool: at('pf2').monsterPool };
      populate(t, g, pd, seeded(seed)); const foes = Object.keys(loadLocal(t).staged).filter(k => k[0] === 'm').map(k => k.slice(2).replace(/\s+\d+$/, '')); expect(foes.length).toBeGreaterThan(0); foes.forEach(n => names.add(n));
      const row = pd.bag.init.rows[0], rec = mon(row.name.replace(/\s+\d+$/, '')); expect([row.ac, row.hp.max]).toEqual([rec.ac, rec.hp]); expect(foes.reduce((n, f) => n + T.worth(mon(f).cr, [1]), 0)).toBeLessThanOrEqual(270);
    }
    expect([...names].every(mon)).toBe(true); expect(names.size).toBeGreaterThan(4);
  } finally { if (was) globalThis.localStorage = was; }
});
