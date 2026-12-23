/* PD-460: the one stack of sheets over the home screen (docs/design/table-panel-mobile.md, section 1): one at a time, at most two deep; ‹, swipe down, Esc and the phone's Back go one step back,
   ✕ and a tap on the map go home. None opens by itself. While a sheet is open the page holds exactly one history entry of ours, with the address unchanged. No drawing here (home.js). */
export const DEPTH = 2;
let stack = [], armed = false, eating = false, redraw = () => {};
const marked = () => !!(typeof history !== 'undefined' && history.state && history.state.pdSheet);
export const sheet = () => stack.at(-1) || null;   // {id, arg}
export const sheetId = () => sheet()?.id || '';
export const sheetDepth = () => stack.length;
export const setSheetRedraw = fn => { redraw = fn; };
/** Keep the history entry in step with the stack: one while anything is open, none when nothing is. */
function sync() {
  if (typeof history === 'undefined' || eating) return;
  if (stack.length && !armed) { try { history.pushState({ pdSheet: 1 }, ''); armed = true; } catch {} }
  else if (!stack.length && armed) { armed = false; if (marked()) { eating = true; history.back(); } }
}
const changed = () => { sync(); redraw(); };
export function openSheet(id, arg = null) { stack = [{ id, arg }]; changed(); }
export function pushSheet(id, arg = null) { if (sheetId() === id) stack[stack.length - 1] = { id, arg }; else stack = [...stack.slice(0, DEPTH - 1), { id, arg }]; changed(); }
export function backSheet() { if (!stack.length) return; stack.pop(); changed(); }
export function homeSheets() { if (!stack.length) return; stack = []; changed(); }
if (typeof window !== 'undefined') {
  armed = marked();   // a reload with a sheet open: that entry is used again, not stacked on
  window.addEventListener('popstate', () => {
    if (eating) { eating = false; sync(); return; }   // our own step back
    armed = marked(); if (armed) return;
    if (stack.length) { stack.pop(); changed(); }
  });
}
