// v5.0 spell list, slice S1 (PD-320): c.spells entries produce the same roll rows as item spells; keys use the entry id.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sheetRolls, spellEntries, normalizeCharacter } from '../src/characters.js';

const pack = JSON.parse(readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url)));
const ref = { weapon: () => null, armor: () => null, spell: n => pack.spells.find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null };
const base = { id: 'x', name: 'X', class: 'Wizard', level: 5, stats: { int: { base: 16 } }, items: [] };
const spellKeys = rows => rows.filter(r => /^s(atk|dc|dmg|heal):/.test(r.key));
const norm = (rows, from, to) => JSON.stringify(spellKeys(rows).map(r => ({ ...r, key: r.key.replace(from, to) })));

test('@quick a list spell gives the same rows as the same spell carried as an item', () => {
  for (const n of ['Fire Bolt', 'Fireball', 'Cure Wounds', 'Sacred Flame']) {
    const asItem = sheetRolls({ ...base, items: [{ id: 'q1', name: n, type: 'scroll', uses: 1, equipped: false }] }, ref);
    const asList = sheetRolls({ ...base, spells: [{ id: 'q1', name: n, mode: 'known' }] }, ref);
    const a = spellKeys(asItem), b = spellKeys(asList);
    expect(b.length).toBeGreaterThan(0);
    expect(JSON.stringify(b.map(r => r.key))).toBe(JSON.stringify(a.map(r => r.key)));
    expect(norm(asList, 'q1', 'q1')).toBe(norm(asItem, 'q1', 'q1'));
  }
});
test('@quick a spellbook spell has rows only when prepared (cantrips always); invalid entries are dropped', () => {
  const book = (prepared) => sheetRolls({ ...base, spells: [{ id: 'b1', name: 'Fireball', mode: 'book', ...(prepared ? { prepared: true } : {}) }, { id: 'b2', name: 'Fire Bolt', mode: 'book' }] }, ref).map(r => r.key);
  expect(book(false).filter(k => /^s/.test(k))).toEqual(expect.arrayContaining(['satk:b2']));
  expect(book(false).some(k => k.endsWith(':b1'))).toBe(false);
  expect(book(true).some(k => k.endsWith(':b1'))).toBe(true);
  expect(spellEntries({ spells: [null, { id: '', name: 'X' }, { id: 'a', name: '  ' }, { id: 'a', name: 'Bless', mode: 'weird' }, { id: 'a', name: 'Dup' }, { id: 'c', name: 'bless' }, 'Shield', { id: 'd', name: 'Aid', mode: 'prepared' }] })).toEqual([{ id: 'a', name: 'Bless', mode: 'known' }, { id: 'sp-shield', name: 'Shield', mode: 'known' }, { id: 'd', name: 'Aid', mode: 'class', prepared: true }]);
});
test('@quick saved characters keep a cleaned spell list', () => {
  const c = { ...base, spells: [{ id: 's1', name: 'Shield', mode: 'class', prepared: true, junk: 1 }, 'Bless'] };
  const out = normalizeCharacter(c).character;
  expect(out.spells).toEqual([{ id: 's1', name: 'Shield', mode: 'class', prepared: true }, { id: 'sp-bless', name: 'Bless', mode: 'known' }]);
});
test('@quick an item and a list entry for one spell give one set of rows (the entry); scrolls stay items', () => {
  const ch = { ...base, items: [{ id: 'i1', name: 'Fireball', type: 'generic', uses: 1, equipped: false }, { id: 'i2', name: 'Scroll of Fireball', type: 'scroll', uses: 1, equipped: false }], spells: [{ id: 'sp-fireball', name: 'Fireball', mode: 'known' }] };
  const keys = sheetRolls(ch, ref).map(r => r.key).filter(k => /^s/.test(k));
  expect(keys.some(k => k.endsWith(':i1'))).toBe(false);
  expect(keys.some(k => k.endsWith(':sp-fireball'))).toBe(true);
  expect(keys.some(k => k.endsWith(':i2'))).toBe(true);
});

import { grantedSpells, expandedNames, innatePools, DOMAIN_SPELLS, EXPANDED_LISTS, SPECIES_CANTRIPS, TERRAINS, INNATE_SPELLS } from '../src/spellgrants.js';
import { listedSpells } from '../src/characters.js';
test('@quick every granted and expanded spell name is in the pack', () => {
  const names = [...Object.values(DOMAIN_SPELLS), ...Object.values(EXPANDED_LISTS), ...Object.values(TERRAINS).map(t => t.spells)].flatMap(t => t.flatMap(([, n]) => n)).concat(Object.values(SPECIES_CANTRIPS).flat(), Object.values(INNATE_SPELLS).flat().filter(x => typeof x === 'string'));
  const gaps = [];   // Blindness/Deafness was a pack gap until PD-324 added it
  for (const n of names) if (!gaps.includes(n)) expect(ref.spell(n), n).toBeTruthy();
});
test('@quick domain and oath spells arrive by level, are always prepared and give rows; the Fiend list widens the pick list; a Tiefling knows Thaumaturgy', () => {
  const life = (level) => ({ id: 'c', name: 'C', class: 'Cleric', subclass: 'Life Domain', level, stats: { wis: { base: 16 } }, items: [] });
  expect(grantedSpells(life(1)).map(e => e.name)).toEqual(['Bless', 'Cure Wounds']);
  expect(grantedSpells(life(5)).map(e => e.name)).toEqual(['Bless', 'Cure Wounds', 'Lesser Restoration', 'Spiritual Weapon', 'Beacon of Hope', 'Revivify']);
  expect(grantedSpells(life(1)).every(e => e.mode === 'always' && e.granted && e.src === 'Life Domain')).toBe(true);
  expect(sheetRolls(life(1), ref).some(r => r.key === 'sheal:sp-cure-wounds')).toBe(true);
  expect(listedSpells({ ...life(1), spells: [{ id: 'sp-bless', name: 'Bless', mode: 'class', prepared: true }] }).filter(e => e.name === 'Bless')).toHaveLength(1);   // a stored entry wins, no duplicate
  expect(grantedSpells({ id: 'p', name: 'P', class: 'Paladin', subclass: 'Oath of Devotion', level: 2 })).toEqual([]);
  expect(grantedSpells({ id: 'p', name: 'P', class: 'Paladin', subclass: 'Oath of Devotion', level: 3 }).map(e => e.name)).toEqual(['Protection from Evil and Good', 'Sanctuary']);
  expect([...expandedNames({ id: 'w', name: 'W', class: 'Warlock', subclass: 'The Fiend', level: 5 })].sort()).toEqual(['blindness/deafness', 'burning hands', 'command', 'fireball', 'scorching ray', 'stinking cloud']);
  expect(grantedSpells({ id: 't', name: 'T', class: 'Fighter', species: 'Tiefling', level: 1 }).map(e => e.name)).toEqual(['Thaumaturgy']);
});

test('@quick Circle of the Land spells follow the chosen terrain by druid level; no terrain, no spells', () => {
  const dru = (level, terrain) => ({ id: 'd', name: 'D', class: 'Druid', subclass: 'Circle of the Land', level, ...(terrain ? { terrain } : {}), items: [] });
  expect(grantedSpells(dru(5))).toEqual([]);
  expect(grantedSpells(dru(3, 'forest')).map(e => e.name)).toEqual(['Barkskin', 'Spider Climb']);
  expect(grantedSpells(dru(5, 'forest')).map(e => e.name)).toEqual(['Barkskin', 'Spider Climb', 'Call Lightning', 'Plant Growth']);
  expect(grantedSpells(dru(5, 'forest')).every(e => e.mode === 'always' && e.granted && e.src === 'Circle of the Land: Forest')).toBe(true);
  expect(Object.keys(TERRAINS)).toHaveLength(8); expect(grantedSpells(dru(5, 'nowhere'))).toEqual([]);
  expect(grantedSpells({ ...dru(5, 'forest'), class: 'Fighter', subclass: 'Champion' })).toEqual([]);
});
test('@quick a Tiefling gets Hellish Rebuke at 3 and Darkness at 5 as innate spells: one use per long rest, no slot, damage at level 2', () => {
  const t = (level, pools) => ({ id: 't', name: 'T', class: 'Warlock', species: 'Tiefling', level, ...(pools ? { pools } : {}), items: [], stats: { cha: { base: 16 } } });
  expect(grantedSpells(t(2)).map(e => e.name)).toEqual(['Thaumaturgy']);
  expect(grantedSpells(t(3)).map(e => e.name)).toEqual(['Thaumaturgy', 'Hellish Rebuke']);
  expect(grantedSpells(t(5)).map(e => e.name)).toEqual(['Thaumaturgy', 'Hellish Rebuke', 'Darkness']);
  expect(grantedSpells(t(3)).find(e => e.name === 'Hellish Rebuke').innate).toEqual({ pool: 'innate-hellish-rebuke', level: 2 });
  expect(innatePools(t(5)).map(p => p.id)).toEqual(['innate-hellish-rebuke', 'innate-darkness']);
  const rows = sheetRolls(t(3), ref), dc = rows.find(r => r.key === 'sdc:sp-hellish-rebuke'), dmg = rows.find(r => r.key === 'sdmg:sp-hellish-rebuke');
  expect(dc.innate).toEqual({ pool: 'innate-hellish-rebuke', name: 'Hellish Rebuke', level: 2 }); expect(dc.spell).toBeUndefined();   // no slot is spent
  expect(dmg.terms[0]).toMatchObject({ count: 3, sides: 10 }); expect(dmg.label).toContain('3d10');   // 2d10 at level 1 + 1d10 for casting it at level 2
});
