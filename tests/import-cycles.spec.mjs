// MD-266: the encounter's rules were nine modules importing each other in a ring, so none could be read, tested or moved alone. They may not grow back into one.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../src/table/', import.meta.url));
const RULES = ['turns', 'boonlist', 'burst', 'mire', 'boons', 'conds', 'stance', 'npc', 'bodies', 'offturn', 'encounter'].map(n => path.join(DIR, n + '.js'));
const importsOf = f => [...readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s[^;]*?from\s*['"](\.[^'"]+)['"]/gm)].map(m => path.resolve(path.dirname(f), m[1]));

test('@quick no module of the encounter\'s rules imports itself by way of others', () => {
  const seen = new Map(), deps = f => seen.get(f) || seen.set(f, importsOf(f)).get(f);
  const rings = RULES.filter(start => { const been = new Set(), todo = [...deps(start)]; while (todo.length) { const f = todo.pop(); if (f === start) return true; if (!been.has(f)) { been.add(f); todo.push(...deps(f)); } } return false; });
  expect(rings.map(f => path.basename(f)), 'move what both sides need into a leaf (turns.js, boonlist.js)').toEqual([]);
  expect(importsOf(path.join(DIR, 'encounter.js')).length, 'the imports are being read').toBeGreaterThan(10);
});
