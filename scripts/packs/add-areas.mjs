// MD-150: breath weapons and the like, added to the SRD 5.1 pack from src/monster-text.js (the words of the same stat blocks), after add-saves.mjs.
// Usage: node scripts/packs/add-areas.mjs packs/srd-5.1.pack.json && node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
// `areas`: [{name, shape: cone | line, size, w, save, dc, damage, type, half, cond, again (a new save each turn), back (it comes back on this or more on a d6), pool (two that share one use)}].
// Only what the table can play whole is taken; the rest is listed with --left.
import fs from 'node:fs'; import { TEXT } from '../../src/monster-text.js';
const file = process.argv[2], pack = JSON.parse(fs.readFileSync(file, 'utf8')), left = []; let n = 0;
const COND = '(blinded|frightened|paralyzed|poisoned|restrained|stunned)', AB = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const use = name => { const r = /\(Recharge (\d)(?:[–-]6)?\)/.exec(name); return r ? { back: +r[1] } : null; };
function shapeOf(t) {
  let m = /(\d+)[- ]foot cone/.exec(t); if (m) return { shape: 'cone', size: +m[1] };
  m = /(\d+)[- ]foot line that is (\d+) feet wide|line that is (\d+) feet long and (\d+) feet wide/.exec(t); if (m) return { shape: 'line', size: +(m[1] || m[3]), w: +(m[2] || m[4]) };
  return null;
}
function effectOf(t) {
  const s = /DC (\d+) (\w+) saving throw/.exec(t); if (!s || !AB[s[2].toLowerCase()]) return null; const o = { save: AB[s[2].toLowerCase()], dc: +s[1] };
  const h = /taking \d+ \((\d+d\d+(?: ?[+-] ?\d+)?)\) (\w+) damage on a failed save, or half as much damage on a successful one\.\s*(.*)$/s.exec(t); if (h) return /saving throw|failed|each creature|target/i.test(h[3]) ? null : { ...o, damage: h[1].replace(/ /g, ''), type: h[2], half: true };
  const c = new RegExp(`or be ${COND} for 1 minute\\. A (?:creature|target) can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success\\.$`).exec(t.trim()); return c ? { ...o, cond: c[1], again: true } : null;
}
for (const m of pack.monsters) {
  delete m.areas; const list = []; let pool = null;
  for (const [name, text] of (TEXT[m.name] || {}).actions || []) {
    const own = use(name), plain = name.replace(/\s*\(.*$/, ''); if (/one of the following breath weapons/i.test(text)) { pool = own && { ...own, pool: plain }; if (!own) throw new Error(`${m.name}: ${name}`); continue; }
    const u = own || (pool && /breath/i.test(plain) ? pool : null), shape = shapeOf(text); if (!shape || !/saving throw/i.test(text)) continue;
    const e = u && effectOf(text); if (!e) { left.push(`${m.name}: ${name}`); continue; } list.push({ name: plain, ...shape, ...e, ...u });
  }
  if (list.length) { m.areas = list; n++; }
}
fs.writeFileSync(file, JSON.stringify(pack, null, 1) + '\n'); console.log(n, 'monsters with area actions;', left.length, 'left to the DM'); if (process.argv.includes('--left')) console.log(left.join('\n'));
