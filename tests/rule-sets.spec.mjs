// Rule 2 of docs/design/rule-sets.md: no new "is it 5e?" outside the rule set's own files. The number per file may fall, not rise.
// Counted: every place the rule set's id is written as a string ('5e'), which covers comparisons and defaults. Exempt: src/rulesets/ and SHEETS.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

/* Lower these when a file loses some (a merge included); never raise one, and give a new file none. */
const ALLOWED = {
  'src/characters.js': 14,
  'src/charui.js': 24,
  'src/creator.js': 5,
  'src/game/host-lite.js': 1,
  'src/game/sheethead.js': 2,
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
