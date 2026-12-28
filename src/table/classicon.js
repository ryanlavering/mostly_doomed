/* PD-443: a small picture in front of a character's name in the table's lists: a skull for the dead, else one for the class. Decoration only: hidden from screen readers, and never part of the name itself. MD-143: drawn icons (src/art/icons.js), known here by name. */
import { gi } from '../art/icons.js';
export const CLASSES = ['artificer', 'barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'];
export const SKULL = 'skull';
/** The name of the icon for a class (any case), or '' for a class of the group's own making. */
export function iconFor(cls, dead = false) { const c = String(cls || '').trim().toLowerCase(); return dead ? SKULL : CLASSES.includes(c) ? c : ''; }
/** `name` (text or a link) with its icon in front. */
export function withIcon($, cls, dead, name) { const i = iconFor(cls, dead); return i ? $('span', { class: 'iconed' }, $('span', { class: 'cicon', 'aria-hidden': 'true' }, gi(i)), name) : name; }
