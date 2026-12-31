/* MD-95: the count on the map (maps finished, fights won), and the score sheet it opens; Game over shows the same words. */
import { giLabel } from '../art/icons.js';
import { totals, tallied } from './tally.js';
import { epitaph, heroLines, rank, an } from './epitaph.js';
import { partyOver } from './over.js';
import { deusShown } from './trail.js';
import { deusRows, pointsLeft } from './deus.js';

/** The small count in the map's corner, or null while there is nothing to count. `solo`: a Just me game, which has points of deus ex machina (MD-164). */
export function tallyChip(g, $, open, solo = false) {
  const pts = solo ? deusShown(g) : null; if (!g.map || (!tallied(g) && pts === null)) return null; const { maps = 0, won = 0 } = g.tally || {}, w = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`;
  return $('button', { type: 'button', class: 'htally', 'data-tally': `${maps} ${won}`, 'aria-label': `${w(maps, 'map')} finished, ${w(won, 'fight')} won${pts === null ? '' : `, ${w(pts, 'point')} of deus ex machina`}. Open the score sheet`, onclick: open }, $('span', { 'aria-hidden': 'true' }, ...giLabel('map', `${maps}\u00a0 `), ...giLabel('fighter', won), ...(pts === null ? [] : ['\u00a0 ', ...giLabel('star', pts)])));
}
const names = g => ((partyOver(g) || {}).rows || []).map(r => r.name);
export function epitaphBox(g, $) { return $('div', { class: 'epitaph', 'data-epitaph': '' }, epitaph(g, names(g)).join(' ')); }
/** MD-164 (owner, 2026-12-29: "I don't think I've seen the DeM points in the UI"): how many, what they do, and the button to spend one, in Full auto too. */
function deusBox({ t, g, $, solo }) {
  const n = solo && !(partyOver(g) || {}).kind ? deusShown(g) : null; if (n === null) return [];
  return [$('div', { 'data-deusbox': n }, $('h3', {}, ...giLabel('star', 'Deus ex machina')), $('p', {}, `${pointsLeft(g)}. A point brings one dead hero back after a fight, at the level they had. One you left behind catches up with you. You spend it, never the bots.${n ? ' No more are earned in this game.' : ''}`), ...deusRows({ t, g, $ }))];
}
export function scoreSheet({ t, g, $, solo = false }) {
  const deus = deusBox({ t, g, $, solo });
  if (!tallied(g)) return [...deus, $('p', { class: 'muted' }, 'Nothing to count yet.')];
  const over = (partyOver(g) || {}).kind === 'dead', rows = heroLines(g);
  return [$('p', { class: 'srank' }, rank(g)), over ? epitaphBox(g, $) : null, ...deus,
    $('dl', { class: 'score', 'data-score': '' }, ...totals(g).flatMap(([k, v]) => [$('dt', {}, k), $('dd', {}, String(v))])),
    g.tally.big ? $('p', {}, `Hardest blow: ${g.tally.big.nm} hit ${an(g.tally.big.foe)} for ${g.tally.big.n}.`) : null,
    rows.length ? $('h3', {}, 'The heroes') : null, ...rows.map(r => $('p', { class: 'shero' }, $('b', {}, ...(r.dead ? giLabel('skull', r.nm) : [r.nm]), r.lv ? $('small', {}, ` level ${r.lv}`) : ''), $('span', {}, r.text), r.died ? $('span', { class: 'muted', 'data-died': '' }, `Died ${r.died}`) : null))].filter(Boolean);
}
export const SCORE_CSS = `
#tabledrawer .htally{position:absolute;left:0;top:0;z-index:1;height:44px;min-width:44px;padding:0 6px;border:0;background:none;color:inherit;font-size:14px;white-space:pre}#tabledrawer .htally span{display:block;padding:4px 9px;border-radius:12px;background:#1d2026d9;border:1px solid var(--gt-line)}
#tabledrawer .epitaph{font-size:15px;line-height:21px;margin:6px 0;padding:8px 12px;border-left:3px solid #ffd166;background:#ffffff0a;font-style:italic}
#tabledrawer .srank{font-size:20px;line-height:26px;font-weight:700;color:#ffd166;margin:4px 0}
#tabledrawer .score{display:grid;grid-template-columns:1fr auto;gap:4px 16px;margin:8px 0;font-size:16px;line-height:22px}#tabledrawer .score dt,#tabledrawer .score dd{margin:0}#tabledrawer .score dd{text-align:right;font-weight:700}
#tabledrawer .shero{margin:6px 0;font-size:15px;line-height:20px}#tabledrawer .shero b,#tabledrawer .shero>span{display:block}#tabledrawer .shero small{font-size:14px;font-weight:400}`;
