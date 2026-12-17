// v5.0 spell list S6 (docs/design/spell-list.md): spells a subclass or species gives for free, hand-written from the SRD 5.1 text.
// Domain and oath spells are always prepared (they do not count against the prepared limit); the Fiend's list only widens what the warlock may pick.
// Deferred (backlog): Circle of the Land terrain spells (needs a terrain choice) and innate spells with a once-per-rest use (Tiefling Hellish Rebuke, Darkness).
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
/** species id -> cantrips the species knows (always ready) */
export const SPECIES_CANTRIPS = { tiefling: ['Thaumaturgy'] };

const slug = n => 'sp-' + String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const upTo = (table, L) => (table || []).filter(([lv]) => lv <= L).flatMap(([, names]) => names);

/** Spells this character always has prepared from its subclass and species: [{id, name, mode: 'always', granted: true, src}]. Not stored on the sheet. */
export function grantedSpells(ch) {
  if (!ch || (ch.system && ch.system !== '5e')) return [];
  const out = [], L = levelOf(ch), sc = subclassOf(ch), { sp, sub } = speciesOf(ch);
  if (sc) for (const n of upTo(DOMAIN_SPELLS[sc.id], L)) out.push({ id: slug(n), name: n, mode: 'always', granted: true, src: sc.name });
  for (const s of [sub, sp]) if (s) for (const n of SPECIES_CANTRIPS[s.id] || []) out.push({ id: slug(n), name: n, mode: 'always', granted: true, src: s.name });
  return out;
}
/** Names beyond the class list that count as on the list for this character (the Fiend's expanded list). */
export function expandedNames(ch) { const sc = subclassOf(ch); return new Set(sc ? upTo(EXPANDED_LISTS[sc.id], levelOf(ch)).map(n => n.toLowerCase()) : []); }
