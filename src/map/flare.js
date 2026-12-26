/* MD-105: how a light catches and how it burns, in steps one can see, like a lamp on a stage: when it is struck, a torch sputters, goes out, catches, and climbs from a low red through orange to its full colour;
   after that it blinks now and then. One that is burning already when it is carried into a place burns there as it did (owner, 2026-12-26). Only this device's picture: who sees what is settled by lamps.js at once. A spell comes up in the same steps, cold, and burns steadily.
   Off where motion is off or reduced (motion.js); nothing plays again after a reload. Its blinks come from the clock, never from the dice's numbers. */
export const SOON = 120;   // ms of darkness before the first spark
/* [ms, share of the light's reach, torch colour, spell colour, how dark its squares still are] */
export const STEPS = [[150, .18, '#7d1a06', '#27305e', .5], [190, 0, '', '', 0], [230, .32, '#a82c0a', '#3b4a8c', .42], [240, .5, '#cf4a10', '#5a6fb8', .32], [170, .4, '#b83a0c', '#4a5ca2', .38], [260, .68, '#ec7420', '#89a0dc', .2], [260, .86, '#ff9c44', '#b4c6f4', .1]];
const TOTAL = STEPS.reduce((n, s) => n + s[0], 0);
/** The step a light is in `ms` after it was struck: {n, reach, tone, shade, left}; n = -1 before it, null when it burns as it should. */
export function stepAt(ms, cold = false) {
  if (ms < 0) return { n: -1, reach: 0, tone: '', shade: 0, left: -ms }; if (ms >= TOTAL) return null;
  let end = 0; for (const [n, [d, reach, warm, cool, shade]] of STEPS.entries()) { end += d; if (ms < end) return { n, reach, tone: cold ? cool : warm, shade, left: end - ms }; } return null;
}
/* a blink: [ms, how much is gone: 0 none, 1 some, 2 more] */
const BLINKS = [[[120, 2]], [[110, 1], [140, 0], [130, 2]], [[120, 2], [160, 0], [110, 1]]], EVERY = 5600;
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; };
/** Does the torch of `key` blink at `now` (ms)? {dip: 0 | 1 | 2, left: ms until that changes}. About two in three spans of five and a half seconds have a blink in them. */
export function blinkAt(key, now) {
  const span = Math.floor(now / EVERY), at = now - span * EVERY, h = hash(key + '|' + span); if (h % 3 === 0) return { dip: 0, left: EVERY - at };
  let edge = 400 + (h >>> 4) % 4200; if (at < edge) return { dip: 0, left: edge - at };
  for (const [d, dip] of BLINKS[(h >>> 17) % 3]) { edge += d; if (at < edge) return { dip, left: edge - at }; } return { dip: 0, left: EVERY - at };
}

/** One board's lights. `see` is told what burns at every drawing and says how each light looks now. */
export function lights() {
  let room, board, struck = new Map(), known = new Set(), timer = 0;
  return {
    /** lamps: [{key, kind}], the lights on the board; held: the same of everybody who carries one, on the board yet or not; cells: the squares known now ('x,y'); mode: motion.js. Returns {of: Map key -> step (above) or {dip}, known: what was known before the light came, left: ms until something changes or Infinity}. */
    see({ room: r, board: b, lamps, held = lamps, cells, now, mode, steady = k => k === 'light' }) {
      const fresh = r !== room, moved = !fresh && b !== board; room = r; board = b; if (fresh) struck = new Map(); if (moved) known = new Set();
      const id = l => l.key + '|' + l.kind, all = [...held, ...lamps], ids = new Map(lamps.map(l => [id(l), l])), now1 = new Set(all.map(id)); for (const k of struck.keys()) if (!now1.has(k)) struck.delete(k);
      for (const l of all) if (!struck.has(id(l))) struck.set(id(l), fresh || mode !== 'full' || l.key[0] !== 'c' ? -Infinity : now + SOON);
      const of = new Map(); let left = Infinity, rising = false;
      for (const [k0, l] of ids) { const s = mode === 'full' ? stepAt(now - struck.get(k0), steady(l.kind)) : null; if (s) { rising = true; of.set(l.key, s); left = Math.min(left, s.left); } else if (mode === 'full' && !steady(l.kind)) { const k = blinkAt(l.key, now); of.set(l.key, k); left = Math.min(left, k.left); } }
      if (!rising) known = new Set(cells()); return { of, known, left, rising };
    },
    /** Draw again when the next step is due; one timer, whoever asks last. */
    again(ms, draw) { clearTimeout(timer); if (Number.isFinite(ms)) timer = setTimeout(draw, Math.max(20, ms + 5)); },
  };
}
