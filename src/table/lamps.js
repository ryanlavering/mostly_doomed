/* MD-102 (owner, 2026-12-25): "For caves, the players either need a torch or other lighting item, a lighting cantrip/spell, dark vision". Pure (no DOM).
   A map is dark when its mood says so (scenetables.js) and the house rule leaves it on. g.lamps = {'c:<cid>': {kind, until?}}: what a character has burning, public; it goes with them from place to place and ends with its time.
   A monster's token carries what the table needs: pos[key].dv = how far it sees in the dark in feet, pos[key].lamp = the light it holds. What sheds light and who sees in the dark is the rule set's (light.js there). */
import { seenByLantern } from '../map/lamppost.js';   // MD-297
import { litCells, allSeeInDark, seesToken, isLit } from '../map/light.js';
import { seesOn, farInLight } from '../map/scenetables.js';
import { kindAt } from '../map/grid.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { houseRule } from './allow.js';
import { out, nameOf } from './powers.js';
import { tell } from './events.js';

const FT = 5, rules = g => rulesetOfTable(g).light, cardOf = (g, k) => (Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {}).card;
export const isDark = (g, map = g.map) => !!(map && map.mood && map.mood.dark) && houseRule(g, 'dark') === 'on' && Object.keys(rules(g).LAMPS).length > 0;
/** How far `key` sees in the dark, in squares. */
export function darkSight(g, key, p = (g.pos || {})[key] || {}) {
  if (!key) return 0; if (key[0] === 'c') return ((cardOf(g, key) || {}).dv || 0) / FT;
  return (Number.isInteger(p.dv) ? p.dv : key[0] === 'm' ? rules(g).monsterSight(key.slice(2)) : 0) / FT;
}
const lampAt = (g, kind, p) => { const L = rules(g).LAMPS[kind]; return L ? { x: p.x, y: p.y, sz: p.sz || 1, bright: L.bright / FT, dim: L.dim / FT, kind } : null; };
/** What `key` has burning, or ''. */
export const lampOf = (g, key, p = (g.pos || {})[key]) => key[0] === 'c' ? ((g.lamps || {})[key] || {}).kind || '' : (!out(g, key) && p && p.lamp) || '';
/** Every light on the map. `list` = tokens [{key, x, y, sz, lamp?}] that stand somewhere else than g.pos says, or are not on it (hidden ones, on the DM's device only). */
export function lampsOn(g, list = []) {
  const all = { ...(g.pos || {}) }; for (const p of list) if (p.key) all[p.key] = p;
  return Object.entries(all).map(([k, p]) => { const kind = !p.in && lampOf(g, k, p); const l = kind && lampAt(g, kind, p); return l ? { ...l, key: k } : null; }).filter(Boolean);   // MD-186: no light gets out of a belly
}
export const partyOn = g => Object.entries(g.pos || {}).filter(([k]) => k[0] === 'c').map(([key, p]) => ({ key, ...p }));
/** How the squares of a dark map are seen from `eyes` ([{key, x, y, sz}]): Map 'x,y' -> 'lit' | 'dark' | 'touch'. `more`: further lights, as in lampsOn. */
export function darkView(g, map, eyes, { secret = new Set(), more = [] } = {}) {
  const lit = litCells(map, lampsOn(g, [...eyes, ...more]), secret);
  return allSeeInDark(map, eyes.map(v => ({ ...v, dv: darkSight(g, v.key, v) })), lit, { radius: seesOn(map), secret });
}
/** What `eyes` see of a map, as a Set of 'x,y': on a lit one as far as the day and the weather allow. */
export const seenFrom = (g, map, eyes, o = {}) => isDark(g, map) ? new Set(darkView(g, map, eyes, o).keys()) : seenByLantern(map, eyes, { radius: seesOn(map), far: farInLight(map), ...(o.secret ? { secret: o.secret } : {}) });
/** The squares a dark, published map shows as known that nobody sees now. */
export function outOfLight(g, eyes = partyOn(g)) {
  const o = new Set(); if (!eyes.length) return o; const now = darkView(g, g.map, eyes);
  for (let y = 0; y < g.map.h; y++) for (let x = 0; x < g.map.w; x++) if (kindAt(g.map, x, y) !== 'u' && !now.has(x + ',' + y)) o.add(x + ',' + y); return o;
}
/** Does `a` see `b` where they stand? Always, but in the dark. */
export function seesIn(g, a, b) { const p = (g.pos || {})[a], q = (g.pos || {})[b]; return !p || !q || !isDark(g) || seesToken(g.map, { ...p, dv: darkSight(g, a) }, q, lampsOn(g), { radius: Math.max(seesOn(g.map), 24) }); }
/** What the dark does to an attack: {adv: [why], dis: [why]}. */
export const darkEdges = (g, key, target) => isDark(g) ? rules(g).edges({ me: nameOf(g, key), it: nameOf(g, target), sees: seesIn(g, key, target), seen: seesIn(g, target, key) }) : { adv: [], dis: [] };
/** Stands in the dark and sees no farther than its hands. */
export const blindHere = (g, key) => { const p = (g.pos || {})[key]; return !!p && isDark(g) && !darkSight(g, key) && !isLit(g.map, p.x, p.y, lampsOn(g)); };

/** MD-108: are torches counted here? By the house rule: where the scene was made on Doomed (the default), always, or never. */
export const fuelCounts = g => { const r = houseRule(g, 'torch'); return r === 'count' || r === 'doom' && !!(g.map && g.map.mood && g.map.mood.fuel); };
/** What a character could light now: [{kind, name, why}]. `has` = {spell(name), hand, fuel(name): how many}: from the sheet. */
export const lampChoices = (g, key, has) => Object.entries(rules(g).LAMPS).filter(([, L]) => !L.spell || has.spell(L.spell)).map(([kind, L]) => ({ kind, name: L.name, why: L.hand && !has.hand ? 'Free a hand first.' : L.item && fuelCounts(g) && !(has.fuel && has.fuel(L.item) > 0) ? `No ${L.item.toLowerCase()} left: merchants and inns sell them.` : '' }));
/** Who of the party lights something now: {key, kind} or null. One good light serves everybody; the belt lamp is for whoever has no other way. `may(key)`: this device plays it; `has(key)` as above. */
export function whoLights(g, may, has) {
  if (!isDark(g)) return null; const L = rules(g).LAMPS, up = partyOn(g).filter(p => !out(g, p.key)), needy = up.filter(p => !darkSight(g, p.key)); if (!needy.length) return null;
  const small = k => L[k].bright < 10, good = up.filter(p => { const k = lampOf(g, p.key); return k && L[k] && !small(k); }), far = p => !good.some(q => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 8), want = good.length ? needy.filter(p => far(p) && blindHere(g, p.key)) : up;
  const can = want.filter(p => may(p.key) && !lampOf(g, p.key)).flatMap(p => lampChoices(g, p.key, has(p.key)).filter(c => !c.why).map(c => ({ key: p.key, kind: c.kind })));
  const best = can.find(c => L[c.kind].spell) || can.find(c => !small(c.kind)); if (best) return best;
  return can.find(c => small(c.kind) && !darkSight(g, c.key) && blindHere(g, c.key)) || null;
}

/** g/lamp {key, kind}: lights it (in a fight that is the turn's action); without a kind it is put out. */
export function reduceLamps(g, op, h) {   // h: {dm, owns, active}
  switch (op.k) { case 'g/lamp': return setLamp(g, op, h); default: return undefined; }
}
function setLamp(g, op, h) {
  const d = op.d && typeof op.d === 'object' ? op.d : {}, key = d.key, L = rules(g).LAMPS, was = (g.lamps || {})[key];
  if (typeof key !== 'string' || key[0] !== 'c' || !cardOf(g, key) || !(op.a === h.dm || h.owns(g, op.a, key)) || out(g, key)) return g;
  if (!d.kind) { if (!was) return g; const { [key]: _x, ...lamps } = g.lamps; return tell({ ...g, lamps }, `${nameOf(g, key)} puts out ${(L[was.kind] || { name: 'the light' }).name}.`, { k: 'power', a: key, w: `puts out ${(L[was.kind] || { name: 'the light' }).name}` }); }
  if (!Object.hasOwn(L, d.kind) || (was && was.kind === d.kind)) return g; let enc = g.enc;
  if (enc && enc.phase === 'combat' && !enc.defeat) { const T = rulesetOfTable(g).turn, next = h.active(g) === key ? T.take(enc.acts[key] || T.unspent(), 'action') : null; if (!next) return g; enc = { ...enc, acts: { ...enc.acts, [key]: next } }; }
  const k = L[d.kind]; return tell({ ...g, enc, lamps: { ...(g.lamps || {}), [key]: { kind: d.kind, ...(g.clock ? { until: g.clock.t + k.lasts } : {}) } } }, `${nameOf(g, key)} ${k.says}.`, { k: 'power', a: key, w: k.says });
}
/** After every op: what has burnt out is gone, and what belonged to somebody no longer here. */
export function runLamps(n) {
  const all = Object.entries(n.lamps || {}); if (!all.length) return n;
  const gone = all.filter(([k, l]) => !cardOf(n, k) || (n.clock && Number.isFinite(l.until) && n.clock.t >= l.until)); if (!gone.length) return n;
  let o = { ...n, lamps: Object.fromEntries(all.filter(([k]) => !gone.some(([x]) => x === k))) };
  if (isDark(n)) for (const [k, l] of gone) if (cardOf(n, k)) { const L = rules(n).LAMPS[l.kind], w = L && L.spell ? 'light spell ends' : 'light burns out'; o = tell(o, `${nameOf(n, k)}'s ${w}.`, { k: 'power', a: k, w }); }
  return o;
}
/** As a snapshot brings it back, checked. */
export const cleanLamps = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, l]) => /^c:.{1,38}$/.test(k) && l && typeof l.kind === 'string').slice(0, 20).map(([k, l]) => [k, { kind: l.kind.slice(0, 12), ...(Number.isFinite(l.until) ? { until: l.until } : {}) }]));
