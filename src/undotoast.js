// A small "X. Undo" bar for removals and other changes that have no other way back (owner rule: every automatic or destructive change is undoable or obviously correctable).
// offerUndo(text, fn): shows the bar for ~12 s; pressing Undo runs fn once. A newer offer replaces the older one.
let bar, timer, live = null, seq = 0, onOffer = null, onUndone = null;
/** The roll log keeps a line for every undoable change (owner 2026-12-16: find it after the toast has expired). main.js registers the two callbacks; the newest change keeps its undo in memory until another change replaces it (a reload drops it). */
export function setUndoLog(offer, undone) { onOffer = offer; onUndone = undone; }
/** The id of the change that can still be undone from the log, or null. */
export function liveUndoId() { return live ? live.id : null; }
/** Undo a change by id (the toast and the log both come here): runs its undo once, and tells the log. False when it is no longer the live one. */
export function undoById(id) {
  if (!live || live.id !== id) return false; const { fn, text } = live; live = null; hideUndo();
  try { fn(); } catch (e) { console.error(e); } if (onUndone) onUndone(id, text); return true;
}
export function offerUndo(text, fn, ms = 12000, silent = false) {
  if (!bar) { bar = document.createElement('div'); bar.id = 'undotoast'; bar.setAttribute('role', 'status'); bar.hidden = true; document.body.append(bar); }
  clearTimeout(timer); bar.replaceChildren();
  const t = document.createElement('span'); t.textContent = text; const b = document.createElement('button'); b.type = 'button'; b.className = 'btn pri'; b.id = 'undotoastbtn'; b.textContent = 'Undo';
  const id = silent ? null : 'u' + Date.now() + '-' + (++seq); if (id) { live = { id, fn, text }; if (onOffer) onOffer(text, id); }
  b.onclick = () => { if (id) undoById(id); else { const f = fn; hideUndo(); try { f(); } catch (e) { console.error(e); } } };
  const x = document.createElement('button'); x.type = 'button'; x.className = 'btn'; x.id = 'undotoastx'; x.textContent = '×'; x.setAttribute('aria-label', 'Dismiss'); x.onclick = hideUndo;   // round 14: a way to get the bar off the controls it sits over
  bar.append(t, b, x); bar.hidden = false; placeUndo(); timer = setTimeout(hideUndo, ms);
}
/** Keep the bar just above the roll dock (the dock moves with the pane height), so it never covers the Roll button (UX audit 2026-12-14). Falls back to the CSS position. */
export function placeUndo() {
  if (!bar || bar.hidden) return; const rb = document.getElementById('rollbtn'), host = rb && rb.parentElement; bar.style.removeProperty('--undo-bottom');
  if (!host || document.body.classList.contains('design') || !document.getElementById('bagsheet').hidden) return;
  const r = host.getBoundingClientRect(); if (r.height && r.top > 40) bar.style.setProperty('--undo-bottom', Math.round(innerHeight - r.top + 8) + 'px');   // a variable, not bottom itself: with a sheet open the stylesheet's own place wins (R15 024: the bar lay over the HP row)
}
addEventListener('resize', () => placeUndo());
export function hideUndo() { clearTimeout(timer); if (bar) bar.hidden = true; }
/** The same bar with no Undo: a short note for a change that has nothing to take back (round 14). */
export function showNote(text, ms = 4000) {
  offerUndo(text, () => {}, ms, true); const b = document.getElementById('undotoastbtn'); if (b) b.remove();
}
