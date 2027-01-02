/* PD-455: this device playing what walk.js works out. Reads the public walk and strike records, keeps who is moving, and redraws the board only while something does.
   Off in a hidden tab and under automated tests (localStorage md.table.motion = '1' turns it on there, '0' off anywhere); with reduced motion a walk is a jump and a strike only a glow. */
import { walkMs, walkAt, strikeAt, impactAt, strikeEnd, paceK, lit, goneFrom, SHAKE_MS } from './walk.js';
import { flyMs, FLASH_MS } from './shots.js';
import { walkOff } from './leave.js';
import { findPath } from './path.js';

const KEY = 'md.table.motion', DICE_CAP = 26000;   // two throws on the mat, each at most 12 s
export function motionMode() {
  if (typeof document === 'undefined' || document.hidden) return 'off';
  let v = null; try { v = localStorage.getItem(KEY); } catch {}
  if (v === '0' || (v !== '1' && navigator.webdriver)) return 'off';
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'full';
}
/* MD-250 (owner, 2026-12-31: "Start of player movement animation still jumps on slow devices"): the clock of what is seen. A move is known, the device then works on the screen for a while, and a walk timed by the wall had a square behind it at its first picture.
   So while something moves, this clock goes on by no more than GAP_MS between two pictures, and by FIRST_MS when a new walk or blow has just come: it starts from where it stood. A device that is slow all the time does not turn the game into slow motion: each new walk or blow can be held back by HOLD_MOST ms in all, and by less at the quick speeds. */
export const GAP_MS = 100, FIRST_MS = 34, HOLD_MOST = 900;
/** Pure but for its memory; `real`: the wall's time in ms. at(): the time to draw by; begin(k): something new is under way, at pace k; tick(): a picture is drawn; rest(): nothing moves. */
export function heldClock(real) {
  let lag = 0, from = null, step = GAP_MS, left = 0;
  const at = () => { const t = real() - lag; if (from === null) return t; const over = t - from - step; return over > 0 ? t - Math.min(over, left) : t; };
  return {
    at,
    begin(k = 1) { const t = at(); lag = real() - t; from = t; step = FIRST_MS; left = HOLD_MOST * Math.min(1, k); return t; },
    tick() { if (from === null) return; const t = at(), was = lag; lag = real() - t; left = Math.max(0, left - (lag - was)); from = t; step = GAP_MS; },
    rest() { lag = real() - at(); from = null; },
  };
}
const held = heldClock(() => performance.now()), clock = held.at;
/** After `ms` by that clock: the badge of a blow waits for the blow, also when the picture was held up. */
export function after(ms, fn) { const due = clock() + ms, look = () => { const rest = due - clock(); if (rest > 25) setTimeout(look, rest); else fn(); }; setTimeout(look, Math.max(0, ms)); }
const reg = { room: null, walkTop: null, strikeTop: null, walks: new Map(), strikes: new Map(), held: new Map(), shown: new Map(), bars: new Map(), news: new Map(), falls: new Map(), leavers: new Map(), strays: new Map(), hops: new Map(), herd: null, freed: null, redraw: null };
let onMiss = () => {};
export const setOnMiss = fn => { onMiss = fn; };
/* MD-230: whoever was freed is off the board at once, for the rules; to look at, they stay until their words are read, and then walk out by a way that leads home (leave.js). */
const LINGER = 1100, LINGER_MOST = 25000; let speaking = () => false;
export const setSpeaking = fn => { speaking = fn; };
const freedOf = g => (g.found || []).filter(f => f.kind === 'npc' && Number.isInteger(f.x)).map(f => ({ tag: [f.id, f.label, f.x, f.y].join('|'), key: 'n:' + String(f.label || 'Captive').replace(/\s*\(.*\)$/, '').slice(0, 36), p: { x: f.x, y: f.y, sz: 1, reach: 5 }, out: !!f.out }));
function noteLeavers(g, now) {
  const place = (g.map || {}).label || '', all = freedOf(g); if (!reg.freed || reg.freed.place !== place) { reg.leavers.clear(); reg.freed = { place, had: new Set(all.map(f => f.tag)) }; return; }
  for (const [k, l] of reg.leavers) if (!all.some(f => f.tag === l.tag)) { reg.leavers.delete(k); reg.walks.delete(k); }   // taken back (Undo)
  for (const f of all) {
    if (reg.freed.had.has(f.tag)) continue; reg.freed.had.add(f.tag); if (f.out || motionMode() !== 'full' || g.pos[f.key]) continue;
    const path = walkOff(g.map, f.p); if (!path) continue; reg.leavers.set(f.key, { tag: f.tag, p: f.p, path, from: now, k: paceK(g), start: 0 }); setTimeout(() => setOff(f.key), LINGER * paceK(g));
  }
}
function setOff(key) {
  const l = reg.leavers.get(key), now = clock(); if (!l || l.start) return; if (now - l.from < LINGER_MOST && speaking()) { setTimeout(() => setOff(key), 250); return; }
  if (l.path.length > 1) { held.begin(l.k); l.start = now; l.ms = walkMs(l.path, { k: l.k }); const [x, y] = l.path.at(-1); l.p = { ...l.p, x, y }; reg.walks.set(key, [{ path: l.path, start: now, ms: l.ms, dash: false }]); } else reg.leavers.delete(key);
  if (reg.redraw) reg.redraw();
}
/** Is somebody who was just freed still to be seen on that square? */
export const lingers = s => [...reg.leavers.values()].some(l => l.p.x === s.x && l.p.y === s.y);

/* MD-253: an animal that got out of somebody's way hops there; one that is gone is seen leaving. Worked out here from where it was and where it is, for the eye only: nobody waits for it. */
function noteHerd(g, now) {
  const place = (g.map || {}).label || '', is = new Map((g.feats || []).filter(f => f.beast).map(f => [f.id, f])), was = reg.herd, along = new Set((g.pets || []).map(p => p.from)); reg.herd = { place, is }; if (!was || was.place !== place || motionMode() !== 'full') { if (was && was.place !== place) reg.strays.clear(); return; }
  for (const [id, f] of was.is) { const o = is.get(id), key = 'b:' + id; if (o ? o.x === f.x && o.y === f.y : along.has(`${place}|${id}`)) continue;   // it went with somebody: it is at their feet
    const p = o && findPath(g.map, { x: f.x, y: f.y, sz: 1 }, { x: o.x, y: o.y }), path = o ? p && p.path.length < 16 && [[f.x, f.y], ...p.path.map(c => [c.x, c.y])] : g.enc && walkOff(g.map, f); if (!path || path.length < 2) continue;
    const ms = walkMs(path, { spd: 60, k: paceK(g) }); held.begin(paceK(g)); reg.walks.set(key, [{ path, start: now, ms, dash: false }]); if (!o) reg.strays.set(key, { ...f, x: path.at(-1)[0], y: path.at(-1)[1] }); }
}
/** The things in a room to draw: those there are, and an animal on its way out. */
export const withStrays = feats => { prune(clock()); return reg.strays.size ? [...feats, ...reg.strays.values()] : feats; };

const walkEnd = key => { const l = reg.walks.get(key); return l && l.length ? l[l.length - 1].start + l[l.length - 1].ms : 0; };
function prune(now) {
  for (const [k, l] of reg.leavers) if (l.start && l.start + l.ms <= now) { reg.leavers.delete(k); reg.walks.delete(k); }
  for (const k of reg.strays.keys()) if (!reg.walks.has(k) || walkEnd(k) <= now) reg.strays.delete(k);
  for (const [k, l] of reg.walks) { const rest = l.filter(w => w.start + w.ms > now); if (rest.length) reg.walks.set(k, rest); else reg.walks.delete(k); }
  for (const [k, s] of reg.strikes) { if (s.land == null && now - s.start > DICE_CAP) s.land = now; if (strikeEnd(s) <= now) reg.strikes.delete(k); }
}
/** Anything new since this device last looked. Safe to call often; nothing from before it joined (or reloaded) is played again. */
export function note(t, g) {
  const room = String((t.meta && t.meta.roomId) || '');
  if (reg.room !== room) { Object.assign(reg, { room, walkTop: null, strikeTop: null }); for (const m of [reg.walks, reg.strikes, reg.held, reg.shown, reg.bars, reg.news, reg.falls, reg.leavers, reg.strays, reg.hops]) m.clear(); reg.freed = null; reg.herd = null; }
  reg.redraw = () => t.emit('state');
  if (!t.view().ready) return; noteLeavers(g, clock()); noteHerd(g, clock());
  const walks = g.walks || [], strikes = g.strikes || [], wTop = walks.length ? walks[walks.length - 1].n : 0, sTop = strikes.length ? strikes[strikes.length - 1].n : 0;
  if (reg.walkTop === null) { reg.walkTop = wTop; reg.strikeTop = sTop; return; }
  const now = clock(), mode = motionMode(), k = paceK(g);
  for (const w of walks) {
    if (w.n <= reg.walkTop) continue;
    const p = g.pos[w.key], end = w.path[w.path.length - 1];
    if (mode !== 'full' || !p || end[0] !== p.x || end[1] !== p.y) { reg.walks.delete(w.key); continue; }   // moved since (a forced move, a restore): no walk, it is just there
    const before = walkEnd(w.key), start = before > now && before - now < 3000 ? before : now, seg = { path: w.path, start, ms: walkMs(w.path, { dash: w.dash, spd: w.spd, k }), dash: !!w.dash };
    reg.walks.set(w.key, start === now ? [seg] : [...reg.walks.get(w.key), seg]);
  }
  for (const s of strikes) {
    if (s.n <= reg.strikeTop) continue;
    const a = g.pos[s.key], b = s.to ? { ...s.to, sz: 0 } : g.pos[s.target], held = reg.held.get(s.key); reg.held.delete(s.key);
    if (mode === 'off' || !a || !b) continue;
    const half = (b.sz ?? 1) / 2, dx = b.x + half - a.x - (a.sz || 1) / 2, dy = b.y + half - a.y - (a.sz || 1) / 2, d = Math.hypot(dx, dy) || 1, start = Math.max(now, walkEnd(s.key), walkEnd(s.target));
    const x = { key: s.key, target: s.target, far: !!s.far, k, dir: [dx / d, dy / d], start, land: held && held.dice ? null : start + SHAKE_MS * k, at: { x: b.x, y: b.y, sz: b.sz || 1 }, miss: !!s.miss, ...(s.hits ? { hits: s.hits } : {}) };
    if (s.look) { const r = (a.sz || 1) * .45, cx = a.x + (a.sz || 1) / 2, cy = a.y + (a.sz || 1) / 2; Object.assign(x, { look: s.look, tint: s.tint, fly: Math.max(70, flyMs(s.look, d) * k), from: [cx + dx / d * r, cy + dy / d * r], to: [b.x + half, b.y + half] }); }   // MD-198
    const was = reg.strikes.get(s.key); reg.strikes.set(was && was.look && x.look && Math.abs(was.start - x.start) < 300 ? `${s.key}|${s.n}` : s.key, x);   // a spell on several: all of them fly
    if (x.miss) tellMiss(x);
  }
  if (mode !== 'off' && (wTop > reg.walkTop || sTop > reg.strikeTop) && (reg.walks.size || reg.strikes.size)) held.begin(k);
  reg.walkTop = Math.max(reg.walkTop, wTop); reg.strikeTop = Math.max(reg.strikeTop, sTop);
}
const tellMiss = s => after(Math.max(0, impactAt(s) - clock()), () => onMiss({ key: s.target, ...s.at }));
/** Before the strike op goes out: real dice are about to be thrown here, so the shake lasts until landed(). */
export const awaitDice = key => { if (motionMode() !== 'off') reg.held.set(key, { dice: true }); };
/** The dice have landed: strike now. */
export function landed(key, miss = false) {
  reg.held.delete(key);
  const s = reg.strikes.get(key); if (!s || s.land != null) return;
  s.land = Math.max(clock(), s.start + SHAKE_MS * s.k); if (miss) { s.miss = true; tellMiss(s); }
}
/** How long until `key` (or, with no key, everybody) has stopped moving here; dice still in the air do not count. */
export function busyMs(t, key = null) {
  note(t, t.view().game); const now = clock(); prune(now); let end = now;
  for (const k of key ? [key] : reg.walks.keys()) if (!reg.leavers.has(k) && k[0] !== 'b') end = Math.max(end, walkEnd(k));
  for (const [k, s] of reg.strikes) if ((!key || s.key === key) && s.land != null) end = Math.max(end, strikeEnd(s));
  return Math.ceil(end - now);
}
/** How long before a number may pop over `key`: after the blow that causes it and after its walk. */
export function newsIn(t, g, key) {
  note(t, g); const now = clock(); prune(now); let at = walkEnd(key);
  for (const s of reg.strikes.values()) if (aims(s, key) && s.land != null && impactAt(s) > at) at = impactAt(s);
  return Math.max(0, Math.ceil(at - now));
}
const aims = (s, key) => s.target === key || !!(s.hits && s.hits.includes(key));
/** MD-260: is a blow at this one still in the air? Until it lands, nothing on the board tells how it ends. */
export const awaits = key => struck(key, clock());
const struck = (key, now) => [...reg.strikes.values()].some(s => aims(s, key) && impactAt(s) > now);
const FALL_MS = 650;
/** The tokens to draw: those on the board, plus one that has just fallen and whose killing blow has not arrived yet. */
export function withStruck(tokens, map, pos, bodies = [], g = null) {
  const now = clock(); prune(now); const have = new Set(tokens.map(([k]) => k));
  const gone = goneFrom(map, pos, g), more = [...reg.strikes.values()].filter(s => !have.has(s.target) && impactAt(s) > now && reg.shown.has(s.target) && !pos[s.target] && lit(map, s.at.x, s.at.y, s.at.sz, gone)).map(s => [s.target, reg.shown.get(s.target)]);
  /* MD-101: the last blow's number is read over the token; only then is it a body */
  if (motionMode() !== 'off') for (const b of bodies || []) {
    if (have.has(b.key) || pos[b.key]) continue; const p = reg.shown.get(b.key);
    if (!reg.falls.has(b.id)) reg.falls.set(b.id, { until: p && p.x === b.x && p.y === b.y ? Math.max(now, ...[...reg.strikes.values()].filter(s => s.target === b.key && s.land != null).map(impactAt)) + FALL_MS : 0, p });
    const f = reg.falls.get(b.id); if (f.until > now && !more.some(([k]) => k === b.key) && lit(map, b.x, b.y, b.sz || 1, gone)) more.push([b.key, f.p]);
  }
  if (reg.falls.size > 80) for (const id of reg.falls.keys()) if (!(bodies || []).some(b => b.id === id)) reg.falls.delete(id);
  if (motionMode() === 'full') for (const [k, l] of reg.leavers) if (!have.has(k) && !pos[k]) more.push([k, l.p]);
  return more.length ? [...tokens, ...more] : tokens;
}
/* MD-298: an animal or a familiar that helps runs (or flies) at the foe and back. `spent` changes each time it does. */
export const HOP_MS = 1500;
/** How far it is on its way to the foe `to`: {to, f: 0..1, lift}, or null while it sits with its hero. */
export function hopOf(p) {
  const was = reg.hops.get(p.id), now = clock(); if (!was || was.spent !== p.spent) { reg.hops.set(p.id, { spent: p.spent, start: was && p.hop && motionMode() === 'full' ? now : 0 }); if (!was) return null; }
  const h = reg.hops.get(p.id), u = h.start ? (now - h.start) / HOP_MS : 1; if (!p.hop || u >= 1 || u < 0) return null;
  const f = u < .35 ? u / .35 : u > .65 ? (1 - u) / .35 : 1; return { to: p.hop, f: f * f * (3 - 2 * f), lift: u > .35 && u < .65 ? Math.abs(Math.sin((u - .35) / .3 * Math.PI * 2)) * .2 : 0 };
}
/* MD-96: a bar (or a count of hit points) changes with the badge, not before it. A change that brings no badge shows after BAR_WAIT. */
const BAR_WAIT = 900, same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** The badge for `key` is on the screen: its bars may move. */
export function arrived(key) { reg.news.set(key, (reg.news.get(key) || 0) + 1); if ([...reg.bars].some(([id, b]) => b.since && id.endsWith('|' + key)) && reg.redraw) reg.redraw(); }
/** What to draw for `key` at `where` ('map', 'row'): until its news arrives, what was there. `fight`: only then do badges come. */
export function barOf(key, bar, where = 'map', fight = true) {
  const id = where + '|' + key, was = reg.bars.get(id), now = clock(), news = reg.news.get(key) || 0;
  if (!was || !was.bar || !bar || !fight || motionMode() === 'off' || same(was.bar, bar)) { reg.bars.set(id, { bar }); return bar; }
  if (!was.since) { was.since = now; was.news = news; setTimeout(() => { if (reg.bars.get(id) === was && reg.redraw) reg.redraw(); }, BAR_WAIT + 50); }
  if (news > was.news || (now - was.since > BAR_WAIT && !struck(key, now))) { reg.bars.set(id, { bar }); return bar; }
  return was.bar;
}
/** The walk `key` is on, if any; one that does not end where the state has it is dropped: put somewhere else since, it is just there. */
function walkOf(key, p, now) {
  const l = reg.walks.get(key), end = l && l[l.length - 1].path.at(-1); if (end && (end[0] !== p.x || end[1] !== p.y)) reg.walks.delete(key);
  return reg.walks.has(key) ? l.find(s => s.start + s.ms > now) : undefined;
}
/** MD-106: the game as it looks right now: every walker stands on the square it has got to (fx, fy: between two squares). `g` itself while nobody walks. */
export function onTheWay(g) {
  const now = clock(); let pos = null;
  for (const key of [...reg.walks.keys()]) { const p = (g.pos || {})[key], w = p && walkOf(key, p, now); if (!w) continue; const at = walkAt(w.path, Math.max(0, now - w.start), w.ms); (pos ||= { ...g.pos })[key] = { ...p, x: Math.round(at.x), y: Math.round(at.y), fx: at.x, fy: at.y }; }
  return pos ? { ...g, pos } : g;
}
/** Where and how to draw `key`, whose state is `p`: {x, y (squares), lift, lean, glow, trail: [[x, y]], moving, phase}. */
export function look(key, p) {
  const now = clock(), out = { x: p.x, y: p.y, lift: 0, lean: 0, glow: 0, trail: [], moving: false, phase: '' }; reg.shown.set(key, p);
  const w = walkOf(key, p, now);
  if (w) {
    const at = walkAt(w.path, Math.max(0, now - w.start), w.ms);
    Object.assign(out, { x: at.x, y: at.y, lift: at.lift, moving: true, phase: 'walk' });
    if (w.dash) { out.lean = at.dir[0] * .2; for (const back of [120, 240]) if (now - back > w.start) { const q = walkAt(w.path, now - back - w.start, w.ms); out.trail.push([q.x, q.y]); } }
  }
  const s = reg.strikes.get(key), a = s && strikeAt(s, now);
  if (a) {
    out.glow = a.glow; out.phase = a.phase; out.moving = true;
    if (motionMode() === 'still') out.glow = 1; else { out.x += a.dx * (p.sz || 1) + a.lx; out.y += a.dy * (p.sz || 1) + a.ly; }
  }
  return out;
}

/** MD-198: what is in the air now, for shots.js drawShot: [{look, tint, from, to, miss, u}]; `u` from 1 to 2 is the flash where it struck. */
export function inTheAir() {
  if (motionMode() !== 'full') return []; const now = clock();
  return [...reg.strikes.values()].filter(s => s.look && s.land != null && now >= s.land).map(s => { const t = now - s.land; return { ...s, u: t < s.fly ? t / s.fly : 1 + (t - s.fly) / (FLASH_MS * s.k) }; }).filter(s => s.u < 2);
}

/* One loop for the whole board: it runs only while something is under way, at about 30 frames a second, and follows whichever canvas was drawn last. */
let cur = null, running = false, lastDraw = 0;
const active = () => { prune(clock()); const now = clock(); return reg.walks.size > 0 || reg.strikes.size > 0 || [...reg.falls.values()].some(f => f.until > now) || [...reg.hops.values()].some(h => h.start && now - h.start < HOP_MS); };
function frame(ts) {
  held.tick(); if (!cur || !cur.cv.isConnected) { running = false; held.rest(); return; }
  const more = motionMode() !== 'off' && active();
  if (!more) { running = false; held.rest(); reg.walks.clear(); reg.strikes.clear(); cur.draw(); return; }   // one last frame, at rest
  if (ts - lastDraw >= 30) { lastDraw = ts; cur.draw(); }
  requestAnimationFrame(frame);
}
export function animate(cv, draw) { cur = { cv, draw }; if (!running && active()) { running = true; requestAnimationFrame(frame); } }
