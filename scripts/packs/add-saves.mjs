// MD-148: trained saves, the conditions a monster ignores, five Multiattacks and one attack that were missing, added to the SRD 5.1 pack from src/monster-text.js (the words of the same stat blocks).
// Usage: node scripts/packs/add-saves.mjs packs/srd-5.1.pack.json && node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
// `saves`: the whole bonus, {con: 10}; `ignores`: names of conditions. Stops when something is not understood.
import fs from 'node:fs'; import { TEXT } from '../../src/monster-text.js';
const file = process.argv[2], pack = JSON.parse(fs.readFileSync(file, 'utf8')), by = Object.fromEntries(pack.monsters.map(m => [m.name, m]));
const CONDS = ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
let saves = 0, ignores = 0;
for (const m of pack.monsters) {
  const t = TEXT[m.name] || {}; delete m.saves; delete m.ignores;
  if (t.saves) { m.saves = Object.fromEntries(t.saves.split(/,\s*/).map(s => { const x = /^(Str|Dex|Con|Int|Wis|Cha) \+(\d+)$/.exec(s.trim()); if (!x) throw new Error(`${m.name}: ${s}`); return [x[1].toLowerCase(), +x[2]]; })); saves++; }
  if (t.unfazed) { m.ignores = t.unfazed.split(/,\s*/).map(s => { const c = s.trim().toLowerCase(); if (!CONDS.includes(c)) throw new Error(`${m.name}: ${s}`); return c; }); ignores++; }
}
/* forms are not kept apart in the game: any two that the text allows in one form */
const own = (n, w) => { const a = by[n].attacks.find(x => x.name.startsWith(w)); if (!a) throw new Error(`${n}: ${w}`); return a.name.slice(0, 40).trim(); }   // the module keeps 40 letters of a name
const one = (n, ...ways) => { by[n].multi = ways.map(w => w.map(s => s.split('|').map(x => own(n, x)).join('|'))); };
one('Vampire', ['Unarmed', 'Unarmed|Bite']); one('Wereboar', ['Maul', 'Maul|Tusks']); one('Wererat', ['Shortsword', 'Shortsword|Bite'], ['Hand Crossbow', 'Hand Crossbow']);
one('Weretiger', ['Scimitar', 'Scimitar'], ['Longbow', 'Longbow'], ['Claw', 'Claw']); one('Werewolf', ['Bite', 'Claws|Spear']);
/* its harm comes at the start of the held creature's turns; here with the hit */
by['Rug of Smothering'].attacks = [{ name: 'Smother', kind: 'melee weapon', toHit: 5, reach: 5, damage: '2d6+3', type: 'bludgeoning', rider: 'The target is grappled (escape DC 13). Until this grapple ends, the target is restrained, and the rug can’t smother another target.' }];
fs.writeFileSync(file, JSON.stringify(pack, null, 1) + '\n'); console.log(saves, 'with saves,', ignores, 'ignore conditions');
