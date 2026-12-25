/* MD-23: the card of tostart.js, drawn. It is not a step: the buttons it has are ways that are there anyway. Folded and put away are this device's own. */
import { toStart, started } from './tostart.js';

const AWAY = 'md.start.away', FOLD = 'md.start.folded', DONE = t => 'md.start.done.' + ((t.meta && t.meta.roomId) || '');
const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const set = (t, k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} t.emit('state'); };

/** The card's state on this device: null for none, {…, away: true} when it was put away. Once a scene was started at this table it does not come back, whatever the table forgets. */
export function startState({ t, g, view, isDM, solo, canRoll }) {
  if (isDM && started(g) && t.meta) { try { localStorage.setItem(DONE(t), '1'); } catch {} }
  const s = get(DONE(t)) ? null : toStart({ g, members: view.members, isDM, solo, canRoll });
  return s && { ...s, away: !!get(AWAY) };
}
/** Put away, and back: the menu's entry. */
export const bringBack = t => { set(t, FOLD, '0'); set(t, AWAY, ''); };

/** The card or its one line, or null. `folds`: folded unless this person unfolded it (a map is on screen); `acts`: {invite, roll}. */
export function startCard({ t, s, $, folds = false, acts = {} }) {
  if (!s || s.away) return null;
  const f = get(FOLD), folded = f ? f === '1' : folds, sum = `To start: ${s.done} of ${s.of}`;
  if (folded) return $('button', { type: 'button', class: 'tostart-line', 'data-tostartline': '', 'aria-expanded': 'false', onclick: () => set(t, FOLD, '0') }, `${sum} ▸`);
  const row = r => $('li', { class: [r.ok && 'ok', r.id === s.next && 'next'].filter(Boolean).join(' '), 'data-need': r.id },
    $('span', { class: 'tk', role: 'img', 'aria-label': r.ok ? 'Done' : 'Not yet' }, r.ok ? '✓' : '○'),
    $('span', { class: 'tw' }, $('b', {}, r.title), $('span', {}, r.text)),
    r.act && acts[r.act.id] ? $('button', { type: 'button', class: r.id === s.next ? 'primary' : '', 'data-needact': r.act.id, onclick: acts[r.act.id] }, r.act.label) : null);
  return $('div', { class: 'card tostart', 'data-tostart-card': '' }, $('h2', {}, 'To start you need'), $('ul', {}, ...s.rows.map(row)),
    s.ready ? $('p', { class: 'allset' }, 'That is all. You can start.') : null,
    $('div', { class: 'tfoot' }, $('button', { type: 'button', 'data-fold': '', 'aria-expanded': 'true', onclick: () => set(t, FOLD, '1') }, 'Fold'), $('button', { type: 'button', 'data-putaway': '', onclick: () => set(t, AWAY, '1') }, 'Put away')));
}

export const TOSTART_CSS = `
#tabledrawer .hmapin:has(>.hempty){overflow:auto}
#tabledrawer .hempty>.tostart,#tabledrawer .hempty>.tostart-line{margin:0 auto;max-width:420px;text-align:left}
#tabledrawer .home .tostart{margin:0 0 8px;padding:8px 10px;text-align:left;color:var(--gt-fg);font-size:15px}
#tabledrawer .tostart h2{font-size:17px;margin:0 0 4px}#tabledrawer .tostart ul{list-style:none;margin:0;padding:0}
#tabledrawer .tostart li{display:flex;align-items:center;gap:8px;min-height:44px;padding:2px 6px;border-radius:9px;border:1px solid transparent}
#tabledrawer .tostart li.next{border-color:#ffd166;background:#3a3220}
#tabledrawer .tostart .tk{flex:none;width:18px;text-align:center;color:var(--gt-mut)}#tabledrawer .tostart li.ok .tk{color:var(--gt-ok)}
#tabledrawer .tostart .tw{flex:1;min-width:0;line-height:18px;overflow-wrap:anywhere}#tabledrawer .tostart .tw b{display:block}#tabledrawer .tostart .tw span{font-size:14px;color:#c3c8d1}
#tabledrawer .home .tostart button{flex:none;min-height:44px;padding:0 12px;font-size:15px}#tabledrawer .home .tostart button.primary{background:#ffd166;border-color:#ffd166;color:#1a1405}
/* over the buttons there is less height than in place of the map: a row is one line there */
#tabledrawer .ascroll .tostart li{min-height:26px}#tabledrawer .ascroll .tostart .tw{display:flex;flex-wrap:wrap;column-gap:8px;align-items:baseline}
/* in place of the map it stands in the middle, and the empty map's own button style is not for it */
#tabledrawer .home .hempty>.tostart{margin:0 auto}#tabledrawer .home .hempty .tostart button{display:inline-block;margin:0}
#tabledrawer .tostart .allset{margin:6px 0 0;font-weight:600}
#tabledrawer .tostart .tfoot{display:flex;justify-content:flex-end;gap:6px;margin-top:4px}#tabledrawer .home .tostart .tfoot button{border:0;background:none;color:var(--gt-mut);font-size:14px}
#tabledrawer .home .tostart-line{display:block;width:100%;min-height:44px;margin:2px 0;font-size:15px}
#tabledrawer .hempty>.pwait{margin:0;font-size:16px;color:var(--gt-fg)}
`;
