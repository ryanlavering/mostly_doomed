// Compares the extracted v2 pack (default ~/code/local/srd-5.1-v2.pack.json) with the hand-typed tables in src/characters.js (the oracle for slice 6).
// Usage: node scripts/packs/check-srd51-v2.mjs [pack.json]
import fs from 'node:fs'; import os from 'node:os';
import { CLASS_RULES, slotMax, profOf } from '../../src/characters.js';
const file = process.argv[2] || os.homedir() + '/code/local/srd-5.1-v2.pack.json', pack = JSON.parse(fs.readFileSync(file, 'utf8'));
const bad = []; let n = 0;
for (const c of pack.classes) {
  const rules = CLASS_RULES[c.name]; if (!rules) { bad.push(`${c.name}: no CLASS_RULES entry`); continue; }
  if (rules.hitDie !== undefined && rules.hitDie !== c.hitDie) bad.push(`${c.name}: hit die ${c.hitDie} vs ${rules.hitDie}`);
  if (rules.saves && JSON.stringify([...rules.saves].sort()) !== JSON.stringify([...c.saves].sort())) bad.push(`${c.name}: saves ${c.saves} vs ${rules.saves}`);
  for (const row of c.table) {
    n++;
    const ch = { class: c.name, level: row.level }; const pb = profOf({ level: row.level });
    if (pb !== row.prof) bad.push(`${c.name} ${row.level}: proficiency +${row.prof} vs +${pb}`);
    if (c.casting && c.casting.kind !== 'pact') { const mx = slotMax(ch) || [], want = row.slots || [];
      for (let i = 0; i < 9; i++) if ((mx[i] || 0) !== (want[i] || 0)) { bad.push(`${c.name} ${row.level}: slots ${JSON.stringify(want)} vs ${JSON.stringify(mx)}`); break; } }
  }
}
console.log(`${pack.classes.length} classes, ${n} table rows checked, ${bad.length} mismatches`); for (const b of bad.slice(0, 60)) console.log(' ', b); process.exit(bad.length ? 1 : 0);
