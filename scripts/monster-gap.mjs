/* What the game plays of the SRD stat blocks, and what it leaves to the DM (docs/design/monster-abilities.md). Run: node scripts/monster-gap.mjs [--list]
   The verdicts below were read from the code by hand on 2026-12-28; change one when its ability is built. A name without a verdict is reported, never guessed.
   P played, H partly, N missing and it changes a fight, E missing and it matters outside a fight or only to a DM's ruling, F nothing to do (already in the numbers, or lore). */
import { TEXT } from '../src/monster-text.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { normalizePack } from '../src/packs.js';
import { monsterInfo, saveModOf } from '../src/hooks.js';
import { fromRider } from '../src/rulesets/5e/conditions.js';
import { deathOf } from '../src/table/burst.js';
import { auras, spells } from '../src/rulesets/5e/threat.js';

const V = (s, names) => names.split(';').map(n => [n.trim(), s]);
export const TRAITS = Object.fromEntries([
  ...V('P', 'Pack Tactics;Charge;Trampling Charge;Pounce;Martial Advantage;Death Burst;Death Throes;Regeneration;Undead Fortitude;Relentless;Heated Body;Fire Form;Magic Resistance;Legendary Resistance;Brave;Dark Devotion;Fey Ancestry;Duergar Resilience;Gnome Cunning;Two Heads;Blood Frenzy;Aggressive;Sneak Attack;Flyby;Stench;Fear Aura;Petrifying Gaze;Horrific Appearance'),
  ...V('H', 'Swarm;Nimble Escape;Cunning Action;Multiple Heads;Turning Defiance;Limited Magic Immunity'),
  ...V('N', `Innate Spellcasting;Spellcasting;Sunlight Sensitivity;Sunlight Weakness;Sunlight Hypersensitivity;Light Sensitivity;Corrosive Form;Fire Aura;Barbed Hide;Gibbering;Aberrant Ground;Rampage;Reckless;Shadow Stealth;Assassinate;Surprise Attack;Ambusher;Evasion;Damage Transfer;Incorporeal Movement;Reactive Heads;Reactive;Steadfast;Reflective Carapace;Invisibility;Ethereal Jaunt;Berserk;Aversion of Fire;Freeze;Water Susceptibility;Air Form;Water Form;Ooze Cube;Transparent;Adhesive;Grappler;Grasping Tendrils;Divine Eminence;Consume Life;Corrode Metal;Rust Metal;Shapechanger;Misty Escape;Harmed by Running Water;Mucous Cloud;Freedom of Movement;Tree Stride;Bound;Antimagic Susceptibility`),
  ...V('E', `Keen Smell;Keen Hearing and Smell;Keen Sight;Keen Hearing;Keen Hearing and Sight;Keen Sight and Smell;Keen Senses;False Appearance;Spider Climb;Web Walker;Amorphous;Ice Walk;Earth Glide;Stone Camouflage;Snow Camouflage;Underwater Camouflage;Devil’s Sight;Echolocation;Blind Senses;Illumination;Ignited Illumination;Variable Illumination;Water Breathing;Hold Breath;Amphibious;Limited Amphibiousness;Standing Leap;Running Leap;Web Sense;Iron Scent;Wakeful;Rejuvenation;Siege Monster;Stake to the Heart;Tail Spike Regrowth;Ethereal Sight`),
  ...V('F', `Magic Weapons;Angelic Weapons;Hellish Weapons;Heated Weapons;Brute;Immutable Form;Inscrutable;Elemental Demise;Telepathic Bond;Limited Telepathy;Probing Telepathy;Shark Telepathy;Divine Awareness;Vampire Weaknesses;Forbiddance;Sense Magic;Shielded Mind;Speak with Beasts and Plants;Faultless Tracker;Hellish Rejuvenation;Labyrinthine Recall;Beast of Burden;Confer Fire Resistance;Mimicry;Ephemeral;Treasure Sense`),
]);
/** Actions that are not attacks in the pack: played when the pack holds them as `areas` (MD-150), else missing; these few change no fight. */
export const QUIET = new Set('Change Shape;Etherealness;Illusory Appearance;Read Thoughts;Heart Sight;Nightmare Haunting;Ethereal Stride;Create Specter;Swarm of Beetles;Swarm of Centipedes;Swarm of Spiders;Swarm of Wasps;Spider Climb;Web Sense;Web Walker'.split(';'));
const plain = s => s.replace(/\s*\(.*$/, ''), norm = s => plain(s).toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, ''), cr = m => { const [a, b] = String(m.cr ?? 0).split('/'); return b ? a / b : +a; };
/** What a hit brings besides damage: played ('P'), left to the DM ('N'), or only another way to hold the weapon ('F'). */
export function riderVerdict(a) {
  const t = a.rider || ''; if (!t && !a.save) return ''; const r = fromRider(t, !!a.save);
  if (r.grapple || r.cond || (a.save && (a.save.damage || /knocked prone/i.test(t))) || /if the swarm has half of its hit points/.test(t)) return 'P';
  return /^(Or \d+|In melee or|Plus \d+ .*choice)|flammable object that isn't/i.test(t) ? 'F' : 'N';
}
export function sweep() {
  const M = normalizePack(PACK_SRD51).pack.monsters, rows = [], unknown = new Set();
  for (const m of M) {
    const t = TEXT[m.name], hits = new Set((m.attacks || []).map(a => norm(a.name))), put = (part, name, v) => rows.push({ m: m.name, cr: cr(m), part, name, v });
    for (const [n0] of t.traits || []) { const n = plain(n0); if (!TRAITS[n]) unknown.add(n); put('trait', n, /^Death (Burst|Throes)$/.test(n) && !deathOf(m.name) ? 'N' : /Spellcasting/.test(n) && spells(m.name) ? 'H' : TRAITS[n] || '?'); }
    for (const [n0] of t.actions || []) { const n = plain(n0); if (norm(n) === 'multiattack') put('multiattack', n, m.multi ? 'P' : 'N'); else if (!hits.has(norm(n))) put('action', n, (m.areas || []).some(a => norm(a.name) === norm(n)) || norm((auras(m.name) || {}).name || '-') === norm(n) ? 'P' : n === 'Breath Weapons' && m.areas ? 'F' : QUIET.has(n) ? 'E' : 'N'); }
    for (const a of m.attacks || []) { const v = riderVerdict(a); if (v) put('hit', a.name, v); }
    for (const [n] of t.reactions || []) put('reaction', plain(n), plain(n) === 'Split' ? 'P' : 'N');
    if (t.legendary) put('legendary', 'Legendary actions', 'N');
    if (t.unfazed) put('immunity', 'Condition immunities', m.ignores ? 'P' : 'N');
    if (t.saves) { const info = monsterInfo(m), off = [...t.saves.matchAll(/(Str|Dex|Con|Int|Wis|Cha)\s*\+?(\d+)/g)].some(x => saveModOf(info, x[1].toLowerCase()) !== +x[2]); put('saves', 'Trained saves', off ? 'N' : 'P'); }
  }
  return { M, rows, unknown: [...unknown] };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const { M, rows, unknown } = sweep(), n = (l, v) => l.filter(r => r.v === v).length;
  for (const [title, top] of [['all', 99], ['CR 4 and below', 4]]) {
    const R = rows.filter(r => r.cr <= top), mine = M.filter(m => cr(m) <= top); console.log(`\n${title}: ${mine.length} monsters`);
    for (const p of [...new Set(R.map(r => r.part))]) { const l = R.filter(r => r.part === p); console.log(`  ${p.padEnd(12)} total ${l.length}: played ${n(l, 'P')}, partly ${n(l, 'H')}, missing in a fight ${n(l, 'N')}, missing elsewhere ${n(l, 'E')}, nothing to do ${n(l, 'F')}`); }
    const bad = new Set(R.filter(r => r.v === 'N').map(r => r.m)); console.log(`  monsters with nothing missing in a fight: ${mine.length - bad.size}`);
    const own = new Set(R.filter(r => r.v === 'N' && !['saves', 'immunity'].includes(r.part)).map(r => r.m)); console.log(`  the same, saves and condition immunities aside: ${mine.length - own.size}`);
  }
  if (unknown.length) { console.log('\nno verdict:', unknown.join(', ')); process.exitCode = 1; }
  if (process.argv.includes('--list')) { const by = {}; for (const r of rows) if (r.v === 'N') (by[`${r.part}: ${r.name}`] ||= []).push(r); for (const [k, l] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) console.log(`${String(l.length).padStart(3)}  ${k}  (CR ${Math.min(...l.map(r => r.cr))}-${Math.max(...l.map(r => r.cr))}: ${l.slice(0, 4).map(r => r.m).join(', ')}${l.length > 4 ? ', ...' : ''})`); }
}
