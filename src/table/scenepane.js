/* PD-450: the "Roll the scene" card: a row per characteristic with its die and what the number means; roll them all (real dice on the mat where they can be seen), roll one again, or pick by hand. Begin builds the map, brings the party in, hides what is there and starts.
   The rolls stay on this device; the players get the map with its time and weather, never the trouble or the prize. */
import { host } from './host.js';
import { enterMap } from './encpane.js';
import { settled } from './encounter.js';
import { TABLES, THROW, entryFor, rolled, rollAll, rollRow, fromFaces, sceneWords, sceneLabel, moodOf } from '../map/scenetables.js';
import { generate } from '../map/gen.js';
import { hiddenLeft } from '../map/mappane.js';
import { encode } from '../map/grid.js';
import { SAMPLES, sampleExport } from '../map/samples.js';

const KEY = t => 'pd.table.scene.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { return JSON.parse(localStorage.getItem(KEY(t)) || '{}') || {}; } catch { return {}; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
const state = { busy: false, note: '', rest: true };
/** The dice of one throw, for the mat: 1d12+3d6+2d8. */
export const throwNotation = () => { const n = {}; for (const [, d] of THROW) n[d] = (n[d] || 0) + 1; return Object.entries(n).sort((a, b) => b[0] - a[0]).map(([d, c]) => `${c}d${d}`).join('+'); };

/** The map for a rolled scene, as a saved-map record: about one time in three a built map of that place, when there is one; else a new one. */
export function sceneMap(rolls, rng = Math.random) {
  const place = entryFor('place', rolls).id, layout = entryFor('layout', rolls).id, built = SAMPLES.filter(s => s.place === place), name = sceneLabel(rolls), mood = moodOf(rolls);
  if (built.length && rng() < 1 / 3) { const s = built[Math.floor(rng() * built.length)]; return { ...sampleExport(s), start: s.start, name, mood }; }
  const m = generate({ place, layout, w: 24, h: 18, seed: 1 + Math.floor(rng() * 2 ** 30) });
  return { enc: encode(m), unrevealed: [], secret: m.secret || [], entries: m.entries, start: m.entries[0] && [m.entries[0].x, m.entries[0].y], name, mood };
}
/** Build it and go: the party (everyone at the table, on the map or not) enters. Returns false when there is nobody to play. */
export function beginScene(t, g, rolls, rng = Math.random, rest = false) {
  const party = Object.values(g.cards).filter(c => !c.away && ((g.dying || {})[`c:${c.card.cid}`] || {}).st !== 'dead').map(c => 'c:' + c.card.cid);
  if (!party.length || !rolled(rolls)) return false;
  keep(t, { ...load(t), from: g.combats | 0 });
  if (g.enc || g.map) t.submit('g/leave', {}); if (rest) t.submit('g/rest', { kind: 'long' });   // PD-452: rested before the next adventure
  return enterMap(t, g, sceneMap(rolls, rng), rolls, party);
}
async function rollEverything(t) {
  if (state.busy) return; const pd = host() || {}; let got = null;
  if (pd.throwDice) { state.busy = true; t.emit('state'); try { const r = await pd.throwDice(throwNotation(), 'The scene'); got = r && r.ok ? fromFaces(r.faces) : null; } catch {} state.busy = false; }
  keep(t, { ...load(t), ...(got || rollAll()) }); t.emit('state');
}

/** Do the thing, then back to the map: the board is at the top of the drawer. */
const toMap = () => { const d = document.getElementById('tabledrawer'); if (d) { d.scrollTop = 0; setTimeout(() => { d.scrollTop = 0; }, 700); } };

/** PD-452: the adventure is over and the next can be rolled: the party is down, or nothing is left to find, or it has fought here and no monster is left, seen or hidden (with one left, the card came and went between two fights).
    `hidden`: monsters this device still hides; `from`: the table's fight count when the scene began. */
export const adventureOver = (g, hidden = 0, from = 0) => !!g.enc && !!(g.enc.defeat || (g.enc.phase === 'free' && (settled(g) || ((g.combats | 0) > from && !hidden && !Object.keys(g.pos || {}).some(k => k[0] === 'm' && !(g.enc.down || {})[k])))));
/** The same for this table, from what this device knows. */
export const sceneDone = (t, g) => adventureOver(g, hiddenLeft(t), load(t).from | 0);

export function renderSceneRoll({ table: t, g, $, next = false }) {
  const rolls = load(t), all = rolled(rolls), who = Object.values(g.cards).filter(c => !c.away).length;
  const set = (id, n) => { keep(t, { ...load(t), [id]: n }); t.emit('state'); }, off = state.busy ? { disabled: '' } : {};
  const row = T => { const n = rolls[T.id] | 0; return $('div', { class: 'scenerow', 'data-scenerow': T.id }, $('span', { class: 'nm' }, T.name),
    $('select', Object.assign({ 'aria-label': `${T.name}: pick by hand`, 'data-keep': 'scene-' + T.id, onchange: ev => { if (+ev.target.value) set(T.id, +ev.target.value); } }, off), n ? null : $('option', { value: '' }, 'not rolled'),
      ...T.list.map((_, i) => $('option', Object.assign({ value: i + 1 }, i + 1 === n ? { selected: '' } : {}), `${i + 1} · ${entryFor(T.id, { ...rolls, [T.id]: i + 1 }).name}`))),
    $('button', Object.assign({ class: 'small', 'aria-label': `Roll ${T.name.toLowerCase()} (d${T.die})`, title: `Roll the ${T.name.toLowerCase()} again`, onclick: () => set(T.id, rollRow(T.id)) }, off), `d${T.die}`)); };
  return $('div', { class: 'card', 'data-key': 'sceneroll' }, $('h2', {}, next ? 'Next adventure' : 'Roll the scene'),
    $('button', Object.assign({ class: all ? '' : 'primary', 'data-rollall': '', onclick: () => rollEverything(t) }, off), state.busy ? 'Rolling…' : all ? 'Roll all again' : 'Roll all'),
    ...TABLES.map(row),
    next ? $('label', { class: 'row' }, $('input', Object.assign({ type: 'checkbox', 'data-restfirst': '', onchange: ev => { state.rest = ev.target.checked; } }, state.rest ? { checked: '' } : {})), ' Long rest first') : null,
    $('p', { class: 'scenewords', role: 'status' }, all ? sceneWords(rolls) : 'Roll, or pick each line by hand.'),
    $('button', Object.assign({ class: all ? 'primary' : '', 'data-begin': '', title: who ? '' : 'Add a character first', onclick: () => { state.note = ''; if (!beginScene(t, t.view().game, load(t), Math.random, next && state.rest)) { state.note = 'The scene could not be built.'; t.emit('state'); } else toMap(); } }, all && who && !state.busy ? {} : { disabled: '' }), 'Begin'),
    who ? null : $('p', { class: 'muted' }, 'Add a character to the table first.'), state.note ? $('p', { class: 'warn' }, state.note) : null);
}
export const SCENE_CSS = '#tabledrawer .scenerow{display:grid;grid-template-columns:4.7em minmax(0,1fr) 3.2em;gap:6px;align-items:center;margin:6px 0}#tabledrawer .scenerow .nm{font-weight:600;max-width:none;overflow:visible;text-shadow:none}#tabledrawer .scenerow select{width:100%;min-width:0;min-height:40px;padding-inline:8px 4px}#tabledrawer .scenerow button{min-height:40px;width:100%;padding:0}#tabledrawer .scenewords{min-height:4.2em;margin:.6em 0;white-space:normal}';
