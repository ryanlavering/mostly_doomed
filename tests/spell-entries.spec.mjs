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
