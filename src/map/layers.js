/* PD-454: the DM's map layers and player view (docs/design/solo-adventure.md, "DM map view").
   Layers are this device's choice about what is DRAWN: kept in localStorage, never sent, and they change no rule. A player's board is never affected.
   The party's view (or one character's) draws the board through the players' own path (renderMap with isDM = false, on the published map), so it shows what was really sent. */
import { gi } from '../art/icons.js';
import { encode } from './grid.js';
import { projectMap } from '../table/project.js';
import { isSolo } from '../table/party.js';
import { decideMode } from '../table/decide.js';

export const LAYERS = [['monsters', 'Monsters'], ['characters', 'Characters'], ['hidden', 'Hidden things'], ['rewards', 'Rewards and captives'], ['sight', 'Fog and sight'], ['bars', 'HP bars and halos'], ['grid', 'Grid'], ['entries', 'Entry names']];
export const LAYERS_KEY = 'md.table.layers';   // the ids switched off
const offList = () => { try { const v = JSON.parse(localStorage.getItem(LAYERS_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
/** {id: shown} for this person: everything for a player. */
export function layersFor(isDM, off = isDM ? offList() : []) { return Object.fromEntries(LAYERS.map(([id]) => [id, !(isDM && off.includes(id))])); }
export function setLayer(id, on) { const off = offList().filter(x => x !== id); if (!on) off.push(id); try { localStorage.setItem(LAYERS_KEY, JSON.stringify(off)); } catch {} }
/** Which layer a token on the board belongs to (characters take rescued allies with them). */
export const tokenLayer = key => key[0] === 'm' ? 'monsters' : 'characters';

/** Whether the players' map differs from what this device's map would publish now. */
export function unpublished(local, pub, sight) {
  if (!local) return false; if (!pub) return true;
  const p = projectMap({ ...local, sight });
  return p.enc !== encode(pub) || p.label !== (pub.label || '') || !!p.sight !== !!pub.sight || ((p.bg || {}).hash || '') !== ((pub.bg || {}).hash || '') || JSON.stringify(p.ways || []) !== JSON.stringify(pub.ways || []);
}

/* MD-56: whose eyes the map is drawn with on the device that runs the table: 'dm' (everything), 'party', or a character's id. This device's choice: kept, so it holds from scene to scene and over a reload.
   MD-79: a new Just me game has a choice of its own (EYES_KEY.<room>). It starts as 'mode': the party's view in Full auto, everything when the person runs the monsters. Picking a view ends that. Games from before share one choice. */
export const EYES_KEY = 'md.table.eyes';
let open = false;
const mine = t => EYES_KEY + '.' + ((t && t.meta && t.meta.roomId) || 'x');
const eyes = t => { try { const own = localStorage.getItem(mine(t)); return own === 'mode' ? isSolo(t, t.view()) && decideMode(t) === 'auto' ? 'party' : 'dm' : own || localStorage.getItem(EYES_KEY) || 'dm'; } catch { return 'dm'; } };
/** A new game alone: the view goes by the mode until one is picked. */
export const viewByMode = room => { try { localStorage.setItem(EYES_KEY + '.' + room, 'mode'); } catch {} };
const seats = g => Object.entries(g.cards).filter(([, c]) => c.card.cid && !c.away);
/** 'dm' | 'party' | a character at the table (the party's view when they have gone). */
export const eyesOf = (t, g) => { const e = eyes(t); return e === 'dm' || seats(g).some(([, c]) => c.card.cid === e) ? e : 'party'; };
export const setEyes = (t, v) => { try { if (localStorage.getItem(mine(t))) localStorage.setItem(mine(t), v); else if (v === 'dm') localStorage.removeItem(EYES_KEY); else localStorage.setItem(EYES_KEY, v); } catch {} t.emit('state'); };
export const playerViewOn = t => eyes(t) !== 'dm';
const choices = g => [['dm', 'DM: everything'], ['party', 'Party'], ...seats(g).map(([, c]) => [c.card.cid, c.card.name])];
const fill = (sel, t, g, $) => { const list = choices(g), now = eyesOf(t, g), sig = JSON.stringify(list); if (sel.dataset.sig !== sig) { sel.dataset.sig = sig; sel.replaceChildren(...list.map(([v, n]) => $('option', { value: v }, n))); } if (sel.value !== now) sel.value = now; return list.find(([v]) => v === now)[1]; };
/** Beside Bot speed in the Settings, and on the scene card. */
export function viewBox({ t, g, $ }) {
  const sel = $('select', { 'aria-label': 'Map shows', onchange: e => setEyes(t, e.target.value) }); fill(sel, t, g, $);
  return $('label', { class: 'row', 'data-viewbox': '' }, $('span', {}, 'Map shows'), sel);
}
/** The chip on the map: made once, so an open list is not closed by the bots' moves; `chip.show(t, g)` keeps it current. */
export function viewChip($) {
  let t = null; const word = $('span', {}), sel = $('select', { 'aria-label': 'Whose view', onchange: e => setEyes(t, e.target.value) });
  const el = $('label', { class: 'hview', 'data-viewchip': '', title: 'Whose view of the map' }, $('span', { 'aria-hidden': 'true' }, gi('eye', 20)), word, sel);
  el.show = (t1, g) => { t = t1; const w = fill(sel, t, g, $).replace(/:.*/, ''); if (word.textContent !== w) word.textContent = w; };
  return el;
}

/** Under the DM's board: the Layers switches, the way into player view, and what is switched off. */
export function layerControls({ t, $, redo }) {
  const L = layersFor(true), off = LAYERS.filter(([id]) => !L[id]);
  return $('div', { 'data-layers': '' },
    $('div', { class: 'row' },
      $('button', { class: 'small' + (open ? ' primary' : ''), 'aria-expanded': open ? 'true' : 'false', title: 'What is drawn on your board. Players are not affected.', onclick: () => { open = !open; redo(); } }, off.length ? `Layers (${off.length} off)` : 'Layers')),
    open ? $('div', { 'data-layerlist': '', style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 8px' },
      ...LAYERS.map(([id, label]) => $('label', { style: 'display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer' }, $('input', Object.assign({ type: 'checkbox', 'data-layer': id, onchange: e => { setLayer(id, e.target.checked); redo(); } }, L[id] ? { checked: '' } : {})), label))) : null);
}

/** Under the board while something is switched off: what, and one tap to have it all again. */
export function layersOff({ $, redo }) {
  const L = layersFor(true), off = LAYERS.filter(([id]) => !L[id]);
  return off.length ? $('div', { class: 'row', 'data-layers-off': '' }, $('span', { class: 'warn', style: 'flex:1;min-width:0' }, `Not drawn on your board: ${off.map(o => o[1].toLowerCase()).join(', ')}.`), $('button', { class: 'small', onclick: () => { for (const [id] of off) setLayer(id, true); redo(); } }, 'Show all')) : null;
}

/** The board through the players' eyes. `render` is renderMap itself: the drawing is the players' own; taps still do what the DM may do. */
export function renderPlayerView({ table: t, view: tv, $, onChange, render, local, sight }) {
  const g = tv.game, who = eyesOf(t, g), uid = (seats(g).find(([, c]) => c.card.cid === who) || [''])[0], mp = render({ table: t, view: tv, $, isDM: false, onChange, preview: { eyes: uid } });
  if (mp.parts && !mp.parts.off && !isSolo(t, tv) && unpublished(local, g.map, sight)) mp.parts.off = $('div', { class: 'row', 'data-unpublished': '' }, 'The players do not have your last changes yet.');
  return mp;
}
