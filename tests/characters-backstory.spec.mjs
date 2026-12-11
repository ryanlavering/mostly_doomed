// Characters spike, stage 7: the backstory generator is pure and seeded, honours tags and locks, and reads as sentences.
import { test, expect } from '@playwright/test';
import { genBackstory, renderBackstory } from '../src/backstory.js';
import * as D from '../src/backstory-data.js';
const seeded = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
const T = e => typeof e === 'string' ? e : e.t;

test('@quick the same seed gives the same backstory; different seeds differ', async () => {
  const ch = { species: 'Elf', class: 'Wizard', alignment: 'cg' };
  expect(genBackstory(seeded(5), ch)).toEqual(genBackstory(seeded(5), ch));
  const seen = new Set(); for (let i = 1; i < 12; i++) seen.add(JSON.stringify(genBackstory(seeded(i * 97), ch))); expect(seen.size).toBeGreaterThan(8);
});

test('@quick locked parts are kept, the two events differ, and tagged entries only appear for a matching character', async () => {
  const g = genBackstory(seeded(3), { class: 'Fighter' }, { origin: 'was kept', events: ['kept event', null] });
  expect(g.origin).toBe('was kept'); expect(g.events[0]).toBe('kept event'); expect(g.events[1]).not.toBe('kept event');
  const wizardOnly = new Set([...D.EVENTS, ...D.ORIGINS, ...D.QUIRKS].filter(e => typeof e !== 'string' && e.class && !e.class.includes('fighter') && !e.species && !e.align).map(T));
  for (let i = 1; i < 60; i++) { const p = genBackstory(seeded(i), { class: 'Fighter' }); for (const t of [p.origin, ...p.events, p.motivation, p.quirk]) expect(wizardOnly.has(t)).toBe(false); }
  const hits = Array.from({ length: 60 }, (_, i) => genBackstory(seeded(i + 1), { class: 'Bard' })).filter(p => [p.origin, ...p.events, p.quirk, p.motivation].some(t => /ballad|story|rhyme|hat/.test(t)));
  expect(hits.length).toBeGreaterThan(5);
});

test('@quick it renders five sentences with the name', async () => {
  const text = renderBackstory(genBackstory(seeded(9), {}), 'Vex');
  expect(text.match(/\. /g).length + 1).toBe(5); expect(text.startsWith('Vex ')).toBe(true); expect(text).toContain('Later, they ');
  expect(D.ORIGINS.length).toBeGreaterThanOrEqual(24); expect(D.EVENTS.length).toBeGreaterThanOrEqual(30);
});
