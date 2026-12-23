/* PD-443: a small picture in front of a character's name in the table's lists: a skull for the dead, else one for the class. Decoration only: hidden from screen readers, and never part of the name itself. */
export const CLASS_ICONS = { Artificer: '⚙️', Barbarian: '🪓', Bard: '🎵', Cleric: '🙏', Druid: '🌿', Fighter: '⚔️', Monk: '👊', Paladin: '🛡️', Ranger: '🏹', Rogue: '🗡️', Sorcerer: '🔥', Warlock: '👁️', Wizard: '🧙' };
export const SKULL = '💀';
/** The icon for a class name (any case), or '' for a class of the group's own making. */
export function iconFor(cls, dead = false) {
  if (dead) return SKULL;
  const c = String(cls || '').trim().toLowerCase(), k = Object.keys(CLASS_ICONS).find(x => x.toLowerCase() === c); return k ? CLASS_ICONS[k] : '';
}
/** `name` (text or a link) with its icon in front. */
export function withIcon($, cls, dead, name) { const i = iconFor(cls, dead); return i ? $('span', { class: 'iconed' }, $('span', { class: 'cicon', 'aria-hidden': 'true' }, i), name) : name; }
