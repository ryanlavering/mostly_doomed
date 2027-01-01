// MD-254: makes one pack of a campaign's folder. Usage: node scripts/packs/campaign-pack.mjs <campaigns/name> [out folder = src/campaigns]
// The folder has campaign.json {id, title, teaser, by, version, maps: [names], facts, places (src/map/plot.js)} and maps/<name>.json. Everything is checked first; nothing is written when something is wrong.
import fs from 'node:fs'; import path from 'node:path';
import { packCampaign, unpackCampaign } from '../../src/map/campaignpack.js';
import { cleanStoryMap } from '../../src/map/storymap.js';
import { cleanPlot } from '../../src/map/plot.js';
const [dir, out = 'src/campaigns'] = process.argv.slice(2), read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), c = read('campaign.json'), maps = c.maps.map(n => read(`maps/${n}.json`));
for (const m of maps) { const r = cleanStoryMap(m); if (!r.map) { console.error(`${m.id}: ${r.why}`); process.exit(1); } }
{ const r = cleanPlot(c, maps.map(m => m.id)); if (!r.plot) { console.error(r.why); process.exit(1); } for (const f of r.plot.facts) if (f.by.length < 3) { console.error(`${f.id}: fewer than three ways to learn it`); process.exit(1); } }
const text = packCampaign({ ...c, maps }); if (!unpackCampaign(text)) { console.error('The pack cannot be read back.'); process.exit(1); }
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, c.id + '.mdpack'), text);
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(fs.readdirSync(out).filter(f => f.endsWith('.mdpack')).sort()) + '\n'); console.log(`${c.id}.mdpack: ${maps.length} map(s), ${text.length} bytes`);
