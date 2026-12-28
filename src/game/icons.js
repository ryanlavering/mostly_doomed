// The line icons of the new game's screens (PD-476), from the approved mock-up.
import { iconFor } from '../table/classicon.js';
import { USE, giSvg } from '../art/icons.js';
const P = {
  one: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',
  many: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 5a3.5 3.5 0 010 7M18 14c3 .6 4 3 4 6"/>',
  door: '<path d="M6 21V5l9-2v18M4 21h16M12 12v1"/>',
  book: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/>',
  die: '<path d="M12 2l9 5v10l-9 5-9-5V7zM12 7l5 8H7zM12 2v5M3 7l4 8M21 7l-4 8M12 22v-7"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
  heart: '<path d="M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z"/>',
  star: '<path d="M5 20L17 8M15 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
  note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  sword: '<path d="M19 4l-9 9M19 4h-4M19 4v4M7 12l5 5M9 15l-4 4"/>',
  boot: '<path d="M8 4v9l-3 3v3h14v-2l-7-3V4z"/>',
  bag: '<path d="M8 8c-4 4-5 7-4 10s4 3 8 3 7 0 8-3 0-6-4-10zM8 8h8M9 8L7 3h10l-2 5"/>',
};
/** A line icon, or a drawn one (src/art/icons.js) by its name there. */
export const icon = (name, size = 22) => !P[name] && USE[name] ? giSvg(name, size).replace('class="gi"', 'class="ic gi"') : `<svg class="ic" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[name]}</svg>`;
/** A button (or other element) with an icon and text: `text` is never read as HTML. */
export function iconed(node, name, size) { node.insertAdjacentHTML('afterbegin', icon(name, size)); return node; }
export const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
export const button = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; if (onclick) b.onclick = onclick; return b; };
/** The class picture of a character; the skull for the dead, somebody for a class of the group's own making. */
export const classGlyph = (cls, dead) => iconFor(cls, dead) || 'one';
