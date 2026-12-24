// Owner, 2026-12-23: more variety in new character names; none that was met lately.
import { test, expect } from '@playwright/test';
import { randomName } from '../src/names.js';
import { quickCharacter } from '../src/creator.js';
import { LIMITS } from '../src/characters.js';

const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
test('@quick a hundred new characters hardly ever share a name, and never one that was met', () => {
  const rng = seeded(5), names = Array.from({ length: 2000 }, () => randomName(rng)), firsts = names.map(n => n.split(' ')[0]);
  expect(new Set(firsts).size).toBeGreaterThan(300); expect(new Set(names).size).toBeGreaterThan(1800);
  for (const n of names) { expect(n).toMatch(/^[A-Z][A-Za-z' -]+$/); expect(n.length).toBeLessThanOrEqual(32); expect(n.length).toBeLessThan(LIMITS.name); }
  const met = []; for (let i = 0; i < 40; i++) { const n = randomName(rng, { species: 'Dragonborn', avoid: met }); expect(met.map(x => x.split(' ')[0])).not.toContain(n.split(' ')[0]); met.push(n); }
  expect(randomName(() => .5, { species: 'Elf', avoid: [randomName(() => .5, { species: 'Elf' })] })).toBeTruthy();   // all taken: a name all the same
});
test('@quick a dwarf is mostly named like a dwarf, whatever the subrace; an unknown people gets anybody\'s name', () => {
  const rng = seeded(9), of = sp => new Set(Array.from({ length: 400 }, () => randomName(rng, { species: sp }).split(' ')[0]));
  expect(of('Hill Dwarf').has('Durgan')).toBe(true); expect(of('Hill Dwarf').has('Aelith')).toBe(false); expect(of('Half-Elf').has('Aelith')).toBe(true); expect(of('Half-Orc').has('Thokk')).toBe(true); expect(of('Moth person').size).toBeGreaterThan(150);
  const c = quickCharacter(rng, { species: 'Gnome', avoid: ['Tink'] }).patch; expect(c.species).toBe('Gnome'); expect(c.name.split(' ')[0]).not.toBe('Tink');
});
