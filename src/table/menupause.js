/* MD-157 (owner, 2026-12-28): "We should have an option for auto-pause in menus (default off)." On the DM's own device: while one of the menu's sheets is open the game is paused, and goes on when it is closed or folded away.
   Only what this paused is resumed: a game the DM paused by hand stays paused, and one resumed by hand while the menu is open is not paused again. A question, a trade, a card and the turn order are play, not menus. */
import { sheetId, sheetFolded } from './sheets.js';
import { isEditing } from '../map/editmode.js';

const KEY = 'md.table.menupause', MARK = 'md.table.menupaused';
const MENUS = new Set(['menu', 'story', 'help', 'party', 'log', 'maptools', 'shown', 'snaps', 'ask', 'people', 'settings', 'dice', 'world', 'tales', 'quests', 'folk', 'score', 'save', 'pets']);
const read = k => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} };
export const menuPause = () => read(KEY) === '1';
export const setMenuPause = on => write(KEY, on ? '1' : '');
let was = false;
/** Every tick on the DM's device; true when it paused or resumed. The mark is on the device, so a reload with the menu open does not leave the game standing. */
export function tickMenuPause(t, g) {
  const room = String((t.meta && t.meta.roomId) || ''), open = menuPause() && MENUS.has(sheetId()) && !sheetFolded(), ours = !!room && read(MARK) === room, first = open && !was; was = open;
  if (ours && !g.halt) write(MARK, '');   // resumed by hand
  else if (ours && !open && !isEditing(t)) { write(MARK, ''); return !!t.submit('g/pause', { on: false }); }
  else if (first && !g.halt && g.enc && !g.enc.defeat) { write(MARK, room); if (t.submit('g/pause', { on: true })) return true; write(MARK, ''); }
  return false;
}
