/* MD-30: the world map. Everybody can open it (a button on the map, the menu); it draws g.world and nothing else, with the place the party is in as the map on the table shows it now.
   One root element for as long as the page lives: a redraw of the table never moves it under a finger. */
import { fuelCounts } from './lamps.js';
import { loadWorld, hereIn, nameKnown, shopFor, wayTo, isTrip, tripOdds } from './journey.js';
import { loadLocal } from '../map/mappane.js';
import { COLORS } from '../map/tiles.js';
import { publicPlace, stepFrom, tripRisk } from '../map/world.js';
import { DIR_WORDS, OPPOSITE } from '../map/entries.js';
import { decode, kindAt } from '../map/grid.js';
import { PLACES } from '../map/scenetables.js';
import { isoLayout, trailOf, pathOf, strands, between, HALF_W, HALF_H, THICK, A, B } from '../map/isoworld.js';   // MD-263
import { account, newestRow } from './chronicle.js';
import { momentOf } from './clock.js';
import { openSheet, homeSheets } from './sheets.js';
import { order, maySend } from './orderspane.js';   // MD-269
import { gi, giLabel } from '../art/icons.js';

/* ---- the DM's device: tell the table what it knows of the place it is in ---- */
let told = {};
/** After every change of the map: the party's place, and ways that have come into sight. */
export function tickWorld(t, g) {
  if (!g.map || (told.t === t && told.map === g.map && told.world === g.world)) return;
  const w = loadWorld(t); if (!w.key) return;   // no world on this device: the DM role came from elsewhere, or the map was built by hand
  const n = hereIn(w, loadLocal(t)), pub = g.world && g.world.w === w.key ? g.world : null;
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
export function waysText(world, p) {
  const by = new Map(Object.values(world.places).map(x => [x.at.join(), x]));
  return p.ways.map(e => { const to = by.get(stepFrom(p.at, e.dir).join()), went = to && (e.taken || to.ways.some(x => x.dir === OPPOSITE[e.dir] && x.taken)), side = DIR_WORDS[e.dir][0].toUpperCase() + DIR_WORDS[e.dir].slice(1); return { dir: e.dir, text: `${side}: ${went ? kindName(to) : 'nobody has gone this way'}`, to: went ? to.id : '' }; });
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const kindName = p => p.heard ? p.name : (PLACES.find(x => x.id === p.place) || {}).name || p.name || 'A place';

/* ---- the picture ---- */
const STEP = 112, TILE = 80, PAD = 24, MIN = 0.6, MAX = 2.4;
let ui = null;
function paint(cv, m) {   // only what was seen, cut to it
  let a = m.w, b = m.h, c = -1, d = -1; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (kindAt(m, x, y) !== 'u') { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  if (c < 0) return false; const n = Math.max(c - a, d - b) + 1, C = Math.max(4, Math.floor(480 / n)), ox = (n - (c - a + 1)) / 2, oy = (n - (d - b + 1)) / 2; cv.width = cv.height = n * C; const x = cv.getContext('2d');
  for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) { const k = kindAt(m, i, j); if (k === 'u') continue; x.fillStyle = k === 's' ? '#4a5162' : COLORS[k] || '#222'; x.fillRect((i - a + ox) * C, (j - b + oy) * C, C, C); }
  return true;
}
const mapOf = (g, p) => p.id === g.world.here && g.map ? g.map : p.enc ? decode(p.enc) : null;
function build($) {
  const tabs = $('div', { class: 'row wmtabs', role: 'group', 'aria-label': 'Floors' }), box = $('div', { class: 'wmbox', tabindex: '0', role: 'group', 'aria-label': 'World map: drag to look around, pinch or use the buttons to zoom' }), inner = $('div', { class: 'wminner' }); box.append(inner);
  const btn = (label, name, fn) => $('button', { type: 'button', 'aria-label': name, onclick: fn }, label);
  const flip = $('button', { type: 'button', 'data-worldview': '', onclick: () => { ui.flat = !ui.flat; ui.sig = ''; ui.draw(); center(); } });
  const tools = $('div', { class: 'row wmtools' }, btn('−', 'Zoom out', () => zoom(ui.s / 1.3)), btn('+', 'Zoom in', () => zoom(ui.s * 1.3)), btn('Here', 'Show where the party is', () => { ui.z = null; ui.sig = ''; ui.draw(); center(); }), flip);
  const need = $('p', { class: 'muted', 'data-wmneed': '', hidden: '' }), all = $('div', { class: 'wmall' }, tabs, box, tools, need), one = $('div', { class: 'wmone' }), root = $('div', { class: 'wm' }, all, one);
  let from = null, moved = 0, two = null; const apart = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  box.addEventListener('pointerdown', e => { moved = 0; if (e.pointerType === 'mouse' && e.button === 0) from = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; });
  window.addEventListener('pointermove', e => { if (!from) return; moved = Math.max(moved, Math.hypot(e.clientX - from.x, e.clientY - from.y)); if (moved > 5) { box.scrollLeft = from.l + from.x - e.clientX; box.scrollTop = from.t + from.y - e.clientY; } });
  window.addEventListener('pointerup', () => { from = null; });
  box.addEventListener('click', e => { if (moved > 5) { e.preventDefault(); e.stopPropagation(); } moved = 0; }, true);
  box.addEventListener('dragstart', e => e.preventDefault());
  box.addEventListener('touchstart', e => { two = e.touches.length === 2 ? { d: apart(e), s: ui.s } : null; }, { passive: true });
  box.addEventListener('touchmove', e => { if (!two || e.touches.length !== 2) return; e.preventDefault(); const r = box.getBoundingClientRect(); zoom(two.s * apart(e) / two.d, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top); }, { passive: false });
  box.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = box.getBoundingClientRect(); zoom(ui.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  return { root, all, one, flip, flat: false, rows: null, readTo: -1, need, tabs, box, inner, s: 1, z: null, sel: '', sig: '', oneSig: '', on: false };
}
/** Zoom, with the spot at (x, y) of the box staying where it is. */
function zoom(s, x = ui.box.clientWidth / 2, y = ui.box.clientHeight / 2) {
  const n = Math.min(MAX, Math.max(slanted() ? .8 : MIN, s)), k = n / ui.s, l = (ui.box.scrollLeft + x) * k - x, t = (ui.box.scrollTop + y) * k - y; ui.s = n; ui.inner.style.setProperty('--s', n); ui.box.scrollLeft = l; ui.box.scrollTop = t;
}
function center() { const h = ui.inner.querySelector('.wmhere') || ui.inner.querySelector('.wmp'); if (!h) return; const a = h.getBoundingClientRect(), b = ui.box.getBoundingClientRect(); ui.box.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; ui.box.scrollTop += a.top + a.height / 2 - b.top - b.height / 2; }
const NS = 'http://www.w3.org/2000/svg', svg = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const at = v => `calc(var(--s)*${Math.round(v * 10) / 10}px)`, mid = v => PAD + TILE / 2 + v * STEP;

const slanted = () => !ui.flat;   // owner, 2026-12-31: flat is for this look only; the compass always opens the slanted one
/** The record is read when the map opens and when it has grown by a place. */
async function readTrail() { const n = ui.reads = (ui.reads || 0) + 1, r = await account(); if (n !== ui.reads) return; ui.rows = r.rows; ui.readTo = newestRow(); if (ui.on) { ui.sig = ui.oneSig = ''; ui.draw(); } }
/** MD-263: the world from above. Slabs are buttons laid on the slant, so a tap goes by what one sees. */
function drawIso(g, $) {
  const w = g.world, sig = JSON.stringify(['iso', goalOf(g), w.w, w.here, Object.values(w.places).map(p => [p.id, p.enc.length, p.ways])]); if (sig === ui.sig && ui.map === g.map) return; if (sig !== ui.trailSig) { ui.trailSig = sig; readTrail(); } ui.sig = sig; ui.map = g.map; ui.tabs.hidden = true;
  const l = isoLayout(w), trail = trailOf(ui.rows || [], w), lines = svg('svg', { viewBox: `0 0 ${l.W} ${l.H}`, 'aria-hidden': 'true' }), over = svg('svg', { viewBox: `0 0 ${l.W} ${l.H}`, 'aria-hidden': 'true', class: 'wmover' });
  const legs = pathOf(between(trail.stops, w), l.spots), gone = new Set(legs.map(p => p.key)); for (const [a, b, kind] of l.lines) if (!gone.has([a.p.id, b.p.id].sort().join())) lines.append(svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: kind }));
  for (const s of l.stubs) lines.append(svg('line', { x1: s.x, y1: s.y, x2: s.x + s.dx * 56, y2: s.y + s.dy * 56, class: 'stub' }));
  const slabs = l.spots.map(s => svg('path', { d: `M${s.x - HALF_W} ${s.y}l${HALF_W} ${HALF_H}l${HALF_W} ${-HALF_H}v${THICK}l${-HALF_W} ${HALF_H}l${-HALF_W} ${-HALF_H}z`, class: 'slab' }));
  for (const p of legs) lines.append(...strands(p).map(q => svg('line', { ...q, class: 'trail', 'data-trips': p.n, 'stroke-opacity': (.35 + .55 * p.age ** 2).toFixed(2) })));   // MD-271: behind the slabs, the last steps brightest
  lines.append(...l.ghosts.map(s => svg('path', { d: `M${s.x - HALF_W} ${s.y}l${HALF_W} ${-HALF_H}l${HALF_W} ${HALF_H}l${-HALF_W} ${HALF_H}z`, class: 'ghost' })), ...slabs);   // MD-273
  const last = l.spots.find(s => s.p.id === w.here), first = trail.stops[0] && l.spots.find(s => s.p.id === trail.stops[0].id); if (first && first !== last) over.append(svg('circle', { cx: first.x, cy: first.y, r: 5, class: 'start' })); if (last) over.append(svg('circle', { cx: last.x, cy: last.y, r: 7, class: 'party' }));
  const tiles = l.spots.map(({ p, x, y }) => {
    const here = p.id === w.here, m = mapOf(g, p), cv = $('canvas', { 'aria-hidden': 'true' }), ok = m && paint(cv, m), v = trail.at.get(p.id), n = v ? v.visits.length : 0;
    return $('button', { type: 'button', class: 'wmp wmiso' + (here ? ' wmhere' : goalOf(g) === p.id ? ' wmgoal' : '') + (p.heard ? ' wmheard' : ''), 'data-place': p.id, 'aria-label': `${kindName(p)}${here ? ', the party is here' : p.heard ? ', only heard of' : ''}${n > 1 ? `, visited ${n} times` : ''}. ${waysText(w, p).map(e => e.text).join(', ')}`, style: `left:${at(x - TILE / 2)};top:${at(y - TILE / 2)}`, onclick: () => { ui.sel = p.id; ui.draw(); } }, ok ? cv : null);
  }), names = l.spots.map(({ p, x, y }) => {
    const v = trail.at.get(p.id), marks = v ? [v.fell ? giLabel('skull', String(v.fell)) : null, v.notes ? giLabel('scroll', String(v.notes)) : null].filter(Boolean).flat() : [];
    return $('span', { class: 'wmin' + (p.heard ? ' wmsaid' : ''), 'aria-hidden': 'true', style: `left:${at(x)};top:${at(y + HALF_H + THICK)}` }, p.id === w.here ? 'Here' : goalOf(g) === p.id ? gi('flag', 14) : p.heard ? '? ' : null, p.id === w.here ? null : kindName(p), marks.length ? $('span', { class: 'wmmk' }, ...marks) : null);
  }), floors = l.floors.length > 1 ? l.floors.map(f => $('span', { class: 'wmfl', style: `left:${at(f.x)};top:${at(f.y)}` }, floorName(f.z))) : [];
  ui.inner.style.setProperty('--s', ui.s); ui.inner.style.width = at(l.W); ui.inner.style.height = at(l.H); ui.inner.replaceChildren(lines, ...tiles, over, ...names, ...floors);
}
function drawAll(g, $) {
  const iso = slanted(); ui.flip.textContent = iso ? 'Flat map' : '3D map'; if (iso) return drawIso(g, $);
  const w = g.world, floors = floorsOf(w), home = w.places[w.here], z = ui.z !== null && floors.includes(ui.z) ? ui.z : home ? home.at[2] : floors.includes(0) ? 0 : floors[0], sig = JSON.stringify([goalOf(g), w.w, w.here, z, Object.values(w.places).map(p => [p.id, p.enc.length, p.ways])]);
  if (sig === ui.sig && ui.map === g.map) return; ui.sig = sig; ui.map = g.map;
  ui.tabs.hidden = floors.length < 2; ui.tabs.replaceChildren(...floors.map(f => $('button', { type: 'button', 'aria-pressed': String(f === z), onclick: () => { ui.z = f; ui.draw(); center(); } }, floorName(f) + (home && home.at[2] === f && floors.length > 1 ? ' •' : ''))));
  const l = layout(w, z), W = PAD * 2 + TILE + (l.w - 1) * STEP, H = PAD * 2 + TILE + 40 + (l.h - 1) * STEP, lines = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }), D = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  for (const [a, b] of l.lines) lines.append(svg('line', { x1: mid(a.x), y1: mid(a.y), x2: mid(b.x), y2: mid(b.y), class: 'went' }));
  for (const s of l.stubs) { const [dx, dy] = D[s.dir], x = mid(s.x), y = mid(s.y); lines.append(svg('line', { x1: x, y1: y, x2: x + dx * (TILE / 2 + 9), y2: y + dy * (TILE / 2 + 9), class: 'stub' })); }
  const marks = l.stubs.map(s => { const [dx, dy] = D[s.dir]; return $('span', { class: 'wmq', 'aria-hidden': 'true', style: `left:${at(mid(s.x) + dx * (TILE / 2 + 12))};top:calc(${at(mid(s.y) + dy * (TILE / 2 + 12))} + ${s.dir === 's' ? 18 : 0}px)` }, '?'); });
  const tiles = l.spots.map(({ p, x, y }) => {
    const here = p.id === w.here, m = mapOf(g, p), cv = $('canvas', { 'aria-hidden': 'true' }), ok = m && paint(cv, m), stairs = p.ways.filter(e => e.dir === 'up' || e.dir === 'down').map(e => (e.dir === 'up' ? '▲' : '▼') + (e.taken ? '' : '?')).join(' ');
    return $('button', { type: 'button', class: 'wmp' + (here ? ' wmhere' : goalOf(g) === p.id ? ' wmgoal' : '') + (p.heard ? ' wmheard' : ''), 'data-place': p.id, 'aria-label': `${kindName(p)}${here ? ', the party is here' : p.heard ? ', only heard of' : ''}. ${waysText(w, p).map(e => e.text).join(', ')}`, style: `left:${at(PAD + x * STEP)};top:${at(PAD + y * STEP)}`, onclick: () => { ui.sel = p.id; ui.draw(); } },
      ok ? cv : $('span', { class: 'wmnone' }, p.heard ? '?' : '…'), stairs ? $('span', { class: 'wmst' }, stairs) : null, $('span', { class: 'wmn' }, here ? 'Here' : kindName(p)));
  });
  ui.inner.style.setProperty('--s', ui.s); ui.inner.style.width = at(W); ui.inner.style.height = at(H); ui.inner.replaceChildren(lines, ...marks, ...tiles);
}
/** MD-270: what a quick trip is, in a line: "It skips the 4 places between. About 1 chance in 3 to run into somebody on the way." */
export function tripWords(n, each) { const r = tripRisk(n, each); return `It skips the ${n} places between.${!r ? '' : r > .55 ? ` They will probably run into somebody on the way.` : ` About 1 chance in ${Math.round(1 / r)} to run into somebody on the way.`}`; }
/** MD-269: "Go here" for a place the party can walk back to; what they are told already can be taken back. */
function sendRow(g, $, p) {
  const t = ui.t; if (!t || p.id === g.world.here || !maySend(t, g)) return null; const on = goalOf(g) === p.id, way = on ? null : wayTo(t, p.id), far = way && isTrip(g, way.hops), send = (more, cls, mark, text) => $('button', { type: 'button', class: cls, [mark]: '', onclick: () => { if (order(t, t.view().game, { k: 'place', id: p.id, ...more })) homeSheets(); } }, gi('flag', 18), text); if (!on && !way) return $('p', { class: 'muted', 'data-nosend': '' }, 'The party knows no way there from here.');
  return $('div', { class: 'wmsend' }, on ? $('p', {}, 'The party is on its way here.') : null, on ? $('button', { type: 'button', 'data-sendoff': '', onclick: () => order(t, t.view().game, { k: 'off', what: 'place' }) }, 'Take the order back') : send({}, 'primary', 'data-send', far ? ' Travel here' : ' Go here'), far ? $('p', { class: 'muted', 'data-trip': '' }, tripWords(way.hops.length - 1, tripOdds(g))) : null, far ? send({ walk: true }, '', 'data-sendwalk', ' Walk, place by place') : null);
}
const goalOf = g => ((g.orders || {}).place || {}).id || '';
function drawOne(g, $) {
  const w = g.world, p = w.places[ui.sel], here = p.id === w.here, send = sendRow(g, $, p), sig = JSON.stringify([p, here, w.places, ui.readTo, send && send.textContent]); if (sig === ui.oneSig && (!here || ui.oneMap === g.map)) return; ui.oneSig = sig; ui.oneMap = g.map;
  const m = mapOf(g, p), cv = $('canvas', { role: 'img', 'aria-label': `${kindName(p)}, as far as the party has seen it` }), ok = m && paint(cv, m), go = id => { ui.sel = id; ui.draw(); };
  ui.one.replaceChildren(...[$('button', { type: 'button', 'data-wmback': '', onclick: () => { ui.z = p.at[2]; ui.sel = ''; ui.draw(); } }, '‹ World map'), $('h3', {}, p.heard ? cap(p.name) : p.name || kindName(p)), here ? $('p', { class: 'muted' }, 'The party is here.') : send, ok ? cv : $('p', { class: 'muted' }, p.heard ? 'The party has only heard of it. Nobody knows the way, but they know roughly where it lies.' : 'It is too long ago: nobody remembers what it looked like.'),
    $('div', { class: 'wmways' }, ...waysText(w, p).map(e => e.to ? $('button', { type: 'button', 'data-way': e.dir, onclick: () => go(e.to) }, `${e.text} ›`) : $('p', { 'data-way': e.dir }, e.text))),
    ...((trailOf(ui.rows || [], w).at.get(p.id) || { visits: [] }).visits.length ? [$('div', { class: 'wmways', 'data-visits': '' }, $('h3', {}, 'In the story'), ...trailOf(ui.rows, w).at.get(p.id).visits.map((v, i) => $('button', { type: 'button', 'data-visit': v.i, onclick: () => openSheet('log', '#' + v.i) }, `${v.c === undefined ? `Visit ${i + 1}` : momentOf(v.c).replace(/^d/, 'D')} ›`)))] : [])].filter(Boolean));
}
/** MD-108, MD-110: the nearest shop that had healing potions, and torches where they are counted, on the device that keeps the world: "Torches: Marta in the Market, 2 places away." */
export function shopLine(t, g) {
  return [...(fuelCounts(g) ? [['Torches', 'Torch']] : []), ['Healing potions', 'Potion of healing']].map(([say, name]) => [say, shopFor(t, name)]).filter(([, s]) => s).map(([say, s]) => `${say}: ${s.who} in ${s.name}, ${s.path.length} place${s.path.length === 1 ? '' : 's'} away.`).join(' ');
}
/** The sheet's body. `open`: it is on screen now. */
export function worldSheet({ t, g, $, open }) {
  if (!open || !g.world || !Object.keys(g.world.places).length) { if (ui) { ui.on = ui.flat = false; ui.sel = ''; ui.z = null; ui.sig = ui.trailSig = ''; } return open ? [$('p', { class: 'muted' }, 'No journey yet: roll a scene, and the places the party comes to are drawn here.')] : []; }
  if (!ui) ui = build($); ui.draw = () => { const G = ui.g; if (ui.sel && !G.world.places[ui.sel]) ui.sel = ''; ui.all.hidden = !!ui.sel; ui.one.hidden = !ui.sel; if (ui.sel) drawOne(G, $); else drawAll(G, $); }; ui.g = g; ui.t = t; ui.draw(); const need = t ? shopLine(t, g) : ''; if (ui.need.textContent !== need) { ui.need.textContent = need; ui.need.hidden = !need; }
  if (!ui.on) { ui.on = true; requestAnimationFrame(center); } return [ui.root];
}
export const hasWorld = g => !!g.world && Object.keys(g.world.places).length > 0;

export const WORLD_CSS = `
#tabledrawer .wmbox{height:min(58vh,560px);overflow:auto;touch-action:pan-x pan-y;overscroll-behavior:contain;background:#0b0c0f;border:1px solid var(--gt-line);border-radius:10px;cursor:grab;display:flex}
#tabledrawer .wminner{--s:1;position:relative;flex:none;margin:auto}#tabledrawer .wminner svg{position:absolute;inset:0;width:100%;height:100%}#tabledrawer .wminner line{stroke:#c8963c;stroke-width:5;stroke-linecap:round}#tabledrawer .wminner line.stub{stroke:#8b93a5;stroke-width:3;stroke-dasharray:4 6}
#tabledrawer .home .wmp{position:absolute;width:calc(var(--s)*${TILE}px);height:calc(var(--s)*${TILE}px);min-width:0;min-height:0;padding:3px;border:2px solid #59617a;border-radius:8px;background:#14161c;color:#e8eaf0}
#tabledrawer .home .wmp.wmhere{border-color:#ffd166;box-shadow:0 0 0 3px #ffd16655}#tabledrawer .wmp canvas{display:block;width:100%;height:100%}#tabledrawer .wmnone{font-size:20px}
#tabledrawer .wmn{position:absolute;left:50%;top:100%;transform:translateX(-50%);width:max-content;max-width:calc(var(--s)*${STEP}px - 4px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;line-height:20px;background:#0b0c0fcc;border-radius:4px;padding:0 3px}#tabledrawer .wmhere .wmn{color:#ffd166;font-weight:700}
#tabledrawer .home .wm .wmbox .wmp.wmiso{transform:matrix(${A},${B},-${A},${B},0,0);border-radius:4px;border-color:#6b7490}#tabledrawer .home .wm .wmbox .wmp.wmhere.wmiso{border-color:#ffd166}
#tabledrawer .wmiso canvas{filter:brightness(1.5)}#tabledrawer .wminner .wmover{pointer-events:none}#tabledrawer .wminner line.way,#tabledrawer .wminner line.stairs{stroke:#59617a;stroke-width:4}#tabledrawer .wminner line.stairs{stroke-dasharray:3 7}#tabledrawer .wminner line.trail{stroke:#ffb52e;stroke-width:2.5}#tabledrawer .wminner .slab{fill:#2b3140;stroke:#3a4256}#tabledrawer .wminner .ghost{fill:#14161c;stroke:#59617a;stroke-width:1.5;stroke-dasharray:4 5}#tabledrawer .wminner .start{fill:#0b0c0f;stroke:#ffb52e;stroke-width:3}#tabledrawer .wminner .party{fill:#ffd166;stroke:#0b0c0f;stroke-width:2.5}
#tabledrawer .wmin{position:absolute;transform:translate(-50%,-4px);max-width:calc(var(--s)*100px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;line-height:18px;text-align:center;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none}#tabledrawer .wmin.wmsaid{white-space:normal;width:max-content;max-width:calc(var(--s)*150px)}#tabledrawer .wmmk{margin-left:4px;color:#ffd166}#tabledrawer .wmin .gi{position:static;width:14px;height:14px;vertical-align:-2px;margin-right:2px}#tabledrawer .wmfl{position:absolute;transform:translateY(-100%);font-size:14px;color:var(--gt-mut);pointer-events:none}
#tabledrawer .home .wm .wmbox .wmp.wmgoal{border-color:#7ee0a1;border-style:dashed}#tabledrawer .home .wm .wmbox .wmp.wmheard{border-style:dashed;background:#1b1e27}#tabledrawer .home .wmsend{margin:8px 0}#tabledrawer .home .wmsend button{width:100%}#tabledrawer .wmsend button+p{margin:6px 0}#tabledrawer .wmsend p{margin:0 0 6px}
#tabledrawer .wmst{position:absolute;right:0;top:0;font-size:14px;line-height:18px;background:#0b0c0fcc;border-radius:4px;padding:0 3px}#tabledrawer .wmq{position:absolute;transform:translate(-50%,-50%);font-size:16px;font-weight:700;color:#e8eaf0;background:#0b0c0f;border-radius:50%;width:20px;line-height:20px;text-align:center;pointer-events:none}
#tabledrawer .home .wm button{min-height:44px;min-width:44px}#tabledrawer .home .wm .wmbox .wmp{min-height:0;min-width:0}#tabledrawer .wmtabs{flex-wrap:wrap;margin-bottom:6px}#tabledrawer .wmtabs [aria-pressed=true]{border-color:#ffd166}#tabledrawer .wmtools{margin-top:6px}
#tabledrawer .wmone canvas{display:block;width:min(100%,46vh);margin:8px auto;background:#0b0c0f;border-radius:8px}#tabledrawer .home .wmways button{display:block;width:100%;text-align:left;margin-top:6px}#tabledrawer .wmways p{margin:6px 0 0;padding:10px}
#tabledrawer .home .hworld{position:absolute;right:8px;bottom:8px;width:44px;height:44px;padding:0;font-size:20px;border-radius:50%;background:#1d2026e6;z-index:1}
`;
