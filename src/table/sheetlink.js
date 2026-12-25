/* PD-435: a character's name opens their sheet in the side pane, where this device holds it. Another player's sheet stays on their device, so their name is plain text here. */
import { host } from './host.js';
import { leftFor } from './fold.js';
import { isShut } from './hand.js';

export function openSheetFor(cid, view) {
  const pd = host(); if (!pd || typeof pd.showSheet !== 'function' || isShut(cid)) return false;
  if (matchMedia('(max-width:840px)').matches) { const x = document.querySelector('#tabledrawer [aria-label="Close the table"]'); if (x) { x.click(); leftFor('', () => import('./tablepane.js').then(m => m.toggleTable(true))); } }   // the pane covers a phone's whole screen; PD-467: a way back
  return pd.showSheet(cid, view);
}
export function sheetName($, cid, text) {
  const held = !isShut(cid) && (((host() || {}).bag || {}).characters || []).some(c => c.id === cid);
  return held ? $('button', { type: 'button', class: 'namelink', 'data-sheet': cid, title: 'Open the character sheet', onclick: e => { e.preventDefault(); e.stopPropagation(); openSheetFor(cid); } }, text) : text;
}
