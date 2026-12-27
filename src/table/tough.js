/* How tough the monsters of the next scene are (owner, 2026-12-23): a slider on the scene card. It is not rolled, stays where it was put (also for the next table), and a party that moves on by itself keeps it.
   Kept on the device that runs the table; the players are not told. */
import { TOUGH } from '../map/scene.js';

const KEY = 'md.table.tough', IDS = Object.keys(TOUGH), START = 'hard';
export const toughMode = () => { try { const v = localStorage.getItem(KEY); return Object.hasOwn(TOUGH, v) ? v : START; } catch { return START; } };
/** Set it (MD-128). */
export const setTough = id => { if (Object.hasOwn(TOUGH, id)) try { localStorage.setItem(KEY, id); } catch {} };
/** The part of the medium budget the monsters may use. */
export const toughNow = () => TOUGH[toughMode()];
/** One level easier, for a place the party has cleared before (owner, 2026-12-24); below Easy it is half of Easy. */
export const toughBelow = (id = toughMode()) => { const i = IDS.indexOf(id); return i > 0 ? TOUGH[IDS[i - 1]] : TOUGH[IDS[0]] / 2; };
/** MD-108: the scenes of the hardest setting, where torches are counted (house rule `torch`). */
export const fuelScene = mood => mood && toughMode() === 'doomed' ? { ...mood, fuel: true } : mood;
const word = id => id[0].toUpperCase() + id.slice(1);
/** The slider. Moving it redraws nothing, so it cannot slip out from under the finger. */
export function toughBox({ $ }) {
  const now = toughMode(), out = $('output', { class: 'dialword' }, word(now));
  return $('label', { class: 'dialrow', 'data-tough': '' }, $('span', { class: 'nm' }, 'Danger'),
    $('input', { type: 'range', min: '0', max: String(IDS.length - 1), step: '1', value: String(IDS.indexOf(now)), 'aria-label': 'Danger: how tough the monsters are', 'aria-valuetext': word(now), 'data-keep': 'scene-tough',
      oninput: ev => { const id = IDS[+ev.target.value] || START; try { localStorage.setItem(KEY, id); } catch {} out.textContent = word(id); ev.target.setAttribute('aria-valuetext', word(id)); } }), out);
}
export const TOUGH_CSS = '#tabledrawer .dialrow{display:grid;grid-template-columns:4.7em minmax(0,1fr) 4.6em;gap:6px;align-items:center;min-height:44px;margin:6px 0}#tabledrawer .dialrow .nm{font-weight:600}#tabledrawer .dialrow input{width:100%;min-width:0;height:44px;margin:0;padding:0}#tabledrawer .dialrow .dialword{text-align:right;font-weight:600}';
