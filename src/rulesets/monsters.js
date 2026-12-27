// Monsters that belong to one rule set. A set with none here uses those of the packs (5e and whatever is played with its numbers).
import { BESTIARY } from './pf2/bestiary.js';
export const MONSTERS = { pf2: BESTIARY };
/** Those of the set `id`, or null when it uses the packs'. */
export const monstersOf = id => Object.hasOwn(MONSTERS, id) ? MONSTERS[id] : null;
