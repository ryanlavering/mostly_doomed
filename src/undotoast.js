// A small "X. Undo" bar for removals and other changes that have no other way back (owner rule: every automatic or destructive change is undoable or obviously correctable).
// offerUndo(text, fn): shows the bar for ~12 s; pressing Undo runs fn once. A newer offer replaces the older one.
let bar, timer;
export function offerUndo(text, fn, ms = 12000) {
  if (!bar) { bar = document.createElement('div'); bar.id = 'undotoast'; bar.setAttribute('role', 'status'); bar.hidden = true; document.body.append(bar); }
  clearTimeout(timer); bar.replaceChildren();
  const t = document.createElement('span'); t.textContent = text; const b = document.createElement('button'); b.type = 'button'; b.className = 'btn pri'; b.id = 'undotoastbtn'; b.textContent = 'Undo';
  b.onclick = () => { const f = fn; hideUndo(); try { f(); } catch (e) { console.error(e); } };
  const x = document.createElement('button'); x.type = 'button'; x.className = 'btn'; x.id = 'undotoastx'; x.textContent = '×'; x.setAttribute('aria-label', 'Dismiss'); x.onclick = hideUndo;   // round 14: a way to get the bar off the controls it sits over
  bar.append(t, b, x); bar.hidden = false; placeUndo(); timer = setTimeout(hideUndo, ms);
}
/** Keep the bar just above the roll dock (the dock moves with the pane height), so it never covers the Roll button (UX audit 2026-12-14). Falls back to the CSS position. */
export function placeUndo() {
  if (!bar || bar.hidden) return; const rb = document.getElementById('rollbtn'), host = rb && rb.parentElement; bar.style.bottom = '';
  if (!host || document.body.classList.contains('design') || !document.getElementById('bagsheet').hidden) return;
  const r = host.getBoundingClientRect(); if (r.height && r.top > 40) bar.style.bottom = Math.round(innerHeight - r.top + 8) + 'px';
}
addEventListener('resize', () => placeUndo());
export function hideUndo() { clearTimeout(timer); if (bar) bar.hidden = true; }
/** The same bar with no Undo: a short note for a change that has nothing to take back (round 14). */
export function showNote(text, ms = 4000) {
  offerUndo(text, () => {}, ms); const b = document.getElementById('undotoastbtn'); if (b) b.remove();
}
