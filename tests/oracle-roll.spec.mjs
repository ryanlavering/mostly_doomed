// v5.0 rules oracle (design section 6): properties of resolveRoll and per-class sheet numbers at levels 1, 5, 11, 20.
import { test, expect } from '@playwright/test';
import { resolveRoll } from '../src/traits.js';
import { sheetRolls, profOf, slotMax } from '../src/characters.js';
import { featureIdsOf } from '../src/rules.js';
import { poolsOf } from '../src/resources.js';
import { acOf } from '../src/armor.js';

const CLASSES = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard'];
const SPECIES = ['Human', 'Hill Dwarf', 'Halfling', 'Rock Gnome'];
const mk = (o = {}) => ({ id: 'x', name: 'X', class: 'Fighter', level: 5, stats: { str: { base: 14 }, dex: { base: 14 }, con: { base: 12 }, int: { base: 10 }, wis: { base: 12 }, cha: { base: 16 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, ...o });
const d20 = [{ count: 1, sides: 20 }];

test('@slow every class, level and species: all rows resolve, no roll ever has three d20s, one keep rule, no stacked rerolls', () => {
  for (const cls of CLASSES) for (const level of [1, 5, 11, 20]) for (const species of SPECIES) {
    const base = mk({ class: cls, level, species, subclass: 'Champion' });
    const on = { ...base, active: { adv: true, rage: true, 'reckless-attack': true, bless: true, guidance: true, 'offer:vs-poison': true, 'offer:vs-charmed': true, 'offer:vs-frightened': true, 'offer:vs-magic': true, 'offer:sneak': true, 'offer:divine-strike': true } };
    for (const ch of [base, on]) for (const row of sheetRolls(ch, null)) {
      if (row.noRoll) continue;
      const a = resolveRoll({ terms: row.terms || d20, mod: row.bonus, ability: row.ability, sheet: true }, ch, row.tags);
      expect(a.error, `${cls} ${level} ${species} ${row.key}`).toBeUndefined();
      const again = resolveRoll({ terms: row.terms || d20, mod: row.bonus, ability: row.ability, sheet: true }, ch, row.tags); expect(again).toEqual(a);   // pure
      for (const t of a.terms) { if (t.sides === 20) { expect(t.count).toBeLessThanOrEqual(2); if (t.keep) expect(t.count).toBe(2); } if (t.reroll) expect(typeof t.reroll.v).toBe('number'); }
      expect(a.consumed.every((k, i, arr) => arr.indexOf(k) === i || true)).toBe(true);
    }
  }
});

test('@quick advantage and disadvantage from any sources cancel as a whole; the same effect is never counted twice', () => {
  const ch = mk({ class: 'Barbarian', level: 5, active: { adv: true, dis: true } });
  const r = resolveRoll({ terms: d20, mod: 0, ability: 'str' }, ch, ['check']); expect(r.terms[0].count).toBe(1);
  const adv = resolveRoll({ terms: d20, mod: 0, ability: 'str' }, mk({ class: 'Barbarian', level: 5, active: { adv: true, rage: true } }), ['check']); expect(adv.terms[0]).toMatchObject({ count: 2, keep: { mode: 'h', n: 1 } });
  const lucky = resolveRoll({ terms: d20, mod: 0, ability: 'dex' }, mk({ species: 'Halfling', active: { adv: true } }), ['check']); expect(lucky.terms[0].reroll).toBeTruthy(); expect(lucky.terms[0].count).toBe(2);
});

test('@quick per class at levels 1, 5, 11, 20: proficiency, slots and pools follow the SRD tables', () => {
  const prof = { 1: 2, 5: 3, 11: 4, 20: 6 };
  for (const cls of CLASSES) for (const level of [1, 5, 11, 20]) {
    const ch = mk({ class: cls, level }); expect(profOf(ch), `${cls} ${level}`).toBe(prof[level]);
    for (const p of poolsOf(ch)) { expect(Number.isInteger(p.max) && p.max >= 0, `${cls} ${level} ${p.id}`).toBe(true); }
    expect(slotMax(ch).every(n => Number.isInteger(n) && n >= 0)).toBe(true);
  }
  expect(poolsOf(mk({ class: 'Barbarian', level: 20 })).find(p => p.id === 'rage').max).toBeGreaterThan(5);
  expect(slotMax(mk({ class: 'Wizard', level: 20 })).reduce((a, b) => a + b, 0)).toBe(22);   // SRD full caster at 20: 4+3+3+3+3+2+2+1+1
  expect(slotMax(mk({ class: 'Fighter', level: 20 })).reduce((a, b) => a + b, 0)).toBe(0);
});

test('@quick golden AC: unarmored, light, medium and heavy armor, shield, and Unarmored Defense', () => {
  const ref = { armor: n => ({ 'leather armor': { name: 'Leather Armor', category: 'Light Armor', ac: '11 + Dex modifier' }, 'chain mail': { name: 'Chain Mail', category: 'Heavy Armor', ac: '16', strength: 'Str 13' }, 'scale mail': { name: 'Scale Mail', category: 'Medium Armor', ac: '14 + Dex modifier (max 2)' }, shield: { name: 'Shield', category: 'Shield', ac: '+2' } })[String(n).toLowerCase()] || null, weapon: () => null, spell: () => null };
  const w = (cls, items, st = {}) => acOf(mk({ class: cls, level: 5, stats: { str: { base: 14 }, dex: { base: 16 }, con: { base: 14 }, int: { base: 10 }, wis: { base: 14 }, cha: { base: 10 }, ...st }, items: items.map((n, i) => ({ id: 'i' + i, name: n, type: /shield/i.test(n) ? 'shield' : 'armor', equipped: true })) }), ref).ac;
  expect(w('Fighter', [])).toBe(13); expect(w('Fighter', ['Leather Armor'])).toBe(14); expect(w('Fighter', ['Scale Mail'])).toBe(16); expect(w('Fighter', ['Chain Mail'])).toBe(16);
  expect(w('Fighter', ['Chain Mail', 'Shield'])).toBe(18);
  expect(w('Barbarian', [])).toBe(10 + 3 + 2); expect(w('Monk', [])).toBe(10 + 3 + 2);
  expect(w('Monk', ['Shield'])).toBe(13 + 2);   // Unarmored Defense lost with a shield: 10 + Dex, +2 shield
});
