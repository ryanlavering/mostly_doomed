// Which steps of the encounter flow graph (src/table/flow.js) did a playtest run exercise?
//   node scripts/playtest/coverage.mjs <run-dir> [<run-dir> ...]     reads turns/NNN-action.md lines "step: id[, id]" and prints covered / not covered / unknown ids
import fs from 'node:fs';
import path from 'node:path';
import { STEPS } from '../../src/table/flow.js';

const runs = process.argv.slice(2);
if (!runs.length) { console.error('usage: coverage.mjs <run-dir>...'); process.exit(1); }
const known = new Map(STEPS.map(s => [s.id, s])), seen = new Map(), unknown = new Set();
for (const run of runs) {
  const dir = path.join(run, 'turns');
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter(x => /-action\.md$/.test(x)).sort() : []) {
    const m = /^step:\s*(.+)$/m.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!m) continue;
    for (const id of m[1].split(/[,\s]+/).filter(Boolean)) { if (known.has(id)) seen.set(id, (seen.get(id) || 0) + 1); else unknown.add(id); }
  }
}
const built = STEPS.filter(s => s.status !== 'missing' && !(s.actor === 'system' && !s.fallback));
const cov = built.filter(s => seen.has(s.id)), miss = built.filter(s => !seen.has(s.id));
console.log(`covered ${cov.length}/${built.length} playable steps`);
console.log('NOT covered (aim the next run here):\n' + miss.map(s => `  ${s.id} [${s.stage}, ${s.actor}] ${s.does}`).join('\n'));
if (unknown.size) console.log('unknown step ids in action files: ' + [...unknown].join(', '));
