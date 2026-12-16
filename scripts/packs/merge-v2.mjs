// Merge the rules sections of the extracted v2 pack into the bundled SRD pack (packs/srd-5.1.pack.json becomes version 2).
// Usage: node scripts/packs/merge-v2.mjs ~/code/local/srd-5.1-v2.pack.json packs/srd-5.1.pack.json
// Then:  node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
import fs from 'node:fs'; import { RULE_SECTIONS } from '../../src/packs.js'; import { validateFeature } from '../../src/effects.js';
const [v2f, outf] = process.argv.slice(2); if (!v2f || !outf) { console.error('usage: merge-v2.mjs <v2.pack.json> <srd-5.1.pack.json>'); process.exit(2); }
const v2 = JSON.parse(fs.readFileSync(v2f, 'utf8')), base = JSON.parse(fs.readFileSync(outf, 'utf8'));
base.version = 2; for (const k of RULE_SECTIONS) { if (!Array.isArray(v2[k])) { console.error('missing section', k); process.exit(1); } base[k] = v2[k]; }
// hand-entered effects (packs/srd-5.1-effects.json) merge into the feature records; unknown ids and invalid effects fail the build
const fx = JSON.parse(fs.readFileSync(new URL('../../packs/srd-5.1-effects.json', import.meta.url), 'utf8')), byId = Object.fromEntries(base.features.map(f => [f.id, f])); let bad = 0;
for (const [id, e] of Object.entries(fx)) { if (id.startsWith('_')) continue; const f = byId[id]; if (!f) { console.error('effects for unknown feature', id); bad++; continue; }
  const why = validateFeature({ id, name: f.name, effects: e.effects || [] }); if (why) { console.error(why); bad++; continue; } f.effects = e.effects || []; f.review = e.review || 'todo'; if (e.choose) f.choose = e.choose; }
for (const f of base.features) if (!f.review) f.review = 'text';
if (bad) process.exit(1);
const rv = {}; for (const f of base.features) rv[f.review] = (rv[f.review] || 0) + 1; console.log('feature review status:', JSON.stringify(rv));
fs.writeFileSync(outf, JSON.stringify(base, null, 1) + "\n"); console.log(outf, RULE_SECTIONS.map(k => `${k}:${base[k].length}`).join(' '));
