// Merge the rules sections of the extracted v2 pack into the bundled SRD pack (packs/srd-5.1.pack.json becomes version 2).
// Usage: node scripts/packs/merge-v2.mjs ~/code/local/srd-5.1-v2.pack.json packs/srd-5.1.pack.json
// Then:  node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
import fs from 'node:fs'; import { RULE_SECTIONS } from '../../src/packs.js';
const [v2f, outf] = process.argv.slice(2); if (!v2f || !outf) { console.error('usage: merge-v2.mjs <v2.pack.json> <srd-5.1.pack.json>'); process.exit(2); }
const v2 = JSON.parse(fs.readFileSync(v2f, 'utf8')), base = JSON.parse(fs.readFileSync(outf, 'utf8'));
base.version = 2; for (const k of RULE_SECTIONS) { if (!Array.isArray(v2[k])) { console.error('missing section', k); process.exit(1); } base[k] = v2[k]; }
fs.writeFileSync(outf, JSON.stringify(base, null, 1) + "\n"); console.log(outf, RULE_SECTIONS.map(k => `${k}:${base[k].length}`).join(' '));
