/* PD-467: a look at the map (docs/design/table-panel-mobile.md, section 13). What covers the map folds to a 48 px bar, "Tap to go back", and comes back as it was:
   nothing is drawn again or thrown away, it is only not shown. Here: the bar, the swipe, the pop-ups of the table library, and the way back from the character sheet and form. */

import { host } from './host.js';

/** The bar. `label(title)` names what it brings back. Hidden until shown. */
export function foldBar($, hook) {
  const name = $('b', {}), bar = $('button', { type: 'button', class: 'hfold', [hook]: '' }, name, $('span', {}, 'Tap to go back'));
  bar.label = title => { name.textContent = title; };
  bar.hidden = true; return bar;
}
/** A swipe of 40 px on `el`: `dir` 1 = down, -1 = up. `from` says which presses count. */
export function swipe(el, dir, run, from = () => true) {
  let y = null;
  el.addEventListener('pointerdown', e => { if (!from(e)) return; y = e.clientY; if (!e.target.closest('button')) try { el.setPointerCapture(e.pointerId); } catch {} });   // the finger may leave on the way
  el.addEventListener('pointercancel', () => { y = null; });
  el.addEventListener('pointerup', e => { if (y !== null && (e.clientY - y) * dir > 40) run(); y = null; });
}

/* The table library's pop-ups (add players, join request, leave and close) are dim sheets over the page: a tap beside one folds it. */
let watching = false;
export function foldModals(drawer) {
  if (watching || typeof document === 'undefined') return; watching = true;
  const make = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
  if (!document.getElementById('fold-css')) { const st = make('style', { id: 'fold-css' }); st.textContent = MODAL_CSS; document.head.append(st); }
  const down = back => {
    let bar = back.querySelector(':scope > .hfold');
    if (!bar) { bar = foldBar(make, 'data-folded-pop'); bar.onclick = () => { back.classList.remove('down'); bar.hidden = true; }; back.append(bar); }
    bar.label(back.querySelector('h2')?.textContent || 'Table');
    const r = drawer.hidden ? null : drawer.getBoundingClientRect(); bar.style.left = r ? r.left + 'px' : '0'; bar.style.width = r ? r.width + 'px' : '100%';
    back.classList.add('down'); bar.hidden = false;
  };
  document.addEventListener('click', e => { if (e.target instanceof Element && e.target.matches('.gt.modal-back')) down(e.target); });
  let from = null;
  document.addEventListener('pointerdown', e => { from = e.target instanceof Element && e.target.closest('.modal-back .modal > h2') ? { y: e.clientY, back: e.target.closest('.modal-back') } : null; }, true);
  document.addEventListener('pointerup', e => { if (from && e.clientY - from.y > 40) down(from.back); from = null; }, true);
}

/* The character sheet and the form that makes one are the app's own screens, not the table's: they get a bar that leads back, and nothing on them is closed or cleared. */
let away = null;   // {title, bar}
const bagOpen = () => { const b = document.getElementById('bagsheet'); return !!b && !b.hidden; };
/** The table was put away for another screen; `show` brings it back. A `title` = a form that stays open behind the table, so the table offers it again. */
export function leftFor(title, show) {
  backHere();
  if (document.body.classList.contains('tablepage')) return;   // PD-475: the table is the page; the screen over it has its own way back
  if (!document.getElementById('fold-css')) { const st = document.createElement('style'); st.id = 'fold-css'; st.textContent = MODAL_CSS; document.head.append(st); }
  const bar = document.createElement('button'); bar.type = 'button'; bar.id = 'tableback'; bar.textContent = '‹ Back to the table'; bar.onclick = () => show();
  document.body.append(bar); document.body.classList.add('tableaway');
  away = { title, bar };
}
/** The table is on screen again. */
export function backHere() { if (away && away.bar) { away.bar.remove(); away.bar = null; } document.body.classList.remove('tableaway'); }
/** A form left open behind the table: {title, go} or null. */
export function awayForm() {
  const pd = host(); if (pd && pd.leftForm) return pd.leftForm();
  if (!away || !away.title) return null;
  if (!bagOpen()) { away = null; return null; }
  const { title } = away;
  return { title, go: () => { const d = document.getElementById('tabledrawer'), x = d && d.querySelector('[aria-label="Close the table"]'); if (x) { x.click(); leftFor(title, () => import('./tablepane.js').then(m => m.toggleTable(true))); } } };
}

export const FOLD_CSS = `
#tabledrawer .hfold{flex:none;width:100%;height:48px;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;padding:0 14px;border:0;border-top:2px solid #6ea8fe;border-radius:0;background:#1c2a3f;color:inherit;font-size:15px;text-align:left;touch-action:none;position:relative;z-index:21}
#tabledrawer .hfold[hidden]{display:none}#tabledrawer .hfold b{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tabledrawer .hfold span{flex:none;color:#9ecbff}
#tabledrawer .hsheet.down,#tabledrawer .hact.down{visibility:hidden;pointer-events:none}
#tabledrawer .home .hactveil{position:absolute;inset:0;border:0;border-radius:0;background:#0003;z-index:2;width:100%}
#tabledrawer .hmid>.hfold{position:absolute;left:0;right:0;bottom:0;background:#4a390f;border-top-color:#ffd166}#tabledrawer .hmid>.hfold span{color:#ffd166}
#tabledrawer .hmid.qdown .hlog{flex:none;height:102px}
#tabledrawer .hbody:has(.hactveil:not([hidden])) .qtext{touch-action:none}`;
const MODAL_CSS = `
.gt.modal-back.down{pointer-events:none;background:none}.gt.modal-back.down>.modal{visibility:hidden}
.gt.modal-back>.hfold{pointer-events:auto;position:fixed;bottom:0;height:48px;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 14px;border:0;border-top:2px solid #6ea8fe;border-radius:0;background:#1c2a3f;color:var(--gt-fg,#f2efe8);font-size:15px}.gt.modal-back>.hfold[hidden]{display:none}.gt.modal-back>.hfold span{color:#9ecbff}
#tableback{position:fixed;left:0;right:0;bottom:0;z-index:30;height:calc(48px + env(safe-area-inset-bottom,0px));padding:0 14px env(safe-area-inset-bottom,0px);border:0;border-top:2px solid #6ea8fe;border-radius:0;background:#1c2a3f;color:#f2efe8;font:600 16px system-ui;text-align:left;cursor:pointer}
body.tableaway #bagsheet{padding-bottom:calc(48px + env(safe-area-inset-bottom,0px))}body.tableaway #app aside{padding-bottom:calc(60px + env(safe-area-inset-bottom,0px))}`;
