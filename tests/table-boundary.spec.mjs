// PD-355 step 1: the D&D layer (src/table, src/map) reaches the dice app only through src/table/host.js. Pure node, no browser.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOST_MEMBERS } from '../src/table/host.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const HOST = path.join(SRC, 'table', 'host.js');
// Modules outside src/table and src/map that the D&D layer may import (relative to src/). Growing this list is a boundary decision.
// rulesets/table.js (MD-15): the table's side of the rule sets, a leaf that holds only pure rule parts.
// art/icons.js (MD-143): the drawn icons, a leaf that imports only its own paths and knows nothing of the game or the dice app.
const ALLOW = new Set(['characters.js', 'armor.js', 'rulesets/table.js', 'art/icons.js']);
const LIB = path.join(ROOT, 'lib', 'game_table');   // the shared table library (its own repo later)

const files = ['table', 'map'].flatMap(d => fs.readdirSync(path.join(SRC, d)).filter(f => f.endsWith('.js')).map(f => path.join(SRC, d, f))).filter(f => f !== HOST);
const code = f => fs.readFileSync(f, 'utf8').replace(/(^|\s)\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/.*$/gm, '$1');
const rel = f => path.relative(ROOT, f);

test('table and map code never name window.__pd directly', () => {
  const bad = [];
  for (const f of files) { const c = code(f); if (/\b__pd\b/.test(c) || /window\s*\[\s*['"`]__pd['"`]/.test(c)) bad.push(rel(f)); }
  expect(bad, 'use host() from src/table/host.js instead').toEqual([]);
});

test('imports outside src/table and src/map stay on the allowlist', () => {
  const bad = [];
  for (const f of files) {
    for (const m of code(f).matchAll(/(?:import|export)\s[^;]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const spec = m[1] || m[2]; if (!spec.startsWith('.')) { bad.push(`${rel(f)}: bare import ${spec}`); continue; }
      const target = path.resolve(path.dirname(f), spec);
      if (target.startsWith(path.join(SRC, 'table') + path.sep) || target.startsWith(path.join(SRC, 'map') + path.sep) || target.startsWith(LIB + path.sep)) continue;
      if (target.startsWith(SRC + path.sep) && ALLOW.has(path.relative(SRC, target))) continue;
      bad.push(`${rel(f)}: ${spec}`);
    }
  }
  expect(bad).toEqual([]);
});

test('every host member the code uses is declared in host.js, and every declared member is used', () => {
  const used = new Map();
  const note = (name, f) => { (used.get(name) || used.set(name, new Set()).get(name)).add(rel(f)); };
  for (const f of files) {
    const c = code(f);
    for (const re of [/(?<![\w.$'"`])pd\s*(?:\(\s*\))?\s*\??\.\s*(\w+)/g, /host\s*\(\s*\)\s*\??\.\s*(\w+)/g, /\(\s*(?:pd(?:\s*\(\s*\))?|host\s*\(\s*\))\s*\|\|\s*\{\s*\}\s*\)\s*\.\s*(\w+)/g])
      for (const m of c.matchAll(re)) note(m[1], f);
  }
  const undeclared = [...used.keys()].filter(k => !(k in HOST_MEMBERS)).map(k => `${k} (${[...used.get(k)].join(', ')})`);
  expect(undeclared, 'add it to HOST_MEMBERS in src/table/host.js, with a group and a comment').toEqual([]);
  expect(Object.keys(HOST_MEMBERS).filter(k => !used.has(k)), 'declared but unused: remove from host.js').toEqual([]);
  for (const [k, v] of Object.entries(HOST_MEMBERS)) { expect(['dice', 'characters', 'storage', 'rules']).toContain(v.group); expect(v.doc.length, k).toBeGreaterThan(10); }
});
