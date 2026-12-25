// What the screens for things of one's own share ("Your monsters", "Your stories"): the screen over the page, its parts, the half-typed forms and the file to save.
// Their look is monsterbox.css (class "monbox").
import { el, button } from './icons.js';
import { css } from './css.js';

let open = null;   // one screen at a time
/** Show a screen named `name`. `run({body, title, done, back(fn)})` fills it; `back` says what "‹ Back" and Escape do (at first: close). Resolves with what `done` was given, null when just closed. */
export function openBox(name, run) {
  if (open) open(null);
  css(new URL('./monsterbox.css', import.meta.url));
  return new Promise(resolve => {
    const was = document.activeElement, root = el('div', 'monbox'), head = el('div', 'monhead'), body = el('div', 'monbody'), title = el('b');
    let back = () => done(null);
    const done = value => { open = null; root.remove(); if (was && was.isConnected) was.focus(); resolve(value); };
    open = done;
    const backBtn = button('', '‹ Back', () => back()); head.append(backBtn, title); root.append(head, body);
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', name); root.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') back(); };
    document.body.append(root);
    run({ body, title, done, back: fn => { back = fn || (() => done(null)); } }); backBtn.focus();
  });
}
export const note = (text, undo) => { const p = el('div', 'monsaid'); p.setAttribute('role', 'status'); p.append(el('span', '', text)); if (undo) p.append(button('', 'Undo', undo)); return p; };
export const label = (text, ...kids) => { const l = el('label'); l.append(el('span', '', text), ...kids); return l; };
export const grid = (cls, ...kids) => { const g = el('div', cls); g.append(...kids); return g; };
export const tick = (text, on, set) => { const i = el('input'); i.type = 'checkbox'; i.checked = on; i.onchange = () => set(i.checked); const l = el('label', 'tick'); l.append(i, el('span', '', text)); return l; };
/** The place under a field where what is wrong with it is said; `showErrors` fills them from {key: words}. */
export const errSlot = key => { const s = el('small', 'err'); s.dataset.err = key; s.hidden = true; return s; };
export const showErrors = (body, errors) => { for (const e of body.querySelectorAll('[data-err]')) { const t = errors[e.dataset.err] || ''; e.textContent = t; e.hidden = !t; const c = e.parentElement.querySelector('input,select,textarea'); if (c) c.setAttribute('aria-invalid', String(!!t)); } };
/** Bring the first thing that is wrong into view. */
export const toFirstError = body => { const first = [...body.querySelectorAll('[data-err]')].find(e => !e.hidden); if (!first) return; const det = first.closest('details'); if (det) det.open = true; first.parentElement.scrollIntoView({ block: 'center' }); const c = first.parentElement.querySelector('input,select,textarea'); if (c) c.focus(); };
/** What was typed and not saved, one per thing being made or changed; it outlives a reload. `ok`: is a stored one still whole? */
export function draftStore(key, ok, most = 10) {
  const all = () => { try { const l = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(l) ? l.filter(d => d && d.id && d.form && ok(d.form)) : []; } catch { return []; } };
  const keep = l => { try { if (l.length) localStorage.setItem(key, JSON.stringify(l.slice(-most))); else localStorage.removeItem(key); } catch {} };
  return { all, put: d => keep([...all().filter(x => x.id !== d.id), d]), drop: id => keep(all().filter(x => x.id !== id)) };
}
/** Hand `value` to the player as a JSON file, today's date in its name. */
export function saveFile(name, value) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 1)], { type: 'application/json' }));
  a.href = url; a.download = `${name}-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
