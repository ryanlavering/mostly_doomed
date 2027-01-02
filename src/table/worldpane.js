/* MD-30: the world map. Everybody can open it (a button on the map, the menu); it draws g.world, with the place the party is in as the map on the table shows it now, and this device's own record of the game (chronicle.js) for the way they went and the places of the story.
   MD-280: a place left long ago is a plain tile; one where a piece of the story was found keeps its picture and name. One level is clear at a time: those above it are outlines, those below are dim.
   One root element for as long as the page lives: a redraw of the table never moves it under a finger. */
import { fuelCounts } from './lamps.js';
import { loadWorld, hereIn, nameKnown, shopFor, wayTo, isTrip, tripOdds } from './journey.js';
import { loadLocal } from '../map/mappane.js';
import { COLORS } from '../map/tiles.js';
import { publicPlace, stepFrom, tripRisk } from '../map/world.js';
import { DIR_WORDS, OPPOSITE } from '../map/entries.js';
import { decode, kindAt } from '../map/grid.js';
import { PLACES } from '../map/scenetables.js';
import { isoLayout, levelColor, trailOf, pathOf, strands, between, HALF_W, HALF_H, THICK, A, B } from '../map/isoworld.js';   // MD-263
import { account, accountFrom, newestRow } from './chronicle.js';
import { lean, MAX_OLD, MAX_PLACES } from './worldstate.js';
import { momentOf } from './clock.js';
import { openSheet, homeSheets } from './sheets.js';
import { order, maySend } from './orderspane.js';   // MD-269
import { gi, giLabel } from '../art/icons.js';

/* ---- the DM's device: tell the table what it knows of the place it is in ---- */
let told = {}; const gave = new Set();
/** MD-280: places the party has walked through that the table has lost (games from before the map kept them all): only what it was, where, and the ways they took. */
function giveBack(t, w, pub) {
  const have = Object.keys(pub.places).length; if (have >= MAX_PLACES) return false;
  const lost = Object.values(w.nodes).filter(n => n.taken.length && !pub.places[n.id] && !gave.has(w.key + n.id)).slice(0, MAX_OLD); if (!lost.length) return false; for (const n of lost) gave.add(w.key + n.id);
  return t.submit('g/world', { w: w.key, old: lost.map(n => lean({ id: n.id, place: n.place, at: n.at, ways: n.taken.map(dir => ({ dir, taken: true })) })) });
}
/** After every change of the map: the party's place, and ways that have come into sight. */
export function tickWorld(t, g) {
  if (!g.map || (told.t === t && told.map === g.map && told.world === g.world)) return;
  const w = loadWorld(t); if (!w.key) return;   // no world on this device: the DM role came from elsewhere, or the map was built by hand
  const n = hereIn(w, loadLocal(t)), pub = g.world && g.world.w === w.key ? g.world : null;
  if (pub && giveBack(t, w, pub)) return;   // the table's new state brings us back here
  if (!n) { if (pub && pub.here) t.submit('g/world', { w: w.key, here: '' }); return; }
  if (n.w !== g.map.w || n.h !== g.map.h) return;   // the map on the table is still the last one
  told = { t, map: g.map, world: g.world };   // from here on only a change of the map or the world is news
  nameKnown(t);   // MD-93
  const p = publicPlace(n, g.map), was = pub && pub.places[n.id];
  if (pub && pub.here === n.id && was && was.name === p.name && JSON.stringify(was.ways) === JSON.stringify(p.ways)) return;
  t.submit('g/world', { w: w.key, here: n.id, place: p });
}

/* ---- the layout, pure ---- */
/** Columns and rows without a place are left out but for a small gap, so places that no way joins stay near. */
function squeeze(values) { const at = new Map(); let p = 0, last = null; for (const v of [...new Set(values)].sort((a, b) => a - b)) { if (last !== null) p += v - last > 1 ? 1.4 : 1; at.set(v, p); last = v; } return at; }
/** One floor of the world: {w, h, spots: [{p, x, y}], lines: [[from, to]], stubs: [{x, y, dir}]}, in steps from one place to the next. */
export function layout(world, z) {
  const all = Object.values(world.places), byAt = new Map(all.map(p => [p.at.join(), p])), xs = squeeze(all.map(p => p.at[0])), ys = squeeze(all.map(p => p.at[1]));
  const list = all.filter(p => p.at[2] === z), spots = list.map(p => ({ p, x: xs.get(p.at[0]), y: ys.get(p.at[1]) })), lines = [], stubs = [], done = new Set(), pos = new Map(spots.map(s => [s.p.id, s]));
  const next = (p, dir) => byAt.get(stepFrom(p.at, dir).join());
  for (const s of spots) for (const e of s.p.ways) {
    const to = next(s.p, e.dir), went = e.taken || (to && to.ways.some(x => x.dir === OPPOSITE[e.dir] && x.taken));
    if (e.dir === 'up' || e.dir === 'down') continue;
    if (!went) { stubs.push({ x: s.x, y: s.y, dir: e.dir }); continue; }
    if (!to) continue; const key = [s.p.id, to.id].sort().join(); if (!done.has(key)) { done.add(key); lines.push([s, pos.get(to.id)]); }
  }
  return { w: Math.max(0, ...xs.values()) + 1, h: Math.max(0, ...ys.values()) + 1, spots, lines, stubs };
}
export const floorsOf = world => [...new Set(Object.values(world.places).map(p => p.at[2]))].sort((a, b) => b - a);
export const floorName = z => z === 0 ? 'Ground' : `${z > 0 ? 'Above' : 'Below'}${Math.abs(z) > 1 ? ' ' + Math.abs(z) : ''}`;
/** The ways of a place in words: [{dir, text, to: id | ''}]. */
const byAt = world => new Map(Object.values(world.places).map(x => [x.at.join(), x]));
export function waysText(world, p, by = byAt(world)) {
  return p.ways.map(e => { const to = by.get(stepFrom(p.at, e.dir).join()), went = to && (e.taken || to.ways.some(x => x.dir === OPPOSITE[e.dir] && x.taken)), side = DIR_WORDS[e.dir][0].toUpperCase() + DIR_WORDS[e.dir].slice(1); return { dir: e.dir, text: `${side}: ${went ? kindName(to) : 'nobody has gone this way'}`, to: went ? to.id : '' }; });
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const kindName = p => p.heard ? p.name : (PLACES.find(x => x.id === p.place) || {}).name || p.name || 'A place';

/* ---- the picture ---- */
const STEP = 112, TILE = 80, PAD = 24, MIN = 0.6, MIN_ISO = .3, MAX = 2.4, SMALL = .7;   // SMALL: below this size no names
let ui = null;
const lit = {}, bright = c => lit[c] || (lit[c] = '#' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * 1.5)).toString(16).padStart(2, '0')).join('')), ink = (k, light) => { const c = k === 's' ? '#4a5162' : COLORS[k] || '#222222'; return light ? bright(c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c) : c; };
/** Only what was seen, cut to it; `most`: pixels to a side. */
function paint(cv, m, most = 480, light = false) {
  let a = m.w, b = m.h, c = -1, d = -1; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (kindAt(m, x, y) !== 'u') { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  if (c < 0) return false; const n = Math.max(c - a, d - b) + 1, C = Math.max(4, Math.floor(most / n)), ox = (n - (c - a + 1)) / 2, oy = (n - (d - b + 1)) / 2; cv.width = cv.height = n * C; const x = cv.getContext('2d');
  for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) { const k = kindAt(m, i, j); if (k === 'u') continue; x.fillStyle = ink(k, light); x.fillRect((i - a + ox) * C, (j - b + oy) * C, C, C); }
  return true;
}
/** The picture there is of a place: the map itself, or its text: as the table has it, else as this device wrote it down. */
const picOf = (g, p) => p.id === g.world.here && g.map ? g.map : p.enc || ui.pics.get(p.id) || null;
const asMap = pic => typeof pic === 'string' ? decode(pic) : pic;
/** Is it part of the story: something was found there, or it is a place of a quest. */
const ofStory = (g, p, v) => !!(v && v.notes) || ((g.quests || {}).list || []).some(q => q.goal === p.id || q.home === p.id);
const levelOf = g => { const z = floorsOf(g.world), home = g.world.places[g.world.here]; return ui.z !== null && z.includes(ui.z) ? ui.z : home ? home.at[2] : z.includes(0) ? 0 : z[0]; };
function build($) {
  const tabs = $('div', { class: 'wmtabs', role: 'group', 'aria-label': 'Floors' }), box = $('div', { class: 'wmbox', tabindex: '0', role: 'group', 'aria-label': 'World map: drag to look around, pinch or use the buttons to zoom' }), inner = $('div', { class: 'wminner' }); box.append(inner);
  const btn = (label, name, fn) => $('button', { type: 'button', 'aria-label': name, onclick: fn }, label);
  const flip = $('button', { type: 'button', 'data-worldview': '', onclick: () => { ui.flat = !ui.flat; ui.sig = ''; ui.s = Math.max(1, ui.s); ui.draw(); center(); } });
  const tools = $('div', { class: 'row wmtools' }, btn('−', 'Zoom out', () => zoom(ui.s / 1.3)), btn('+', 'Zoom in', () => zoom(ui.s * 1.3)), btn('Here', 'Show where the party is', () => { ui.z = null; ui.sel = ''; ui.sig = ''; if (ui.s < SMALL) ui.s = 1; ui.draw(); center(); }), flip);
  const need = $('p', { class: 'muted', 'data-wmneed': '', hidden: '' }), all = $('div', { class: 'wmall' }, box, tabs, tools), one = $('div', { class: 'wmone' }), root = $('div', { class: 'wm' }, all, need, one);
  let from = null, moved = 0, two = null; const apart = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  box.addEventListener('pointerdown', e => { moved = 0; if (e.pointerType === 'mouse' && e.button === 0) from = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; });
  window.addEventListener('pointermove', e => { if (!from) return; moved = Math.max(moved, Math.hypot(e.clientX - from.x, e.clientY - from.y)); if (moved > 5) { box.scrollLeft = from.l + from.x - e.clientX; box.scrollTop = from.t + from.y - e.clientY; } });
  window.addEventListener('pointerup', () => { from = null; });
  box.addEventListener('click', e => { if (moved > 5) { e.preventDefault(); e.stopPropagation(); } moved = 0; }, true);
  box.addEventListener('click', e => { if (slanted() && ui.s < SMALL) { const p = nearest(e.clientX, e.clientY); if (p) { e.stopPropagation(); pick(p.id); } } }, true);   // small tiles: the nearest one is meant
  let asked = 0; box.addEventListener('scroll', () => { if (!asked) asked = requestAnimationFrame(() => { asked = 0; if (ui.on && slanted()) lookAt(); }); }, { passive: true });
  box.addEventListener('dragstart', e => e.preventDefault());
  box.addEventListener('touchstart', e => { two = e.touches.length === 2 ? { d: apart(e), s: ui.s } : null; }, { passive: true });
  box.addEventListener('touchmove', e => { if (!two || e.touches.length !== 2) return; e.preventDefault(); const r = box.getBoundingClientRect(); zoom(two.s * apart(e) / two.d, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top); }, { passive: false });
  box.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = box.getBoundingClientRect(); zoom(ui.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  return { root, all, one, flip, flat: false, rows: null, readTo: -1, pics: new Map(), names: new Map(), tiles: new Map(), levels: new Map(), spots: [], need, tabs, box, inner, s: 1, z: null, sel: '', sig: '', oneSig: '', on: false };
}
/** Zoom, with the spot at (x, y) of the box staying where it is. */
function zoom(s, x = ui.box.clientWidth / 2, y = ui.box.clientHeight / 2) {
  const n = Math.min(MAX, Math.max(slanted() ? MIN_ISO : MIN, s)), k = n / ui.s, b = ui.box.getBoundingClientRect(), c = ui.inner.firstElementChild.getBoundingClientRect(), px = c.left - b.left + ui.box.scrollLeft, py = c.top - b.top + ui.box.scrollTop, l = (ui.box.scrollLeft + x - px) * k + px - x, t = (ui.box.scrollTop + y - py) * k + py - y; size(n); ui.box.scrollLeft = l; ui.box.scrollTop = t;
}
function size(s) { ui.s = s; ui.inner.style.setProperty('--s', s); ui.box.classList.toggle('wmfar', slanted() && s < SMALL); }
function center(e = null) { const h = e || ui.inner.querySelector('.wmhere') || ui.inner.querySelector('.wmp'); if (!h) return; const a = h.getBoundingClientRect(), b = ui.box.getBoundingClientRect(); ui.box.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; ui.box.scrollTop += a.top + a.height / 2 - b.top - b.height / 2; }
const NS = 'http://www.w3.org/2000/svg', svg = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const at = v => `calc(var(--s)*${Math.round(v * 10) / 10}px)`, mid = v => PAD + TILE / 2 + v * STEP;

const slanted = () => !ui.flat;   // owner, 2026-12-31: flat is for this look only; the compass always opens the slanted one
/** The record is read when the map opens, then only what is new of it. Kept: the places, the story, who fell, and the last picture of each place. */
async function readTrail() {
  const n = ui.reads = (ui.reads || 0) + 1, more = ui.rows && newestRow() >= ui.readTo, rows = more ? await accountFrom(ui.readTo + 1) : (await account()).rows; if (n !== ui.reads) return;
  if (!more) { ui.rows = []; ui.pics = new Map(); ui.names = new Map(); ui.readTo = -1; }
  const keep = []; for (const r of rows) { if (r.k === 'frame' && r.p && r.map) ui.pics.set(r.p, r.map); else if (r.k === 'place' || r.k === 'story' || r.k === 'event' && r.e.k === 'down') keep.push(r); if (r.k === 'place' && r.p && r.name) ui.names.set(r.p, r.name); ui.readTo = Math.max(ui.readTo, r.i); }
  if (keep.length || !more) ui.rows = [...ui.rows, ...keep]; if (ui.on && (keep.length || !more)) { ui.sig = ui.oneSig = ''; ui.draw(); }
}
/* ---- where one looks ---- */
/** The middle of the view, in the layout's own numbers. */
const middle = (x, y) => { const c = ui.inner.firstElementChild.getBoundingClientRect(); return [(x - c.left) / ui.s, (y - c.top) / ui.s]; };
const midBox = () => { const b = ui.box.getBoundingClientRect(); return middle(b.left + b.width / 2, b.top + b.height / 2); };
const closest = (l, x, y, far = s => Math.hypot(s.x - x, (s.y - y) * 1.5)) => { let best = null, d = Infinity; for (const s of l) { const v = far(s); if (v < d) { d = v; best = s; } } return best; };
/** The place of the clear level under a tap. */
const nearest = (px, py) => { const [x, y] = middle(px, py), l = ui.spots.filter(s => s.p.at[2] === ui.level), s = closest(l, x, y); return s && Math.hypot(s.x - x, s.y - y) * ui.s < 60 ? s.p : null; };
const AWAY = 200;   // pixels
/** Scrolled well away from everything on the clear level, and another has a place much nearer to the middle: that one is clear from now on. */
function lookAt() {
  const [x, y] = midBox(), far = s => s ? Math.hypot(s.x - x, s.y - y) : Infinity, now = far(closest(ui.spots.filter(s => s.p.at[2] === ui.level), x, y)); if (now * ui.s < AWAY) return;
  const s = closest(ui.spots, x, y); if (s && s.p.at[2] !== ui.level && far(s) < now / 2) { ui.z = s.p.at[2]; showLevel(); }
}
/** To a level: the same spot of the land, or the nearest the party knows there. */
function toLevel(z) { const [x, y] = midBox(), d = ui.down(z) - ui.down(ui.level), s = closest(ui.spots.filter(s => s.p.at[2] === z), x, y + d); ui.z = z; showLevel(); if (s) scrollTo(s); }
function scrollTo(s) { const [x, y] = midBox(); ui.box.scrollLeft += (s.x - x) * ui.s; ui.box.scrollTop += (s.y - y) * ui.s; }
/** Which level is clear: a class on each, nothing is drawn anew. */
function showLevel() {
  ui.level = levelOf(ui.g); for (const [z, e] of ui.levels) { e.classList.toggle('wmabove', z > ui.level); e.classList.toggle('wmbelow', z < ui.level); e.classList.toggle('wmoff', Math.abs(z - ui.level) > 1); } for (const b of ui.tabs.children) b.setAttribute('aria-pressed', String(+b.dataset.level === ui.level));
}
function tabsFor(g, $, go) {
  const l = floorsOf(g.world), home = (g.world.places[g.world.here] || { at: [] }).at[2], sig = JSON.stringify([l, home]); ui.tabs.hidden = l.length < 2; ui.go = go; if (sig === ui.tabSig) return; ui.tabSig = sig;
  ui.tabs.replaceChildren(...l.map(z => $('button', { type: 'button', 'data-level': z, style: `--lv:${levelColor(z)}`, onclick: () => ui.go(z) }, floorName(z), z === home ? $('i', { class: 'wmdot', title: 'The party is on this level' }, '') : null)));
}
/** A place is picked: beside the map, and in view on it. */
function pick(id) {
  const p = ui.g.world.places[id]; if (!p) return; ui.sel = id; if (p.at[2] !== (slanted() ? ui.level : levelOf(ui.g))) ui.z = p.at[2]; ui.draw(); if (slanted()) showLevel();
  const e = ui.inner.querySelector(`[data-place="${id}"]`); if (!e) return; const a = e.getBoundingClientRect(), b = ui.box.getBoundingClientRect(); if (a.left < b.left || a.right > b.right || a.top < b.top || a.bottom > b.bottom) center(e);
}
function mark() { for (const e of ui.inner.querySelectorAll('.wmsel')) if (e.dataset.place !== ui.sel) e.classList.remove('wmsel'); const e = ui.sel && ui.inner.querySelector(`[data-place="${ui.sel}"]`); if (e) e.classList.add('wmsel'); }
/** One tile: kept from drawing to drawing, its picture painted again only when it is another. */
function tile(g, $, p, v, by, here, goal) {
  let t = ui.tiles.get(p.id); if (!t) { t = { b: $('button', { type: 'button', 'data-place': p.id, onclick: () => pick(p.id) }), cv: null, pic: null, sig: '' }; ui.tiles.set(p.id, t); }
  const story = ofStory(g, p, v), pic = here || p.enc || story || goal ? picOf(g, p) : null, n = v ? v.visits.length : 0, ways = waysText(g.world, p, by).map(e => e.text).join(', ');
  if (pic !== t.pic) { t.pic = pic; const m = pic && asMap(pic), cv = t.cv || $('canvas', { 'aria-hidden': 'true' }); t.cv = m && paint(cv, m, 240, true) ? cv : null; t.b.replaceChildren(...(t.cv ? [t.cv] : [])); }
  const cls = 'wmp wmiso' + (here ? ' wmhere' : goal ? ' wmgoal' : '') + (p.heard ? ' wmheard' : '') + (t.cv || p.heard ? '' : ' wmplain'), label = `${kindName(p)}${here ? ', the party is here' : p.heard ? ', only heard of' : ''}${n > 1 ? `, visited ${n} times` : ''}. ${ways}`, sig = cls + label; if (sig !== t.sig) { t.sig = sig; t.b.className = cls; t.b.setAttribute('aria-label', label); }
  t.named = !!t.cv || !!p.heard; return t;
}
const side = s => `M${s.x - HALF_W} ${s.y}l${HALF_W} ${HALF_H}l${HALF_W} ${-HALF_H}v${THICK}l${-HALF_W} ${HALF_H}l${-HALF_W} ${-HALF_H}z`, face = s => `M${s.x - HALF_W} ${s.y}l${HALF_W} ${-HALF_H}l${HALF_W} ${HALF_H}l${-HALF_W} ${HALF_H}z`, seg = (a, b, c, d) => `M${a} ${b}L${c} ${d}`;
/** MD-263: the world from above. Slabs are buttons laid on the slant, so a tap goes by what one sees. MD-280: a group for each level, drawn from the lowest up; a change of the party's own map paints one tile. */
function drawIso(g, $) {
  const w = g.world, goal = goalOf(g); if (ui.sig === 'iso' && ui.world === w && ui.goal === goal) { if (ui.map !== g.map) { ui.map = g.map; const p = w.places[w.here]; if (p) tile(g, $, p, ui.trail.at.get(p.id), byAt(w), true, false); } return; }
  if (ui.world !== w || !ui.rows) { if (ui.world && ui.world.w !== w.w) { ui.rows = null; ui.tiles.clear(); } readTrail(); } ui.sig = 'iso'; ui.world = w; ui.map = g.map; ui.goal = goal;
  const l = isoLayout(w), trail = ui.trail = trailOf(ui.rows || [], w), by = byAt(w), pos = new Map(l.spots.map(s => [s.p.id, s])), legs = pathOf(between(trail.stops, w), l.spots), gone = new Set(legs.map(p => p.key)), groups = new Map();
  const of = z => { let q = groups.get(z); if (!q) groups.set(z, q = { ways: '', stairs: '', stubs: '', trail: [], ghosts: '', sides: '', faces: '', tiles: [], names: [], marks: [] }); return q; };
  for (const z of l.floors.map(f => f.z).sort((a, b) => a - b)) of(z);
  for (const [a, b, kind] of l.lines) if (!gone.has([a.p.id, b.p.id].sort().join())) of(Math.min(a.p.at[2], b.p.at[2]))[kind === 'stairs' ? 'stairs' : 'ways'] += seg(a.x, a.y, b.x, b.y);
  for (const s of l.stubs) of(s.z).stubs += seg(s.x, s.y, s.x + s.dx * 56, s.y + s.dy * 56);
  for (const p of legs) { const [a, b] = p.key.split(',').map(id => pos.get(id).p.at[2]); of(Math.min(a, b)).trail.push(...strands(p).map(q => svg('line', { ...q, class: 'trail', 'data-trips': p.n, 'stroke-opacity': (.35 + .55 * p.age ** 2).toFixed(2) }))); }   // MD-271: behind the slabs, the last steps brightest
  for (const s of l.ghosts) of(s.p.at[2]).ghosts += face(s);   // MD-273
  for (const s of l.spots) {
    const { p, x, y } = s, q = of(p.at[2]), v = trail.at.get(p.id), here = p.id === w.here, t = tile(g, $, p, v, by, here, goal === p.id), marks = v ? [v.fell ? giLabel('skull', String(v.fell)) : null, v.notes ? giLabel('scroll', String(v.notes)) : null].filter(Boolean).flat() : []; q.sides += side(s); q.faces += face(s);
    t.b.style.left = `${x - TILE / 2}px`; t.b.style.top = `${y - TILE / 2}px`; q.tiles.push(t.b); const text = here ? 'Here' : t.named || goal === p.id ? kindName(p) : '';
    if (text || marks.length) q.names.push($('span', { class: 'wmin' + (p.heard ? ' wmsaid' : ''), 'aria-hidden': 'true', style: `left:${x}px;top:${y + HALF_H + THICK}px` }, goal === p.id ? gi('flag', 14) : p.heard ? '? ' : null, text || null, marks.length ? $('span', { class: 'wmmk' }, ...marks) : null));
  }
  const last = pos.get(w.here), first = trail.stops[0] && pos.get(trail.stops[0].id); if (first && first !== last) of(first.p.at[2]).marks.push(svg('circle', { cx: first.x, cy: first.y, r: 5, class: 'start' })); if (last) of(last.p.at[2]).marks.push(svg('circle', { cx: last.x, cy: last.y, r: 7, class: 'party' }));
  for (const id of ui.tiles.keys()) if (!w.places[id]) ui.tiles.delete(id);
  const box = { viewBox: `0 0 ${l.W} ${l.H}`, width: l.W, height: l.H, 'aria-hidden': 'true' }, path = (cls, d) => d ? [svg('path', { class: cls, d })] : []; ui.levels = new Map();
  const world = $('div', { class: 'wmworld', style: `width:${l.W}px;height:${l.H}px` }, ...[...groups].map(([z, q]) => {
    const under = svg('svg', box), over = svg('svg', { ...box, class: 'wmover' }); under.append(...path('way', q.ways), ...path('stairs', q.stairs), ...path('stub', q.stubs), ...q.trail, ...path('ghost', q.ghosts), ...path('slab', q.sides), ...path('rim', q.faces)); over.append(...q.marks);
    const e = $('div', { class: 'wmlevel', 'data-floor': z, style: `--lv:${levelColor(z)}` }, under, ...q.tiles, over, ...q.names); ui.levels.set(z, e); return e;
  }));
  ui.spots = l.spots; ui.down = l.down; ui.inner.style.width = at(l.W); ui.inner.style.height = at(l.H); const x = ui.box.scrollLeft, y = ui.box.scrollTop; ui.inner.replaceChildren(world); size(ui.s); ui.box.scrollLeft = x; ui.box.scrollTop = y;
  tabsFor(g, $, toLevel); showLevel(); if (ui.on && ui.y0 !== undefined) { /* places were added on the west or north side: what one looks at stays put */ const dx = l.x0 - ui.x0, dy = l.y0 - ui.y0; if (dx) ui.box.scrollLeft -= dx * ui.s; if (dy) ui.box.scrollTop -= dy * ui.s; } ui.x0 = l.x0; ui.y0 = l.y0;
}
function drawAll(g, $) {
  const iso = slanted(); ui.flip.setAttribute('aria-label', iso ? 'Show the flat map' : 'Show the map from above'); ui.flip.textContent = iso ? 'Flat map' : '3D map'; if (iso) return drawIso(g, $);
  const w = g.world, z = levelOf(g), sig = JSON.stringify([goalOf(g), w.w, w.here, z, Object.values(w.places).map(p => [p.id, p.enc.length, p.ways])]);
  if (sig === ui.sig && ui.map === g.map) return; ui.sig = sig; ui.map = g.map;
  tabsFor(g, $, f => { ui.z = f; ui.draw(); center(); }); for (const b of ui.tabs.children) b.setAttribute('aria-pressed', String(+b.dataset.level === z)); const by = byAt(w);
  const l = layout(w, z), W = PAD * 2 + TILE + (l.w - 1) * STEP, H = PAD * 2 + TILE + 40 + (l.h - 1) * STEP, lines = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }), D = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  for (const [a, b] of l.lines) lines.append(svg('line', { x1: mid(a.x), y1: mid(a.y), x2: mid(b.x), y2: mid(b.y), class: 'went' }));
  for (const s of l.stubs) { const [dx, dy] = D[s.dir], x = mid(s.x), y = mid(s.y); lines.append(svg('line', { x1: x, y1: y, x2: x + dx * (TILE / 2 + 9), y2: y + dy * (TILE / 2 + 9), class: 'stub' })); }
  const marks = l.stubs.map(s => { const [dx, dy] = D[s.dir]; return $('span', { class: 'wmq', 'aria-hidden': 'true', style: `left:${at(mid(s.x) + dx * (TILE / 2 + 12))};top:calc(${at(mid(s.y) + dy * (TILE / 2 + 12))} + ${s.dir === 's' ? 18 : 0}px)` }, '?'); });
  const tiles = l.spots.map(({ p, x, y }) => {
    const here = p.id === w.here, pic = here || p.enc ? picOf(g, p) : null, cv = $('canvas', { 'aria-hidden': 'true' }), ok = pic && paint(cv, asMap(pic), 240), stairs = p.ways.filter(e => e.dir === 'up' || e.dir === 'down').map(e => (e.dir === 'up' ? '▲' : '▼') + (e.taken ? '' : '?')).join(' ');
    return $('button', { type: 'button', class: 'wmp' + (here ? ' wmhere' : goalOf(g) === p.id ? ' wmgoal' : '') + (p.heard ? ' wmheard' : ''), 'data-place': p.id, 'aria-label': `${kindName(p)}${here ? ', the party is here' : p.heard ? ', only heard of' : ''}. ${waysText(w, p, by).map(e => e.text).join(', ')}`, style: `left:${at(PAD + x * STEP)};top:${at(PAD + y * STEP)}`, onclick: () => pick(p.id) },
      ok ? cv : p.heard ? $('span', { class: 'wmnone' }, '?') : null, stairs ? $('span', { class: 'wmst' }, stairs) : null, here || ok || p.heard ? $('span', { class: 'wmn' }, here ? 'Here' : kindName(p)) : null);
  });
  ui.inner.style.width = at(W); ui.inner.style.height = at(H); ui.inner.replaceChildren($('div', { class: 'wmflat' }, lines, ...marks, ...tiles)); size(ui.s);
}
/** MD-270: what a quick trip is, in a line: "It skips the 4 places between. About 1 chance in 3 to run into somebody on the way." */
export function tripWords(n, each) { const r = tripRisk(n, each); return `It skips the ${n} places between.${!r ? '' : r > .55 ? ` They will probably run into somebody on the way.` : ` About 1 chance in ${Math.round(1 / r)} to run into somebody on the way.`}`; }
/** MD-269: "Go here" for a place the party can walk back to, or has only heard of: the long road leads there when no way is known (MD-300); what they are told already can be taken back. */
function sendRow(g, $, p) {
  const t = ui.t; if (!t || p.id === g.world.here || !maySend(t, g)) return null; const on = goalOf(g) === p.id, way = on ? null : wayTo(t, p.id), far = way && isTrip(g, way.hops), send = (more, cls, mark, text) => $('button', { type: 'button', class: cls, [mark]: '', onclick: () => { if (order(t, t.view().game, { k: 'place', id: p.id, ...more })) homeSheets(); } }, gi('flag', 18), text); if (!on && !way && !p.heard) return $('p', { class: 'muted', 'data-nosend': '' }, 'The party knows no way there from here.');
  return $('div', { class: 'wmsend' }, on ? $('p', {}, 'The party is on its way here.') : null, on ? $('button', { type: 'button', 'data-sendoff': '', onclick: () => order(t, t.view().game, { k: 'off', what: 'place' }) }, 'Take the order back') : send({}, 'primary', 'data-send', far ? ' Travel here' : ' Go here'), far ? $('p', { class: 'muted', 'data-trip': '' }, tripWords(way.hops.length - 1, tripOdds(g))) : null, far ? send({ walk: true }, '', 'data-sendwalk', ' Walk, place by place') : null);
}
const goalOf = g => ((g.orders || {}).place || {}).id || '';
function drawOne(g, $, id) {
  const w = g.world, p = w.places[id], here = p.id === w.here, send = sendRow(g, $, p), sig = JSON.stringify([p, here, Object.keys(w.places).length, ui.readTo, send && send.textContent]); if (sig === ui.oneSig && (!here || ui.oneMap === g.map)) return; if (ui.oneId !== id) ui.one.scrollTop = 0; ui.oneId = id; ui.oneSig = sig; ui.oneMap = g.map;
  const pic = picOf(g, p), cv = $('canvas', { role: 'img', 'aria-label': `${kindName(p)}, as far as the party has seen it` }), ok = pic && paint(cv, asMap(pic)), visits = (trailOf(ui.rows || [], w).at.get(p.id) || { visits: [] }).visits, name = p.heard ? cap(p.name) : p.name || ui.names.get(p.id) || kindName(p);
  ui.one.replaceChildren(...[$('div', { class: 'wmhead' }, $('h3', {}, name), $('button', { type: 'button', 'data-wmback': '', 'aria-label': 'Close: the whole world map', onclick: () => { ui.sel = ''; ui.draw(); } }, '✕')), $('p', { class: 'muted wmwhere', style: `--lv:${levelColor(p.at[2])}` }, `${floorName(p.at[2])} level`), here ? $('p', { class: 'muted' }, 'The party is here.') : send, ok ? cv : $('p', { class: 'muted' }, p.heard ? 'The party has only heard of it. Nobody knows the way, but they know roughly where it lies.' : 'It is too long ago: nobody remembers what it looked like.'),
    $('div', { class: 'wmways' }, ...waysText(w, p).map(e => e.to ? $('button', { type: 'button', 'data-way': e.dir, onclick: () => pick(e.to) }, `${e.text} ›`) : $('p', { 'data-way': e.dir }, e.text))),
    ...(visits.length ? [$('div', { class: 'wmways', 'data-visits': '' }, $('h3', {}, 'In the story'), ...visits.map((v, i) => $('button', { type: 'button', 'data-visit': v.i, onclick: () => openSheet('log', '#' + v.i) }, `${v.c === undefined ? `Visit ${i + 1}` : momentOf(v.c).replace(/^d/, 'D')} ›`)))] : [])].filter(Boolean));
}
/** MD-108, MD-110: the nearest shop that had healing potions, and torches where they are counted, on the device that keeps the world: "Torches: Marta in the Market, 2 places away." */
export function shopLine(t, g) {
  return [...(fuelCounts(g) ? [['Torches', 'Torch']] : []), ['Healing potions', 'Potion of healing']].map(([say, name]) => [say, shopFor(t, name)]).filter(([, s]) => s).map(([say, s]) => `${say}: ${s.who} in ${s.name}, ${s.path.length} place${s.path.length === 1 ? '' : 's'} away.`).join(' ');
}
/** The sheet's body. `open`: it is on screen now. `wide`: there is a column beside the map; the world then takes the map's place and the column tells of the picked place, else of the one they are in. */
export function worldSheet({ t, g, $, open, wide = false }) {
  if (!open || !g.world || !Object.keys(g.world.places).length) { if (ui && ui.on) { ui.on = ui.flat = false; ui.sel = ui.sig = ui.oneSig = ''; ui.z = ui.rows = ui.world = null; ui.y0 = undefined; ui.pics = new Map(); } return open ? [$('p', { class: 'muted wmempty' }, 'No journey yet: roll a scene, and the places the party comes to are drawn here.')] : []; }
  if (!ui) ui = build($); ui.draw = () => { const G = ui.g; if (ui.sel && !G.world.places[ui.sel]) ui.sel = ''; const id = ui.sel || (ui.wide && G.world.here) || ''; ui.root.classList.toggle('wmpicked', !!ui.sel); ui.one.hidden = !id; ui.need.hidden = !ui.need.textContent || !!ui.sel; drawAll(G, $); mark(); if (id) drawOne(G, $, id); };
  ui.g = g; ui.t = t; ui.wide = wide; const need = t ? shopLine(t, g) : ''; if (ui.need.textContent !== need) ui.need.textContent = need; ui.draw();
  if (!ui.on) { ui.on = true; size(1); requestAnimationFrame(() => center()); } return [ui.root];
}
export const hasWorld = g => !!g.world && Object.keys(g.world.places).length > 0;

export const WORLD_CSS = `
#tabledrawer .hsheet.world{height:calc(100% - 46px);max-height:none}#tabledrawer .hsheet.world .sbody{display:flex;flex-direction:column;overflow:hidden;padding:0}#tabledrawer .sbody>[data-sheet=world]:not([hidden]){flex:1;min-height:0}#tabledrawer .wmempty{padding:0 12px}
#tabledrawer .wm{height:100%;display:flex;flex-direction:column}#tabledrawer .wmall{flex:1;min-height:150px;position:relative;background:#0b0c0f}#tabledrawer .wm [data-wmneed]{margin:0;padding:8px 12px}#tabledrawer .wmone{flex:none;max-height:48%;overflow-y:auto;overscroll-behavior:contain;padding:4px 12px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--gt-line)}
#tabledrawer .wmbox{position:absolute;inset:0;container-type:size;contain:strict;overflow:auto;touch-action:pan-x pan-y;overscroll-behavior:contain;cursor:grab}
#tabledrawer .wminner{--s:1;box-sizing:content-box;padding:46cqh 46cqw}#tabledrawer .wmflat{position:relative;width:100%;height:100%}#tabledrawer .wmflat svg{position:absolute;inset:0;width:100%;height:100%}#tabledrawer .wmworld{position:relative;transform:scale(var(--s));transform-origin:0 0}
#tabledrawer .wmlevel{position:absolute;inset:0;pointer-events:none}#tabledrawer .wmlevel>svg{position:absolute;left:0;top:0}#tabledrawer .wmlevel .wmp{pointer-events:auto}#tabledrawer .wmbelow{opacity:.38}#tabledrawer .wmabove{opacity:.3}#tabledrawer .wmabove>:not(svg),#tabledrawer .wmabove svg>:not(.rim){visibility:hidden}#tabledrawer .wmbelow.wmoff{opacity:.15}#tabledrawer .wmabove.wmoff{display:none}#tabledrawer .wmbelow .wmin,#tabledrawer .wmfar .wmin{display:none}
#tabledrawer .wminner line{stroke:#c8963c;stroke-width:5;stroke-linecap:round}#tabledrawer .wminner line.stub{stroke:#8b93a5;stroke-width:3;stroke-dasharray:4 6}
#tabledrawer .home .wmp{position:absolute;width:calc(var(--s)*${TILE}px);height:calc(var(--s)*${TILE}px);min-width:0;min-height:0;padding:3px;border:2px solid #59617a;border-radius:8px;background:#14161c;color:#e8eaf0}
#tabledrawer .home .wmp.wmhere{border-color:#ffd166;box-shadow:0 0 0 3px #ffd16655}#tabledrawer .wmp canvas{display:block;width:100%;height:100%}#tabledrawer .wmnone{font-size:20px}
#tabledrawer .wmn{position:absolute;left:50%;top:100%;transform:translateX(-50%);width:max-content;max-width:calc(var(--s)*${STEP}px - 4px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;line-height:20px;background:#0b0c0fcc;border-radius:4px;padding:0 3px}#tabledrawer .wmhere .wmn{color:#ffd166;font-weight:700}
#tabledrawer .home .wm .wmbox .wmp.wmiso{width:${TILE}px;height:${TILE}px;transform:matrix(${A},${B},-${A},${B},0,0);border-radius:4px;border-color:var(--lv)}#tabledrawer .home .wm .wmbox .wmp.wmplain{background:color-mix(in srgb,var(--lv) 34%,#14161c)}#tabledrawer .home .wm .wmbox .wmp.wmsel{border-color:#fff;box-shadow:0 0 0 3px #fff8}#tabledrawer .home .wm .wmbox .wmp.wmhere.wmiso{border-color:#ffd166}
#tabledrawer .wminner .wmover{pointer-events:none}#tabledrawer .wmlevel>svg path{fill:none;stroke-linecap:round}#tabledrawer .wmlevel .way,#tabledrawer .wmlevel .stairs{stroke:#59617a;stroke-width:4}#tabledrawer .wmlevel .stairs{stroke-dasharray:3 7}#tabledrawer .wmlevel .stub{stroke:#8b93a5;stroke-width:3;stroke-dasharray:4 6}#tabledrawer .wminner line.trail{stroke:#ffb52e;stroke-width:2.5}#tabledrawer .wmlevel>svg .slab{fill:color-mix(in srgb,var(--lv) 42%,#0b0c0f);stroke:color-mix(in srgb,var(--lv) 60%,#0b0c0f)}#tabledrawer .wmlevel .rim{stroke:var(--lv);stroke-width:2}#tabledrawer .wmlevel>svg .ghost{fill:#14161c;stroke:#59617a;stroke-width:1.5;stroke-dasharray:4 5}#tabledrawer .wminner .start{fill:#0b0c0f;stroke:#ffb52e;stroke-width:3}#tabledrawer .wminner .party{fill:#ffd166;stroke:#0b0c0f;stroke-width:2.5}
#tabledrawer .wmin{position:absolute;transform:translate(-50%,-4px) scale(calc(1/var(--s)));transform-origin:50% 0;width:max-content;max-width:calc(var(--s)*100px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;line-height:18px;text-align:center;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none}#tabledrawer .wmin.wmsaid{white-space:normal;width:max-content;max-width:calc(var(--s)*150px)}#tabledrawer .wmmk{margin-left:4px;color:#ffd166}#tabledrawer .wmin .gi{position:static;width:14px;height:14px;vertical-align:-2px;margin-right:2px}
#tabledrawer .home .wm .wmbox .wmp.wmgoal{border-color:#7ee0a1;border-style:dashed}#tabledrawer .home .wm .wmbox .wmp.wmheard{border-style:dashed;background:#1b1e27}#tabledrawer .home .wmsend{margin:8px 0}#tabledrawer .home .wmsend button{width:100%}#tabledrawer .wmsend button+p{margin:6px 0}#tabledrawer .wmsend p{margin:0 0 6px}
#tabledrawer .wmst{position:absolute;right:0;top:0;font-size:14px;line-height:18px;background:#0b0c0fcc;border-radius:4px;padding:0 3px}#tabledrawer .wmq{position:absolute;transform:translate(-50%,-50%);font-size:16px;font-weight:700;color:#e8eaf0;background:#0b0c0f;border-radius:50%;width:20px;line-height:20px;text-align:center;pointer-events:none}
#tabledrawer .home .wm button{min-height:44px;min-width:44px}#tabledrawer .home .wm .wmbox .wmp{min-height:0;min-width:0}#tabledrawer .wmtabs{position:absolute;left:8px;top:8px;max-height:calc(100% - 68px);overflow-y:auto;display:flex;flex-direction:column;gap:4px;z-index:1}#tabledrawer .home .wm .wmtabs button{flex:none;min-width:88px;padding:0 8px 0 10px;text-align:left;font-size:14px;border-left:8px solid var(--lv);background:#1d2026e6}#tabledrawer .home .wm .wmtabs [aria-pressed=true]{background:#3a4256;border-color:var(--lv);font-weight:700}#tabledrawer .wmdot{display:inline-block;width:10px;height:10px;margin-left:6px;border-radius:50%;background:#ffd166}#tabledrawer .wmtools{position:absolute;right:8px;bottom:8px;margin:0;display:flex;gap:6px;z-index:1}#tabledrawer .home .wm .wmtools button{background:#1d2026e6}
#tabledrawer .wmhead{display:flex;align-items:center;gap:8px;position:sticky;top:-4px;background:var(--gt-card);z-index:1}#tabledrawer .wmhead h3{flex:1;min-width:0;margin:0}#tabledrawer .home .wm .wmhead button{flex:none;width:44px;height:44px;padding:0;border:0;background:none;font-size:20px}#tabledrawer .home .wm:not(.wmpicked) .wmhead button{display:none}#tabledrawer .wmwhere{margin:0 0 6px;padding-left:8px;border-left:8px solid var(--lv)}
#tabledrawer .wmone canvas{display:block;width:min(100%,46vh);margin:8px auto;background:#0b0c0f;border-radius:8px}#tabledrawer .home .wmways button{display:block;width:100%;text-align:left;margin-top:6px}#tabledrawer .wmways p{margin:6px 0 0;padding:10px}
#tabledrawer .home .hworld{position:absolute;right:8px;bottom:8px;width:44px;height:44px;padding:0;font-size:20px;border-radius:50%;background:#1d2026e6;z-index:1}
@container (min-width:760px){#tabledrawer .hsheet.world{height:auto}#tabledrawer .wmall{position:absolute;top:0;bottom:0;right:100%;width:calc(100cqw - 100%);height:auto}#tabledrawer .wmone{flex:1;max-height:none;border-top:0}}
`;
