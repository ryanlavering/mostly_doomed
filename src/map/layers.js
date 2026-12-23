/* PD-454: the DM's map layers and player view (docs/design/solo-adventure.md, "DM map view").
   Layers are this device's choice about what is DRAWN: kept in localStorage, never sent, and they change no rule. A player's board is never affected.
   Player view draws the board through the players' own path (renderMap with isDM = false, on the published map), so it shows what was really sent. */
import { encode } from './grid.js';
import { projectMap } from '../table/project.js';

export const LAYERS = [['monsters', 'Monsters'], ['characters', 'Characters'], ['hidden', 'Hidden things'], ['rewards', 'Rewards and captives'], ['sight', 'Fog and sight'], ['bars', 'HP bars and halos'], ['grid', 'Grid'], ['entries', 'Entry names']];
export const LAYERS_KEY = 'pd.table.layers';   // the ids switched off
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
  return p.enc !== encode(pub) || p.label !== (pub.label || '') || !!p.sight !== !!pub.sight || ((p.bg || {}).hash || '') !== ((pub.bg || {}).hash || '');
}

let open = false, view = null;   // view: {room, eyes} while player view is on; a reload leaves it
const roomOf = t => (t.meta && t.meta.roomId) || 'x';
export const playerViewOn = t => !!view && view.room === roomOf(t);
export const leavePlayerView = () => { view = null; };
const show = sel => requestAnimationFrame(() => requestAnimationFrame(() => { const e = document.querySelector('#tabledrawer ' + sel); if (e) e.scrollIntoView({ block: 'nearest' }); }));

/** Under the DM's board: the Layers switches, the way into player view, and what is switched off. */
export function layerControls({ t, $, redo }) {
  const L = layersFor(true), off = LAYERS.filter(([id]) => !L[id]);
  return $('div', { 'data-layers': '' },
    $('div', { class: 'row' },
      $('button', { class: 'small' + (open ? ' primary' : ''), 'aria-expanded': open ? 'true' : 'false', title: 'What is drawn on your board. Players are not affected.', onclick: () => { open = !open; redo(); if (open) show('[data-layerlist]'); } }, off.length ? `Layers (${off.length} off)` : 'Layers'),
      $('button', { class: 'small', title: 'See the board as the players get it', onclick: () => { view = { room: roomOf(t), eyes: '' }; open = false; redo(); show('[data-playerview]'); } }, 'Player view')),
    open ? $('div', { 'data-layerlist': '', style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 8px' },
      ...LAYERS.map(([id, label]) => $('label', { style: 'display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer' }, $('input', Object.assign({ type: 'checkbox', 'data-layer': id, onchange: e => { setLayer(id, e.target.checked); redo(); } }, L[id] ? { checked: '' } : {})), label))) : null);
}

/** Under the board while something is switched off: what, and one tap to have it all again. */
export function layersOff({ $, redo }) {
  const L = layersFor(true), off = LAYERS.filter(([id]) => !L[id]);
  return off.length ? $('div', { class: 'row', 'data-layers-off': '' }, $('span', { class: 'warn', style: 'flex:1;min-width:0' }, `Not drawn on your board: ${off.map(o => o[1].toLowerCase()).join(', ')}.`), $('button', { class: 'small', onclick: () => { for (const [id] of off) setLayer(id, true); redo(); } }, 'Show all')) : null;
}

/** The board while player view is on. `render` is renderMap itself: the drawing is the players' own, this only adds the frame around it. */
export function renderPlayerView({ table: t, view: tv, $, onChange, render, local, sight }) {
  const g = tv.game, redo = () => onChange && onChange(), cards = Object.entries(g.cards).filter(([, c]) => c.card.cid && !c.away);
  if (!cards.some(([u]) => u === view.eyes)) view.eyes = '';
  const who = view.eyes ? g.cards[view.eyes].card.name : '';
  const mp = render({ table: t, view: { ...tv, me: view.eyes }, $, isDM: false, onChange, preview: true });
  const board = mp.board || $('div', { class: 'card', 'data-board': '' }, ...mp.tools);
  board.style.border = '3px solid #c77dff';
  board.prepend($('div', { 'data-playerview': '', role: 'status', style: 'background:#c77dff;color:#160a22;border-radius:8px;padding:8px;margin-bottom:8px;scroll-margin-top:160px' },
    $('b', {}, who ? `What ${who} sees` : 'What everyone sees'), $('div', { style: 'font-size:.85rem' }, 'Editing is off.'),
    unpublished(local, g.map, sight) ? $('div', { style: 'font-size:.85rem;font-weight:700', 'data-unpublished': '' }, 'You have changes the players do not have yet. This shows what is published.') : null,
    $('div', { class: 'row', style: 'margin-top:6px' },
      $('select', { 'aria-label': 'Whose eyes', style: 'flex:1;min-width:0;color:var(--gt-fg)', onchange: e => { view.eyes = e.target.value; redo(); } }, $('option', { value: '' }, 'The whole party'), ...cards.map(([u, c]) => $('option', Object.assign({ value: u }, u === view.eyes ? { selected: '' } : {}), c.card.name))),
      $('button', { class: 'small', style: 'color:var(--gt-fg)', onclick: () => { leavePlayerView(); redo(); show('[data-board]'); } }, 'Leave player view'))));
  return { tools: [], board };
}
