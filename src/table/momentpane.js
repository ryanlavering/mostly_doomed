/* MD-263, step 4: the map beside the account (storyline.js): the place as it stood at the line being read, or the world with the way gone so far. It only draws; what a tap means is the caller's. */
import { momentAt, framing, indexOf, isBlow } from './moment.js';
import { walkAt, strikeAt, impactAt, SHAKE_MS, LUNGE_MS } from '../map/walk.js';
import { motionMode } from '../map/motion.js';
import { lineNumber } from './events.js';
import { drawTile, COLORS } from '../map/tiles.js';
import { drawLanterns } from '../map/lamppost.js';   // MD-297
import { floorsOf } from '../map/floors.js';
import { partyPics, picFor, drawPic, isPic, fade } from '../map/tokenpic.js';
import { drawTag, numberOf, FOE_DISC } from '../map/emoji.js';
import { lettersFor } from './initials.js';
import { isAlly } from './npc.js';
import { keyName } from './logview.js';
import { momentOf } from './clock.js';
import { decode } from '../map/grid.js';
import { tintsOf, WEATHERS } from '../map/scenetables.js';
import { isoLayout, levelColor, trailOf, pathOf, strands, HALF_W, HALF_H, THICK, TILE, A, B } from '../map/isoworld.js';

const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 50% 50%)`; };
const GOLD = '#ffd166';
/** The weather, when the name of the place does not say it already. */
const weatherOf = m => { const w = m.mood && m.mood.out && m.mood.sky !== 'clear' && (m.mood.sky === 'heat' ? 'Heat' : (WEATHERS.find(x => x.id === m.mood.sky) || {}).name); return w && !String(m.name).toLowerCase().includes(w.toLowerCase()) ? w.toLowerCase() : ''; };
/** `on.token(key)`, `on.place(row)`: something on the picture was tapped; `on.world()`: it shows the other picture now. */
export function momentPane($, on) {
  const cv = $('canvas', { role: 'img' }), say = $('p', { class: 'slcap', 'aria-live': 'off' }), flip = $('button', { type: 'button', class: 'slflip', 'data-momentworld': '' }), box = $('div', { class: 'slmap', 'data-moment': '' }, cv, say, flip);
  const s = { rows: [], i: -1, g: null, world: false, hits: [], go: null };
  const again = () => { if (box.isConnected) draw(); };
  flip.addEventListener('click', () => { s.world = !s.world; s.go = null; draw(); on.world(); });
  cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null; for (const h of s.hits) { const d = Math.hypot(h.x - x, h.y - y); if (d <= Math.max(h.r, 22) && (!best || d < best.d)) best = { ...h, d }; } if (best && best.key) on.token(best.key); else if (best) on.place(best.row); else if (!s.world) on.token(''); });
  if (globalThis.ResizeObserver) new ResizeObserver(again).observe(box);
  function draw() {
    const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return; const q = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(W * q); cv.height = Math.round(H * q); }
    const x = cv.getContext('2d'); x.setTransform(q, 0, 0, q, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); s.hits = [];
    const world = s.g && s.g.world && Object.keys(s.g.world.places).length ? s.g.world : null; flip.hidden = !world; if (!world) s.world = false; flip.textContent = s.world ? 'Place' : 'World'; box.dataset.shows = s.world ? 'world' : 'place';
    if (s.world) drawWorld(x, W, H, world); else drawPlace(x, W, H);
  }
  function drawPlace(x, W, H) {
    const m = s.m = momentAt(s.rows, s.i), g = s.g, go = s.go, ms = go ? performance.now() - go.from : 0; let tag = null; for (const k of ['pos', 'out']) delete box.dataset[k]; if (!m) { say.textContent = 'No picture of this moment.'; cv.setAttribute('aria-label', say.textContent); return; }
    /* being played: the walker is still under way, the blow is still falling, and who falls stands until it has */
    let lean = null; if (go && go.row.k === 'walk' && m.pos.has(go.row.w.key)) { const p = m.pos.get(go.row.w.key), w = walkAt(go.row.w.path, ms, go.ms); if (!go.view) go.view = framing(m, W, H); m.pos.set(go.row.w.key, { ...p, x: w.x, y: w.y - w.lift }); }
    if (go && isBlow(go.row) && m.to) { const a = m.pos.get(m.from), b = m.pos.get(m.to), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, k = go.ms / (SHAKE_MS + LUNGE_MS * 2), st = { start: 0, land: SHAKE_MS * k, k, dir: [dx / d, dy / d], far: d > 1.5 * Math.max(a.sz, b.sz) }, q = strikeAt(st, ms), n = lineNumber(go.row.e); if (q) lean = { key: m.from, x: q.dx * a.sz + q.lx, y: q.dy * a.sz + q.ly }; if (n && ms >= impactAt(st)) tag = { key: m.to, ...n, u: Math.min(1, (ms - impactAt(st)) / (go.ms * .4)) }; }
    const flo = floorsOf(m), { C, x: x0, y: y0 } = go && go.view || framing(m, W, H), { w, h, cells } = m.map, kindAt = (i, j) => i < 0 || j < 0 || i >= w || j >= h ? undefined : cells[j * w + i];
    x.save(); x.translate(Math.round(-x0 * C), Math.round(-y0 * C)); x.imageSmoothingEnabled = false;
    for (let j = Math.max(0, Math.floor(y0)); j < Math.min(h, y0 + H / C); j++) for (let i = Math.max(0, Math.floor(x0)); i < Math.min(w, x0 + W / C); i++) { const k = kindAt(i, j); if (k === 'u') continue; drawTile(x, k, i, j, C, kindAt, false, m.kit, flo(i, j)); x.strokeStyle = '#ffffff14'; x.strokeRect(i * C + .5, j * C + .5, C - 1, C - 1); }
    const sky = tintsOf(m); for (const c of sky) { x.fillStyle = c; x.fillRect(0, 0, w * C, h * C); } drawLanterns(x, { w, h, cells, mood: { ...m.mood, kit: m.kit } }, C); box.dataset.sky = m.mood ? [m.mood.time, m.mood.sky, ...(sky.length ? ['out'] : [])].join(' ') : '';   // MD-286: the light and the weather they had
    x.imageSmoothingEnabled = true; const mid = k => { const p = m.pos.get(k), q = lean && lean.key === k ? lean : { x: 0, y: 0 }; return [(p.x + q.x + p.sz / 2) * C, (p.y + q.y + p.sz / 2) * C]; };
    if (m.walk) { x.strokeStyle = GOLD; x.lineWidth = Math.max(2, C * .12); x.lineJoin = x.lineCap = 'round'; x.globalAlpha = .7; x.beginPath(); m.walk.forEach(([a, b], n) => x[n ? 'lineTo' : 'moveTo']((a + .5) * C, (b + .5) * C)); x.stroke(); x.globalAlpha = 1; }
    const cards = Object.values(g.cards || {}).map(c => c.card).filter(Boolean), old = Object.entries(m.who).filter(([cid]) => !cards.some(c => c.cid === cid)).map(([cid, [name, cls]]) => ({ cid, name, cls })), faces = partyPics([...cards, ...old]);
    for (const [key, p] of [...m.pos].sort(([a], [b]) => m.out.has(b) - m.out.has(a))) {   // who is down lies under who stands
      const [cx, cy] = mid(key), r = p.sz * C, name = keyName(g, key), foe = key[0] === 'm', down = m.out.has(key), em = picFor(key, name, faces[key.slice(2)], '', again), disc = () => { x.beginPath(); x.arc(cx, cy, Math.max(4, r / 2 - 2), 0, 7); };
      x.save(); disc(); x.clip(); x.fillStyle = em && foe ? FOE_DISC : hue(key); x.fillRect(cx - r / 2, cy - r / 2, r, r); if (!em) { x.fillStyle = '#fff'; x.font = `700 ${C * .42}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(lettersFor(name), cx, cy); } if (down) fade(x, () => x.fillRect(cx - r, cy - r, r * 2, r * 2)); x.restore();
      x.strokeStyle = '#000'; x.lineWidth = foe || isAlly(key) ? 4 : 1.5; disc(); x.stroke(); if (foe || isAlly(key)) { x.strokeStyle = down ? '#777' : foe ? '#ff4040' : '#5fd38a'; x.lineWidth = 2.5; disc(); x.stroke(); }
      if (em) drawPic(x, em, cx, cy, r, down); if (key === m.from || key === m.to) { x.strokeStyle = GOLD; x.lineWidth = 2.5; x.beginPath(); x.arc(cx, cy, r / 2 + 1, 0, 7); x.stroke(); }
      if (em && C >= 24) drawTag(x, key[0] !== 'c' ? numberOf(name) : r < 28 ? '' : lettersFor(name), cx, cy, r, isPic(em) && key[0] === 'c'); s.hits.push({ key, x: cx - x0 * C, y: cy - y0 * C, r: r / 2 });
    }
    if (m.to) { const [ax, ay] = mid(m.from), [bx, by] = mid(m.to), d = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / d, uy = (by - ay) / d, r = C * .5, n = C * .28; if (d > C * 1.1) { x.strokeStyle = x.fillStyle = GOLD; x.lineWidth = 2; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(ax + ux * r, ay + uy * r); x.lineTo(bx - ux * r, by - uy * r); x.stroke(); x.setLineDash([]); x.beginPath(); x.moveTo(bx - ux * r, by - uy * r); x.lineTo(bx - ux * (r + n) - uy * n * .6, by - uy * (r + n) + ux * n * .6); x.lineTo(bx - ux * (r + n) + uy * n * .6, by - uy * (r + n) - ux * n * .6); x.fill(); } }
    if (tag) { const [tx, ty] = mid(tag.key), z = Math.max(16, C * .5); x.font = `800 ${z}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = '#000'; x.fillStyle = tag.tone === 'dmg' ? '#ff8a7a' : tag.tone === 'heal' ? '#7be0a0' : '#e8eaf0'; const y = ty - C * (.35 + .5 * tag.u); x.strokeText(tag.text, tx, y); x.fillText(tag.text, tx, y); }
    x.restore(); say.textContent = [m.name || 'Somewhere', m.r ? `round ${m.r}` : '', !m.r && m.c !== undefined ? momentOf(m.c) : '', weatherOf(m)].filter(Boolean).join(' · ');
    const list = [...m.pos.keys()], who = f => list.filter(f).map(k => keyName(g, k)).join(', '), down = who(k => m.out.has(k)); cv.setAttribute('aria-label', `${say.textContent}. There: ${who(k => !m.out.has(k)) || 'nobody'}${down ? `. Down: ${down}` : ''}`);
    box.dataset.pos = [...m.pos].map(([k, p]) => `${k} ${Math.round(p.x * 100) / 100},${Math.round(p.y * 100) / 100}`).join('; '); box.dataset.out = [...m.out].filter(k => m.pos.has(k)).join('; ');
  }
  /** The places the party had been to by then, and the way between them. */
  function drawWorld(x, W, H, world) {
    const trail = trailOf(s.rows.filter(r => r.i <= s.i), world), been = new Set(trail.stops.map(p => p.id)), l = s.iso && s.iso.world === world ? s.iso.l : (s.iso = { world, l: isoLayout(world) }).l, spots = l.spots.filter(p => been.has(p.p.id)); box.dataset.been = trail.stops.map(p => p.id).join(' ');
    if (!spots.length) { say.textContent = 'Not on the map of the world.'; cv.setAttribute('aria-label', say.textContent); return; }
    const x0 = Math.min(...spots.map(p => p.x)) - HALF_W - 8, x1 = Math.max(...spots.map(p => p.x)) + HALF_W + 8, y0 = Math.min(...spots.map(p => p.y)) - HALF_H - 8, y1 = Math.max(...spots.map(p => p.y)) + HALF_H + THICK + 8, here = spots.find(p => p.p.id === trail.stops.at(-1).id);
    const k = Math.max(.62, Math.min(2, W / (x1 - x0), H / (y1 - y0))), put = (a, b, room, want) => (b - a) * k <= room ? (room - (b - a) * k) / 2 - a * k : -Math.max(a * k, Math.min(b * k - room, want * k - room / 2)), ox = put(x0, x1, W, here.x), oy = put(y0, y1, H, here.y);
    const path = pathOf(trail.stops, l.spots), line = p => { x.globalAlpha = .35 + .55 * p.age ** 2; x.strokeStyle = '#ffb52e'; x.lineWidth = 2.5; x.lineCap = 'round'; x.beginPath(); for (const q of strands(p)) { x.moveTo(q.x1, q.y1); x.lineTo(q.x2, q.y2); } x.stroke(); x.globalAlpha = 1; };
    x.save(); x.translate(ox, oy); x.scale(k, k); for (const p of path) line(p);   // MD-271: all behind the slabs
    const level = here.p.at[2], top = p => { x.beginPath(); x.moveTo(p.x - HALF_W, p.y); for (const [a, b] of [[0, -HALF_H], [HALF_W, 0], [0, HALF_H]]) x.lineTo(p.x + a, p.y + b); x.closePath(); };   // MD-280: the level they are on is clear, those above it are outlines
    for (const p of spots) {
      if (p.p.at[2] > level) { x.globalAlpha = .35; x.strokeStyle = levelColor(p.p.at[2]); x.lineWidth = 1.5; top(p); x.stroke(); x.globalAlpha = 1; continue; } x.globalAlpha = p.p.at[2] < level ? .4 : 1;
      x.fillStyle = '#2b3140'; x.beginPath(); x.moveTo(p.x - HALF_W, p.y); for (const [a, b] of [[0, -HALF_H], [HALF_W, 0], [HALF_W, THICK], [0, HALF_H + THICK], [-HALF_W, THICK]]) x.lineTo(p.x + a, p.y + b); x.fill();
      x.save(); x.transform(A, B, -A, B, p.x, p.y); x.fillStyle = '#14161c'; x.fillRect(-TILE / 2, -TILE / 2, TILE, TILE); const m = p.p.enc ? decode(p.p.enc) : null;
      if (m) { const n = Math.max(m.w, m.h), c = (TILE - 6) / n, a = -m.w * c / 2, b = -m.h * c / 2; m.cells.forEach((q, i) => { if (q === 'u') return; x.fillStyle = q === 's' ? '#6b7490' : q === 'o' ? '#3f4758' : COLORS[q] || '#222'; x.fillRect(a + i % m.w * c, b + Math.floor(i / m.w) * c, c + .3, c + .3); }); }
      x.strokeStyle = p === here ? GOLD : levelColor(p.p.at[2]); x.lineWidth = 2; x.strokeRect(-TILE / 2, -TILE / 2, TILE, TILE); x.restore(); s.hits.push({ row: trail.at.get(p.p.id).visits.at(-1).i, x: p.x * k + ox, y: p.y * k + oy, r: HALF_H * k });
    }
    x.globalAlpha = 1; x.fillStyle = GOLD; x.strokeStyle = '#0b0c0f'; x.lineWidth = 2.5; x.beginPath(); x.arc(here.x, here.y, 7, 0, 7); x.fill(); x.stroke(); x.restore();
    say.textContent = `${been.size} ${been.size === 1 ? 'place' : 'places'} so far`; cv.setAttribute('aria-label', `The world as far as the party had been: ${say.textContent}`);
  }
  const run = () => { if (!s.go) return; const over = performance.now() - s.go.from >= s.go.ms; if (over) s.go = null; draw(); if (!over) requestAnimationFrame(run); };
  return { box, get i() { return s.i; }, get world() { return s.world; }, draw,
    show(rows, i, g) { if (rows === s.rows && i === s.i && s.g === g && !s.go) return; Object.assign(s, { rows, i, g, go: null }); draw(); },
    /** Row `i` as it happens, in `ms`. */
    play(rows, i, g, ms) { const row = rows[indexOf(rows, i)]; Object.assign(s, { rows, i, g, go: motionMode() === 'full' && (row.k === 'walk' || isBlow(row)) ? { row, ms, from: performance.now() } : null }); if (s.go) run(); else draw(); } };
}
export const MOMENT_CSS = `
#tabledrawer .slmap{position:sticky;top:-2px;z-index:3;height:var(--mh);margin:0 -10px;background:#000;border-bottom:1px solid var(--gt-line);overflow:hidden}#tabledrawer .home .slmap[hidden]{display:none}#tabledrawer .slmap canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y}
#tabledrawer .slcap{position:absolute;left:6px;top:6px;margin:0;max-width:calc(100% - 12px);padding:2px 8px;border-radius:8px;background:#0b0c0fd9;font-size:14px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-sizing:border-box;pointer-events:none}
#tabledrawer .home .slflip{position:absolute;right:6px;bottom:6px;min-height:44px;min-width:64px;padding:0 10px;font-size:15px;border-radius:12px;background:#1d2026e6}
#tabledrawer .home .slplay{position:absolute;left:6px;bottom:6px;display:flex;gap:6px}#tabledrawer .home .slplay button{min-height:44px;min-width:48px;padding:0 10px;font-size:16px;border-radius:12px;background:#1d2026e6}#tabledrawer .slfile{display:flex;flex-wrap:wrap;gap:6px;margin:16px 0 4px}#tabledrawer .home .slfile button{flex:1 1 130px;min-height:44px;font-size:15px}#tabledrawer .slread{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:14px}#tabledrawer .home .slread[hidden]{display:none}#tabledrawer .slread span{flex:1;min-width:0}#tabledrawer .home .slread button{flex:none;min-height:44px;font-size:15px}
#tabledrawer .slbox{--mh:0px}#tabledrawer .slbox.mapped{--mh:clamp(150px,30vh,260px)}#tabledrawer .slbox .slbar{top:calc(var(--mh) - 2px)}#tabledrawer .home .slrow [data-storymap]{flex:none;min-height:44px;min-width:56px;font-size:15px}#tabledrawer .home .slrow [data-storymap][aria-pressed=true]{border-color:${GOLD};color:${GOLD}}
#tabledrawer .slbox.mapped .slhere{background:#ffd1662b;border-radius:8px}
@container (min-width:760px){#tabledrawer .slbox.mapped{--mh:0px}#tabledrawer .slmap{position:absolute;top:0;bottom:0;right:100%;width:calc(100cqw - 100%);height:auto;margin:0;border:0}}
`;
