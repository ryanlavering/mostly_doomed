/* MD-89 (owner, 2026-12-25): monsters nobody sees move during free movement too. They mill about, mostly at random; one that guards something stays by it. Pure; it all stays on the DM's device (mappane.js millTick). */
import { flood, free } from './lurk.js';
import { landed, sizeAt, sidesOf } from './path.js';

export const WAYS8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], TURN = .25, REST = .25, NEAR = 3;   // how often a pack turns another way, or stands about for a round; squares from the middle of the pack that are near enough
export const anyWay = rng => WAYS8[Math.floor(rng() * WAYS8.length)];
/** The pack a monster goes with: those of its own kind. 'm:Goblin 2' -> 'm:Goblin'. */
export const packOf = key => key.replace(/\s+\d+$/, '');
/** Free movement has no turns. A round has passed when the party has made as many moves as there are characters up. `was`: {map, at: {key: 'x,y'}, n} or null; returns the new one, `round` true when one is over. */
export function countMoves(was, map, at) {
  const keys = Object.keys(at); if (!was || was.map !== map) return { map, at, n: 0, round: false };
  const n = was.n + keys.filter(k => was.at[k] !== undefined && was.at[k] !== at[k]).length, round = keys.length > 0 && n >= keys.length; return { map, at, n: round ? 0 : n, round };
}
/** A stroll of at most `ft` the way of `dir`, not far from `kin` ([{x, y}]). It opens no door, and stops at the first square where the party sees it. {x, y, ft, seen}, or null when that way is shut. */
export function stroll(m, mover, dir, ft, { others = [], secret = new Set(), inSight = () => false, kin = [], rng = Math.random } = {}) {
  const map = secret.size ? { ...m, cells: m.cells.map((c, i) => secret.has(i % m.w + ',' + Math.floor(i / m.w)) ? 's' : c) } : m;
  const mid = kin.length ? { x: kin.reduce((n, p) => n + p.x, 0) / kin.length, y: kin.reduce((n, p) => n + p.y, 0) / kin.length } : null, away = c => mid ? Math.max(0, Math.hypot(c.x - mid.x, c.y - mid.y) - NEAR) : 0, was = away(mover);
  let best = null; for (const c of flood(map, mover, others, ft)) { if (!c.prev || !free(c, sizeAt(mover, c), others)) continue; const s = (c.x - mover.x) * dir[0] + (c.y - mover.y) * dir[1] + (was - away(c)) * 1.5; if (s > 0 && (!best || s + rng() * 1.5 > best.s)) best = { c, s }; }
  if (!best) return null; const steps = []; for (let c = best.c; c.prev; c = c.prev) steps.unshift(c);
  let end = null; for (const c of steps) { const sz = sizeAt(mover, c); if (!free(c, sz, others)) continue; const seen = !!inSight(c.x, c.y, sz); end = { x: c.x, y: c.y, ...(c.q ? { q: 1 } : {}), ft: c.ft, seen }; if (seen) break; }
  return end;
}
/** One round for all of them. `staged`: the hidden tokens {key: {x, y, sz, auto, post}}; `ways`: {pack: dir}, kept from round to round; `speedOf(key)`; `taken`: everybody and everything else that stands on the map. Returns {staged, ways, n: how many moved}. */
export function millRound(m, staged, ways, { taken = [], secret, inSight, speedOf = () => 30, rng = Math.random } = {}) {
  let out = { ...staged }, n = 0; const now = { ...ways }, rests = new Set(), movers = Object.keys(staged).filter(k => k[0] === 'm' && staged[k].auto && !staged[k].post);
  for (const pack of new Set(movers.map(packOf))) { if (!now[pack] || rng() < TURN) now[pack] = anyWay(rng); if (rng() < REST) rests.add(pack); }
  for (const key of movers) {
    const pack = packOf(key), p = out[key]; if (rests.has(pack)) continue;
    const half = Math.floor(speedOf(key) / 10), ft = half > 0 ? 5 * (1 + Math.floor(rng() * half)) : 0; if (!ft) continue;   // no hurry: half its speed at most
    const others = [...taken, ...Object.entries(out).filter(([k]) => k !== key).map(([, o]) => o)], to = stroll(m, { x: p.x, y: p.y, ...sidesOf(p) }, now[pack], ft, { others, secret, inSight, kin: movers.filter(k => k !== key && packOf(k) === pack).map(k => out[k]), rng });
    if (!to) { now[pack] = anyWay(rng); continue; }   // a wall: another way next time
    out = { ...out, [key]: landed(m, p, to, others) }; n++;
  }
  return { staged: out, ways: now, n };
}
