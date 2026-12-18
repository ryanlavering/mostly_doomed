// v5.0 spell list S6 (docs/design/spell-list.md): spells a subclass or species gives for free, hand-written from the SRD 5.1 text.
// Domain and oath spells are always prepared (they do not count against the prepared limit); the Fiend's list only widens what the warlock may pick.
// Circle of the Land spells follow the terrain chosen on the Spells tab (c.terrain). Innate spells (Tiefling Hellish Rebuke, Darkness) are cast once per long rest with no slot; each has a rest pool (resources.js).
import { subclassOf, speciesOf } from './rules.js';
import { levelOf } from './sheetmath.js';

/** subclass id -> [[class level, [spell names]], ...] */
export const DOMAIN_SPELLS = {
  'life-domain': [[1, ['Bless', 'Cure Wounds']], [3, ['Lesser Restoration', 'Spiritual Weapon']], [5, ['Beacon of Hope', 'Revivify']], [7, ['Death Ward', 'Guardian of Faith']], [9, ['Mass Cure Wounds', 'Raise Dead']]],
  'oath-of-devotion': [[3, ['Protection from Evil and Good', 'Sanctuary']], [5, ['Lesser Restoration', 'Zone of Truth']], [9, ['Beacon of Hope', 'Dispel Magic']], [13, ['Freedom of Movement', 'Guardian of Faith']], [17, ['Commune', 'Flame Strike']]],
};
/** The Fiend's expanded spell list: the warlock may pick these as if they were on the Warlock list. */
export const EXPANDED_LISTS = {
  'the-fiend': [[1, ['Burning Hands', 'Command']], [3, ['Blindness/Deafness', 'Scorching Ray']], [5, ['Fireball', 'Stinking Cloud']], [7, ['Fire Shield', 'Wall of Fire']], [9, ['Flame Strike', 'Hallow']]],
};
/** Circle of the Land (druid): the terrain picked at level 3 gives always-prepared spells at druid levels 3, 5, 7 and 9. SRD 5.1. */
export const TERRAINS = {
  arctic: { label: 'Arctic', spells: [[3, ['Hold Person', 'Spike Growth']], [5, ['Sleet Storm', 'Slow']], [7, ['Freedom of Movement', 'Ice Storm']], [9, ['Commune with Nature', 'Cone of Cold']]] },
  coast: { label: 'Coast', spells: [[3, ['Mirror Image', 'Misty Step']], [5, ['Water Breathing', 'Water Walk']], [7, ['Control Water', 'Freedom of Movement']], [9, ['Conjure Elemental', 'Scrying']]] },
  desert: { label: 'Desert', spells: [[3, ['Blur', 'Silence']], [5, ['Create Food and Water', 'Protection from Energy']], [7, ['Blight', 'Hallucinatory Terrain']], [9, ['Insect Plague', 'Wall of Stone']]] },
  forest: { label: 'Forest', spells: [[3, ['Barkskin', 'Spider Climb']], [5, ['Call Lightning', 'Plant Growth']], [7, ['Divination', 'Freedom of Movement']], [9, ['Commune with Nature', 'Tree Stride']]] },
  grassland: { label: 'Grassland', spells: [[3, ['Invisibility', 'Pass without Trace']], [5, ['Daylight', 'Haste']], [7, ['Divination', 'Freedom of Movement']], [9, ['Dream', 'Insect Plague']]] },
  mountain: { label: 'Mountain', spells: [[3, ['Spider Climb', 'Spike Growth']], [5, ['Lightning Bolt', 'Meld into Stone']], [7, ['Stone Shape', 'Stoneskin']], [9, ['Passwall', 'Wall of Stone']]] },
  swamp: { label: 'Swamp', spells: [[3, ['Darkness', 'Acid Arrow']], [5, ['Water Walk', 'Stinking Cloud']], [7, ['Freedom of Movement', 'Locate Creature']], [9, ['Insect Plague', 'Scrying']]] },
  underdark: { label: 'Underdark', spells: [[3, ['Spider Climb', 'Web']], [5, ['Gaseous Form', 'Stinking Cloud']], [7, ['Greater Invisibility', 'Stone Shape']], [9, ['Cloudkill', 'Insect Plague']]] },
};
/** species id -> [[character level, spell, level it is cast at]]: cast once per long rest with no slot (SRD 5.1 Infernal Legacy). */
export const INNATE_SPELLS = { tiefling: [[3, 'Hellish Rebuke', 2], [5, 'Darkness', 2]] };
/** species id -> cantrips the species knows (always ready) */
export const SPECIES_CANTRIPS = { tiefling: ['Thaumaturgy'] };

const slug = n => 'sp-' + String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const upTo = (table, L) => (table || []).filter(([lv]) => lv <= L).flatMap(([, names]) => names);

/** Spells this character always has prepared from its subclass and species: [{id, name, mode: 'always', granted: true, src}]. Not stored on the sheet. */
export function grantedSpells(ch) {
  if (!ch || (ch.system && ch.system !== '5e')) return [];
  const out = [], L = levelOf(ch), sc = subclassOf(ch), { sp, sub } = speciesOf(ch);
  if (sc) for (const n of upTo(DOMAIN_SPELLS[sc.id], L)) out.push({ id: slug(n), name: n, mode: 'always', granted: true, src: sc.name });
  if (sc && sc.id === 'circle-of-the-land' && TERRAINS[ch.terrain]) for (const n of upTo(TERRAINS[ch.terrain].spells, L)) out.push({ id: slug(n), name: n, mode: 'always', granted: true, src: `${sc.name}: ${TERRAINS[ch.terrain].label}` });
  for (const s of [sub, sp]) if (s) {
    for (const n of SPECIES_CANTRIPS[s.id] || []) out.push({ id: slug(n), name: n, mode: 'always', granted: true, src: s.name });
    for (const [lv, n, at] of INNATE_SPELLS[s.id] || []) if (L >= lv && !out.some(o => o.name === n)) out.push({ id: slug(n), name: n, mode: 'always', granted: true, src: s.name, innate: { pool: 'innate-' + slug(n).slice(3), level: at } });
  }
  return out;
}
/** The once-per-long-rest pools of the innate spells this character has (resources.js lists them with the class resources). */
export function innatePools(ch) { return grantedSpells(ch).filter(e => e.innate).map(e => ({ id: e.innate.pool, name: `${e.name} (${e.src})`, max: 1, recharge: 'long', summary: `${e.name} cast at level ${e.innate.level}, no slot, once per long rest.` })); }
/** Names beyond the class list that count as on the list for this character (the Fiend's expanded list). */
export function expandedNames(ch) { const sc = subclassOf(ch); return new Set(sc ? upTo(EXPANDED_LISTS[sc.id], levelOf(ch)).map(n => n.toLowerCase()) : []); }
