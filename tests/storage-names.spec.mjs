// The game shares its web address with Pretty Dice: it keeps its own storage names, and only src/game/bring.js looks at theirs.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const files = ['src', 'lib/game_table/src'].flatMap(d => readdirSync(new URL(d + '/', root), { recursive: true }).map(f => `${d}/${f.replaceAll('\\', '/')}`)).filter(f => /\.js$/.test(f) && f !== 'src/game/bring.js');

test('@quick no code but bring.js names Pretty Dice\'s storage', () => {
  const bad = files.flatMap(f => (readFileSync(new URL(f, root), 'utf8').match(/['"`](prettydice\.|pd\.(table|party|play|stale)|pd-table)[^'"`]*/g) || []).map(m => `${f}: ${m}`));
  expect(bad).toEqual([]);
});
