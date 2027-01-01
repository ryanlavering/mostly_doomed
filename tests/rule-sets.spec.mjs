// Rule 2 of docs/design/rule-sets.md: no new "is it 5e?" outside the rule set's own files. The number per file may fall, not rise.
// Counted: every place the rule set's id is written as a string ('5e'), which covers comparisons and defaults. Exempt: src/rulesets/ and SHEETS.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { rulesetOfTable, TABLE_RULES, UNKNOWN_TABLE, RULESETS } from '../src/rulesets/index.js';
import { game, RULE_OPS } from '../src/table/pd-game.js';
import { tickBots } from '../src/table/botrun.js';
import { encode, makeMap } from '../src/map/grid.js';

/* Lower these when a file loses some (a merge included); never raise one, and give a new file none. */
const ALLOWED = {
  'src/characters.js': 14,
  'src/charui.js': 23,
  'src/creator.js': 5,
  'src/hostapi.js': 2,
  'src/rules.js': 3,
  'src/spellgrants.js': 1,
  'src/startkit.js': 1,
  'src/table/party.js': 1,
};

const root = new URL('../', import.meta.url);
const files = readdirSync(new URL('src/', root), { recursive: true }).map(f => 'src/' + f.replaceAll('\\', '/')).filter(f => /\.m?js$/.test(f) && !f.startsWith('src/rulesets/')).sort();
const count = f => {
  let s = readFileSync(new URL(f, root), 'utf8');
  if (f === 'src/characters.js') s = s.replace(/^export const SHEETS = [\s\S]*?\};$/m, '');
  return (s.match(/(['"`])5e\1/g) || []).length;
};

test('@quick no new literal 5e outside the rule set\'s own files', () => {
  const found = Object.fromEntries(files.map(f => [f, count(f)]).filter(([, n]) => n));
  const over = Object.entries(found).filter(([f, n]) => n > (ALLOWED[f] || 0)).map(([f, n]) => `${f}: ${n}, allowed ${ALLOWED[f] || 0}`);
  expect(over, 'ask the rule set instead (SHEETS, src/rulesets/)').toEqual([]);
});

/* MD-15: these parts are asked for through the table's rule set. */
const PARTS = ['check', 'turn', 'down', 'conditions', 'distance', 'rest', 'reward', 'light', 'threat', 'familiar'];
test('@quick the table asks g.rules: missing means 5e, and an unknown set answers every member of 5e', () => {
  expect(rulesetOfTable(null)).toBe(TABLE_RULES['5e']); expect(rulesetOfTable({})).toBe(TABLE_RULES['5e']); expect(rulesetOfTable({ rules: 'pf9' })).toBe(UNKNOWN_TABLE); expect(rulesetOfTable({ rules: 'toString' })).toBe(UNKNOWN_TABLE);
  for (const id of Object.keys(RULESETS)) expect(rulesetOfTable({ rules: id }).known, id).toBe(true);
  for (const part of PARTS) expect(Object.keys(UNKNOWN_TABLE[part]).sort(), part).toEqual(Object.keys(TABLE_RULES['5e'][part]).sort());
  for (const part of PARTS) for (const m of Object.keys(TABLE_RULES['5e'][part])) expect(Object.keys(TABLE_RULES.toy[part]), `toy ${part}.${m}`).toContain(m);
});

test('@quick the parts of a rule set that the table uses are pure: they import nothing', () => {
  for (const f of PARTS) expect(readFileSync(new URL(`src/rulesets/5e/${f}.js`, root), 'utf8'), f).not.toMatch(/^\s*import\b|^export[^\n]*\bfrom\s*['"]/m);
});

test('@quick a table of rules this version does not know is kept: the rule ops change nothing, nothing throws, no bot plays', () => {
  const ctx = { host: 'dm', isActive: () => true }, red = (g, k, d = {}) => game.reduce(g, { k, d, a: 'dm', s: 1 }, ctx);
  let g = { ...game.init(), dm: 'dm', rules: 'pf9' };
  g = red(g, 'g/map', { enc: encode(makeMap(8, 8)), label: 'T' });
  g = red(red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }), 'g/place', { key: 'm:Orc', x: 5, y: 5 });
  expect([g.rules, Object.keys(g.pos).length]).toEqual(['pf9', 2]);   // shown: the map and who stands on it
  g = { ...g, dying: { 'c:a': { s: 1, f: 1, st: 'dying', due: true } }, enc: { phase: 'combat', order: ['c:a', 'm:Orc'], turn: 0, round: 1, acts: {}, down: {}, queue: [], init: {} } };
  const d = { key: 'c:a', act: 'action', n: 12, total: 15, path: [{ x: 2, y: 1 }], from: { x: 1, y: 1 }, item: 'x', on: 'm:Orc', id: 'x', shape: 'cube', x: 1, y: 1, dir: 0, size: 10, save: 'dex', dc: 10 };
  for (const k of RULE_OPS) expect(red(g, k, d), k).toBe(g);
  // MD-15: rest and reward offers from a newer version stay as they are, and an inn takes no money
  const offer = { ...g, enc: null, award: { id: 'x1', foes: ['Orc'], cids: ['a'], rounds: 1 }, rest: { id: 'r1', kind: 'long', rows: [{ cid: 'a', name: 'A', st: 'ask' }] } };
  for (const [k, x] of [['g/award', { id: 'x1', total: 50 }], ['g/award', { id: 'x1', dismiss: true }], ['g/rest', { kind: 'long' }], ['g/restans', { id: 'r1', cid: 'a', ok: true }], ['g/cond', { key: 'c:a', name: 'prone', on: true }]]) expect(red(offer, k, x), k).toBe(offer);
  const sent = []; tickBots({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit: k => sent.push(k) }, g, null, {}, { autoMonsters: true });
  expect(sent).toEqual([]);
});
