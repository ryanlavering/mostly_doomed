// MD-117: a character of the second edition (src/rulesets/pf2/sheet.js, gear.js, facts.js): attributes, ranks, hit points, armor, weapons; quick create; and the same numbers at the table.
import { test, expect } from './helpers/app.mjs';
import { quickCharacter } from '../src/creator.js';
import { newCharacter, normalizeCharacter, sheetRolls, levelUp, skillBonus, saveBonus, initiativeBonus, passivePerception, speedOf, hpGuide, levelUpReady } from '../src/characters.js';
import { rulesetOf } from '../src/rulesets/index.js';
import { CLASSES, ANCESTRIES, acOf, classDc, quickScores, PF2_SHEET } from '../src/rulesets/pf2/sheet.js';
import { WEAPONS, KITS, weapon, armor, slowBy } from '../src/rulesets/pf2/gear.js';
import { poolsOf } from '../src/resources.js';
import { planRoll } from '../src/sheetroll.js';
import { attacksOf, handsView, resistancesOf } from '../src/hooks.js';
import { ruleSets, rulesTrial } from '../src/game/roster.js';

const seeded = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const hero = (cls, species, stats, level = 1, items) => { const c = { ...newCharacter('x', 'pf2'), id: 'x', class: cls, species, level, stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, { base: v }])) }; return { ...c, items: items || PF2_SHEET.kit(c) }; };
const row = (c, key) => sheetRolls(c).find(r => r.key === key);
test('@quick MD-117: a fighter\'s numbers, worked out by hand', () => {
  const f = hero('Fighter', 'Human', { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 });
  expect([acOf(f).ac, speedOf(f), hpGuide(f).first, classDc(f), initiativeBonus(f), passivePerception(f)]).toEqual([18, 25, 20, 17, 6, 16]);   // 10+1+3+4; 25; 8+10+2; 10+4+3; wis 1 + expert 5
  expect(['con', 'dex', 'wis'].map(a => saveBonus(f, a))).toEqual([7, 7, 4]); expect(row(f, 'save:con').label).toBe('Fortitude save'); expect(['con', 'dex', 'wis'].map(a => saveBonus({ ...f, level: 3 }, a)), 'Will is expert from level 3').toEqual([9, 9, 8]);
  expect([row(f, 'atk:kit1').bonus, row(f, 'dmg:kit1').bonus, row(f, 'dmg:kit1').terms]).toEqual([9, 4, [{ count: 1, sides: 12 }]]); expect(skillBonus(f, 'arcana'), 'untrained adds not even the level').toBe(0);
  const up = levelUp({ ...f, hp: { max: 20, cur: 20 } }); expect([up.level, up.gain, up.asi]).toEqual([2, 12, false]); expect(levelUpReady({ ...f, xp: 1000 })).toBe(true); expect(levelUpReady({ ...f, xp: 999 })).toBe(false);
});
test('@quick MD-117: finesse, a rogue\'s damage, untrained arms, bare hands, armor that is too heavy', () => {
  const s = { str: 10, dex: 18, con: 12, int: 10, wis: 12, cha: 14 }, r = hero('Rogue', 'Elf', s); expect([acOf(r).ac, speedOf(r), row(r, 'atk:kit1').bonus, row(r, 'dmg:kit1').bonus]).toEqual([18, 30, 7, 4]);
  const cl = hero('Cleric', 'Elf', s, 1, [{ id: 'w', name: 'Rapier', type: 'melee', equipped: true }]); expect([row(cl, 'atk:w').bonus, row(cl, 'dmg:w').bonus]).toEqual([4, 0]);
  const bare = hero('Wizard', 'Dwarf', s, 1, [{ id: 'a', name: 'Full plate', type: 'armor', equipped: true }]); expect([acOf(bare).ac, speedOf(bare)]).toEqual([16, 10]); expect(row(bare, 'atk:unarmed').bonus).toBe(7);   // 10+6, not trained, no Dexterity; 20 - 10
  expect([slowBy(armor('Scale mail'), 2), slowBy(armor('scale mail'), 1), slowBy(armor('Full plate'), 4)]).toEqual([0, 5, 5]); expect(weapon('Longsword +1').damage).toBe('1d8');
});
test('@quick MD-117: a critical doubles all of the damage; a deadly weapon adds a die', () => {
  const r = hero('Rogue', 'Elf', { str: 10, dex: 18, con: 12, int: 10, wis: 12, cha: 14 }), plan = c => { const p = planRoll(c, row(c, 'dmg:kit1'), {}, 'dmg:kit1', () => null); return [p.res.terms.map(t => `${t.count}d${t.sides}`), p.res.mod]; };
  expect(plan(r)).toEqual([['1d6'], 4]); expect(plan({ ...r, active: { 'crit:dmg:kit1': true } })).toEqual([['2d6', '1d8'], 8]);
});
test('@quick MD-117: the table reads reach, range, hands and agile from these weapons', () => {
  const ref = rulesetOf({ system: 'pf2' }).ref(null), c = hero('Fighter', 'Human', { str: 18 }, 1, [{ id: 'g', name: 'Glaive', type: 'twohand', equipped: true }]), a = attacksOf(c, ref); expect(a).toHaveLength(1); expect(a[0]).toMatchObject({ key: 'atk:g', reach: 10, ranged: false, type: 'slashing', damageKey: 'dmg:g' });
  const d = attacksOf({ ...c, items: [{ id: 'd', name: 'Dagger', type: 'melee', equipped: true }] }, ref)[0]; expect(d).toMatchObject({ agile: true, thrown: true, range: 10 });
  const b = attacksOf({ ...c, items: [{ id: 'b', name: 'Longbow', type: 'ranged', equipped: true }] }, ref)[0]; expect(b).toMatchObject({ ranged: true, range: 100, long: 200 }); expect(handsView(c, ref).used).toBe(2);
});
test('@quick MD-117: quick create: every class, ancestry and level is whole; the main attribute is +3 or +4; two boosts never land on one attribute in a step', () => {
  const rng = seeded(3);
  for (const cls of Object.keys(CLASSES)) for (const species of Object.keys(ANCESTRIES)) for (const level of [1, 4]) {
    const { patch: p } = quickCharacter(rng, { system: 'pf2', class: cls, species, level, scores: { str: 3, dex: 3, con: 3, int: 3, wis: 3, cha: 3 } }), c = { ...newCharacter('x', 'pf2'), ...p, id: 'x' }, s = Object.fromEntries(Object.entries(p.stats).map(([k, v]) => [k, v.base]));
    expect(Object.values(s).every(v => v >= 8 && v <= 18 && v % 2 === 0), JSON.stringify(s)).toBe(true); expect(Object.values(s).reduce((a, b) => a + b, 0)).toBe(78); expect(s[CLASSES[cls].key]).toBeGreaterThanOrEqual(16);
    expect([p.level, p.xp, p.hp.max]).toEqual([level, (level - 1) * 1000, hpGuide(c).total]); expect('alignment' in p || 'hitDie' in p).toBe(false); const n = Object.keys(p.proficient.skills); expect(n).toHaveLength(CLASSES[cls].pick + Math.max(0, (s.int - 10) / 2)); expect(n).toEqual(expect.arrayContaining(CLASSES[cls].own)); expect(n).not.toContain('perception');
    expect(normalizeCharacter(c).dropped).toEqual([]); expect(rulesetOf(c).card(c, null).facts.map(f => f.value).join()).not.toMatch(/NaN|undefined/); expect(sheetRolls(c).some(r => r.kind === 'ATTACK' && r.key !== 'atk:unarmed')).toBe(true);
  }
  expect(quickScores('Fighter', 'Dwarf', 'Warrior')).toEqual({ str: 18, dex: 12, con: 16, int: 10, wis: 14, cha: 8 }); for (const l of Object.values(KITS)) for (const [name, type] of l) expect(type === 'shield' || (type === 'armor' ? armor(name) : weapon(name)), name).toBeTruthy(); expect(new Set(WEAPONS.map(w => w.name)).size).toBe(WEAPONS.length);
});
test('@quick MD-117: nothing of 5e\'s classes and species comes along: no Second Wind, no resistance to poison', () => {
  for (const cls of Object.keys(CLASSES)) expect(poolsOf(hero(cls, 'Dwarf', { str: 14 })).map(p => p.id)).toEqual(cls === 'Cleric' ? ['font'] : []); expect([...resistancesOf(hero('Fighter', 'Dwarf', { str: 14 })).resist]).toEqual([]);
  const five = { class: 'Fighter', species: 'Dwarf', level: 1 }; expect(poolsOf(five).map(p => p.name)).toContain('Second Wind'); expect([...resistancesOf(five).resist]).toEqual(['poison']);
});
test('@quick MD-127: New game offers them after 5e, and says what they lack', () => { expect(ruleSets()).toEqual(['5e', 'pf2']); expect(rulesTrial('5e')).toBe(''); expect(rulesTrial('pf2')).toContain('early trial'); });
test('MD-117: in the page: made, seated, armed; the sheet opens at 390 and 320', async ({ app, page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e))); await page.setViewportSize({ width: 390, height: 760 }); await app.open({ query: '' });
  const r = await page.evaluate(async () => { const pd = window.__pd, id = await pd.randomCharacter({ system: 'pf2', class: 'Fighter', level: 2 }), c = pd.charOps.find(id), card = pd.memberCard(id), a = pd.attacksOf(id)[0], key = a.damageKey, hit = pd.rollAttack(id, a.key), dmg = pd.rollAttack(id, key, { crit: true }), save = pd.rollSave(id, 'dex', { dc: 5 });
    const { cardFor } = await import('/src/table/party.js'); return { system: c.system, def: pd.defenseOf(id), pub: cardFor(c), facts: card.textContent, label: a.label, hit: hit.ok, dmg: dmg.total, save: save.ok, id }; });
  expect(r).toMatchObject({ system: 'pf2', label: 'Greatsword attack', hit: true, save: true }); expect(r.pub.ac).toBe(r.def.ac); expect(r.def.ac).toBeGreaterThanOrEqual(18); expect(r.dmg).toBeGreaterThanOrEqual(8); for (const w of ['AC', 'Perc', 'Fort', 'Refl', 'Will', 'DC']) expect(r.facts).toContain(w);
  await page.evaluate(id => window.__pd.showSheet && window.__pd.showSheet(id), r.id); await page.waitForTimeout(500); for (const width of [390, 320]) { await page.setViewportSize({ width, height: 760 }); await page.waitForTimeout(150); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `test-results/shots/pf2-sheet-${width}.png` }); }
  expect(errors).toEqual([]);
});
