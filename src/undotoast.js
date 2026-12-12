// A small "X. Undo" bar for removals and other changes that have no other way back (owner rule: every automatic or destructive change is undoable or obviously correctable).
// offerUndo(text, fn): shows the bar for ~12 s; pressing Undo runs fn once. A newer offer replaces the older one.
let bar, timer;
export function offerUndo(text, fn, ms = 12000) {
  if (!bar) { bar = document.createElement('div'); bar.id = 'undotoast'; bar.setAttribute('role', 'status'); bar.hidden = true; document.body.append(bar); }
  clearTimeout(timer); bar.replaceChildren();
  const t = document.createElement('span'); t.textContent = text; const b = document.createElement('button'); b.type = 'button'; b.className = 'btn pri'; b.id = 'undotoastbtn'; b.textContent = 'Undo';
  b.onclick = () => { const f = fn; hideUndo(); try { f(); } catch (e) { console.error(e); } };
  bar.append(t, b); bar.hidden = false; timer = setTimeout(hideUndo, ms);
}
export function hideUndo() { clearTimeout(timer); if (bar) bar.hidden = true; }
