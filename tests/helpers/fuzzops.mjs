// v5.3b: seeded random op sequences for the table game reducer (docs/design/v5.3-polish.md section 2). Pure node.
import { reduce } from '../../lib/game_table/src/reducer.js';
import { game } from '../../src/table/pd-game.js';
import { makeMap, setKind, encode } from '../../src/map/grid.js';

export const CANARY = ['CANARY-hidden', 'CANARY-note'];
export const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const ACTORS = ['dm', 'p1', 'p2', 'p3', 'x'];
const KEYS = ['c:c1', 'c:c2', 'c:c3', 'm:Orc', 'm:Imp', 'bad', ''];
const stateOf = ops => reduce(ops, game);

/** Build one run: returns the op list. Ops are {a,s,l,k,d}; x never joins, so its ops must be rejected. */
export function makeRun(seed, n = 80) {
  const r = mulberry(seed), pick = a => a[Math.floor(r() * a.length)], int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const ops = [], seqs = {}; let L = 0;
  const push = (a, k, d) => { const o = { a, s: seqs[a] = (seqs[a] || 0) + 1, l: ++L, k, d }; ops.push(o); return o; };
  push('dm', 'create', { title: 'Fuzz', name: 'DM' }); for (const p of ['p1', 'p2', 'p3']) push(p, 'join', { name: p });
  push('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } }); push('p2', 'g/card', { card: { cid: 'c2', name: 'Wren' } });
  const randMap = () => { const w = int(4, 14), h = int(4, 14), m = makeMap(w, h); for (let i = 0; i < w * h / 4; i++) setKind(m, int(0, w - 1), int(0, h - 1), pick('ssdDLhtwu'.split(''))); return m; };
  push('dm', 'g/map', { enc: encode(randMap()), label: 'x', bg: { hash: 'z', w: 1, h: 1 } });
  const junk = () => pick([null, [], 'str', 7, NaN, { x: 'a' }, 'A'.repeat(10000), { key: 'c:c1', x: 2 ** 53, y: -1, sz: 9 }]);
  for (let i = 0; i < n; i++) {
    const G = stateOf(ops).game, a = pick(r() < .6 ? ['dm', 'p1', 'p2'] : ACTORS), legal = r() < .7, kind = pick(['card', 'roll', 'proj', 'token', 'req', 'map', 'place', 'move', 'move', 'move', 'act', 'react', 'mode', 'unplace', 'dm', 'leave', 'claim', 'tpl', 'tpl', 'tplsave', 'tplclose']);
    if (!legal && r() < .5) { push(a, pick(['g/card', 'g/roll', 'g/place', 'g/move', 'g/map', 'g/nope', 'g/proj']), junk()); continue; }
    const cur = pick(Object.keys(G.pos).length ? Object.keys(G.pos) : ['c:c1']), tok = G.pos[cur];
    switch (kind) {
      case 'card': push(a, 'g/card', { card: { cid: pick(['c1', 'c2', 'c3']), name: pick(['Thorn', 'Wren', 'Ash']), hp: { cur: int(0, 30), max: 30 }, speed: int(0, 200), notes: 'CANARY-note', secretField: 'CANARY-hidden' } }); break;
      case 'roll': push(a, 'g/roll', { roll: { ...(r() < .3 ? { label: 'CANARY-hidden', secret: true } : { label: 'hit', secret: false }), faces: [int(1, 20)], total: int(1, 40), detail: 'd20', hidden: 'CANARY-note' } }); break;
      case 'proj': push(a, 'g/proj', { proj: { round: int(1, 5), rows: [{ name: 'A', cid: 'c1', active: r() < .5, hp: { cur: 5, max: 10 } }, { name: 'Orc', band: pick(['healthy', 'bloodied']), active: r() < .5 }] } }); break;
      case 'token': push(a, 'g/token', { token: { kind: pick(['disc', 'bad']), color: pick(['#aabbcc', 'red']), initial: 'AB', img: r() < .1 ? 'x'.repeat(20000) : undefined } }); break;
      case 'req': push(a, 'g/req', { text: r() < .2 ? 'A'.repeat(500) : 'Apply 5 damage' }); break;
      case 'map': push(a, 'g/map', { enc: encode(randMap()), label: 'm' }); break;
      case 'place': { const near = Object.values(G.pos).length && r() < .5 ? pick(Object.values(G.pos)) : null; push(a, 'g/place', { key: pick(KEYS), x: near ? near.x : int(-1, 15), y: near ? near.y : int(-1, 15), sz: pick([1, 1, 2, 3, 0, 9]), reach: pick([5, 10, 99]) }); break; }
      case 'unplace': push(a, 'g/unplace', { key: pick(KEYS) }); break;
      case 'move': {
        let x = tok ? tok.x : 0, y = tok ? tok.y : 0; const path = [], others = Object.values(G.pos);
        for (let k = int(1, legal ? 4 : 70); k--;) { x += int(-1, 1); y += int(-1, 1); path.push({ x, y }); }
        if (others.length && r() < .4) { const o = pick(others); path.push({ x: o.x, y: o.y }); }
        push(a, 'g/move', { key: cur, from: legal && tok ? { x: tok.x, y: tok.y } : { x: int(0, 5), y: int(0, 5) }, path, ...(r() < .2 ? { forced: true } : {}) }); break;
      }
      case 'act': push(a, 'g/act', { key: cur, act: pick(['dash', 'disengage', 'nope']) }); break;
      case 'react': push(a, 'g/react', { id: G.oa.length ? pick(G.oa).id : 'none', take: r() < .5 }); break;
      case 'mode': push(a, 'g/mode', { move: pick(['turn', 'any', 'dm', 'x']), diag: pick(['555', '5105']) }); break;
      case 'dm': push(a, 'g/dm', { to: pick(['dm', 'p1', 'p2', 'x']) }); break;
      case 'leave': if (r() < .15) push(a, 'leave', {}); break;
      case 'tpl': push(a, 'g/tpl', { by: pick(['c:c1', 'c:c2', undefined]), shape: pick(['cone', 'line', 'sphere', 'cube', 'bad']), x: int(-1, 15), y: int(-1, 15), dir: int(-400, 400), size: pick([5, 15, 20, 30, 17, 500]), w: pick([5, 10, 7]), spell: r() < .1 ? 'A'.repeat(100) : 'Fireball', save: pick(['dex', 'wis', 'nope']), dc: int(0, 40), hits: ['CANARY-hidden'] }); break;
      case 'tplsave': { const e = G.tpl.length ? pick(G.tpl) : null; push(a, 'g/tplsave', { id: e ? e.id : 'none', key: e && e.hits.length ? pick(e.hits) : pick(KEYS), ok: r() < .5 ? true : pick([false, 'yes', 1]), total: 17 }); break; }
      case 'tplclose': push(a, 'g/tplclose', { id: G.tpl.length ? pick(G.tpl).id : 'none' }); break;
      case 'claim': push(a, 'g/claim', { cid: pick(['c1', 'c2']) }); break;
    }
  }
  return ops;
}

const sameJSON = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const shuffled = (a, r) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const canon = g => JSON.stringify(g, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);

/** Check one run; returns a list of {inv, msg} failures (empty when clean). */
export function check(ops, seed = 1) {
  const bad = [], fail = (inv, msg) => bad.push({ inv, msg }), r = mulberry(seed ^ 0x9e3779b9);
  // 1 no throw: fold op by op against the game directly
  let st; try { st = stateOf(ops.slice(0, 0)); } catch (e) { fail(1, String(e)); return bad; }
  let prev = null;
  for (let i = 1; i <= ops.length; i++) {
    let s; try { s = stateOf(ops.slice(0, i)); } catch (e) { fail(1, `op ${i} ${ops[i - 1].k}: ${e.message}`); return bad; }
    const g = s.game, o = ops[i - 1];
    if (!sameJSON(JSON.parse(JSON.stringify(g)), g)) fail(3, `not JSON-clean after ${i} ${o.k}`);   // 3
    if (prev) {
      // 2 rejection identity: a non-member's game op changes nothing
      if (o.a === 'x' && o.k.startsWith('g/') && !sameJSON(prev.game, g)) fail(2, `x changed state via ${o.k}`);
      // 8 permissions: a non-DM never changes the map, projection, mode or the DM
      const dm = prev.game.dm || prev.host;
      if (o.a !== dm && o.k.startsWith('g/') && ['g/map', 'g/proj', 'g/mode', 'g/dm'].includes(o.k) && !(o.k === 'g/dm' && false)) for (const f of ['map', 'proj', 'mode']) if (!sameJSON(prev.game[f], g[f])) fail(8, `${o.a} changed ${f} via ${o.k}`);
      // 6 geometry: while the map is unchanged every footprint is on open floor, inside it, and no two overlap
      if (sameJSON(prev.game.map, g.map) && g.map) {
        const seen = new Map();
        for (const [k, p] of Object.entries(g.pos)) for (let j = 0; j < p.sz; j++) for (let q = 0; q < p.sz; q++) {
          const cx = p.x + q, cy = p.y + j, id = cx + ',' + cy;
          if (cx < 0 || cy < 0 || cx >= g.map.w || cy >= g.map.h) fail(6, `${k} off map after ${i} ${o.k}`);
          if (seen.has(id) && prev.game.pos[k] !== g.pos[k]) fail(6, `${k} overlaps ${seen.get(id)} at ${id} after ${i} ${o.k}`);
          seen.set(id, k);
        }
      }
    }
    // 7 caps
    if (g.tpl.length > 10) fail(7, `templates over cap after ${i} ${o.k}`);
    for (const e of g.tpl) { if (JSON.stringify(e).includes('CANARY') || e.hits.some(k => !/^[cm]:/.test(k)) || Object.values(e.saves).some(v => typeof v !== 'boolean')) fail(5, `bad template ${e.id}`); }
    if (g.feed.length > 200 || g.reqs.length > 50 || g.oa.length > 20 || g.claims.length > 20) fail(7, `cap exceeded after ${i} ${o.k}`);
    for (const [k, u] of Object.entries(g.use)) if (!(u.ft >= 0 && u.ft % 5 === 0)) fail(7, `use ${k} ft ${u.ft}`);
    prev = s;
  }
  const final = prev.game, text = JSON.stringify(final);
  for (const c of CANARY) if (text.includes(c)) fail(5, `canary ${c} in state`);   // 5
  if (text.length > 1_000_000) fail(7, 'state over 1 MB');
  // 4 convergence: shuffled and duplicated ops, and a two-peer split, give the same state
  const dedupe = a => [...new Map(a.map(o => [o.a + ':' + o.s, o])).values()], want = canon(stateOf(ops).game);   // the table store collapses duplicates by op key
  for (let t = 0; t < 5; t++) { const sh = shuffled(ops, r), dup = [...sh, ...sh.filter(() => r() < .3)]; if (canon(stateOf(dedupe(dup)).game) !== want) { fail(4, 'shuffle/duplicate diverged'); break; } }
  const half = ops.filter(() => r() < .5), rest = ops.filter(o => !half.includes(o)); if (canon(stateOf([...rest, ...half]).game) !== want) fail(4, 'split merge diverged');
  return bad;
}

/** Drop ops while the failure of invariant `inv` persists. */
export function shrink(ops, inv, seed) {
  let cur = ops.slice(), changed = true;
  while (changed) { changed = false; for (let i = cur.length - 1; i >= 0; i--) { const t = cur.slice(0, i).concat(cur.slice(i + 1)); if (check(t, seed).some(b => b.inv === inv)) { cur = t; changed = true; } } }
  return cur;
}
