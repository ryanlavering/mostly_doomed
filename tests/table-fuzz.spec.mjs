// v5.3b: seeded fuzz of the table game reducer: invariants after every op, convergence under shuffle and duplication, no private data in state.
// FUZZ_SEEDS=5000 npm test -- table-fuzz for the long run. Failures are shrunk and written to test-results/fuzz/<seed>.json; add them to tests/fixtures/fuzz-regress.json.
import { test, expect } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { makeRun, check, shrink } from './helpers/fuzzops.mjs';

const SEEDS = +process.env.FUZZ_SEEDS || 200;

test('@quick regression fixtures from earlier fuzz findings stay clean', () => {
  const f = 'tests/fixtures/fuzz-regress.json'; if (!existsSync(f)) return;
  for (const { seed, ops } of JSON.parse(readFileSync(f, 'utf8'))) expect(check(ops, seed), `fixture seed ${seed}`).toEqual([]);
});

test('@quick random op sequences keep every invariant', () => {
  const fails = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const ops = makeRun(seed), bad = check(ops, seed);
    if (bad.length) { const inv = bad[0].inv; const small = shrink(ops, inv, seed); mkdirSync('test-results/fuzz', { recursive: true }); writeFileSync(`test-results/fuzz/${seed}.json`, JSON.stringify({ seed, inv, ops: small, msg: bad[0].msg }, null, 1)); fails.push(`seed ${seed} inv ${inv}: ${bad[0].msg}`); if (fails.length >= 5) break; }
  }
  expect(fails).toEqual([]);
});
