/* MD-141: which spell a bot casts, and on whom, under rules that count actions (their spells say `acts` or `ways`, src/spellcast.js). Pure: no dice, no DOM. */
import { bedtime } from './clock.js';
import { houseRule } from './allow.js';
import { spellTargets, diceAt, originOk, manyAt } from './spells.js';
import { targets } from '../map/template.js';
import { clear, distOf, gap } from './range.js';
import { awake as foesOf, alliesOf } from './bots.js';   // MD-206: nobody casts on a foe who sleeps while others are up
import { spellsOn, drowsy, BOONS } from './boons.js';
import { valsOf } from './stance.js';
import { marksOn } from './conds.js';
import { spared } from './mire.js';

export const average = dice => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice || ''); return m ? m[1] * (+m[2] + 1) / 2 + +(m[3] || 0) : 0; };
/** What two Strikes with this attack bonus are worth against a middling foe, the second one 5 worse. */
export const strikeWorth = bonus => { const p = b => Math.max(.05, Math.min(.95, (b + 5) / 20)); return 6 * (p(bonus || 0) + p((bonus || 0) - 5)); };
/** The areas worth looking at: a cone from the corner of one's own square in eight directions, a burst round every corner of a foe that is in reach and in sight. */
function areas(g, key, s) {
  const p = g.pos[key], n = p.sz || 1, D = distOf(g);
  if (!s.range) return Array.from({ length: 8 }, (_, i) => { const dir = i * 45, r = dir * Math.PI / 180; return { shape: s.shape, x: p.x + (Math.cos(r) >= -1e-9 ? n : 0), y: p.y + (Math.sin(r) >= -1e-9 ? n : 0), dir, size: s.size }; });
  const out = new Map();
  for (const k of foesOf(g, key)) { const f = g.pos[k], z = f.sz || 1; if (clear(g.map, p, f, D)) for (const x of [f.x, f.x + z]) for (const y of [f.y, f.y + z]) if (originOk(p, s, x, y)) out.set(x + ',' + y, { shape: s.shape, x, y, dir: 0, size: s.size }); }
  return [...out.values()];
}
const HARM = { paralyzed: 16, stunned: 16, blinded: 7, restrained: 6, frightened: 5, poisoned: 5 }, LAID = { command: 8, blindness: 7 };   // MD-233: a lost turn, a hero who cannot see
/** MD-150: where a breath weapon does the most from where `key` stands: {spell, area, on, worth}, or null. Never over one of its own, over somebody lying there, or through a wall. `worth` is in points of damage; a condition that is there already is worth nothing. */
export function bestArea(g, key, list, { immune = () => false } = {}) {
  let best = null; const p = g.pos[key], n = p.sz || 1, foes = foesOf(g, key), D = distOf(g), deg = (x, y) => (Math.round(Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  const dead = k => ((g.dying || {})[k] || {}).st === 'dead' || !!(g.enc && g.enc.down && g.enc.down[k]), at = [[0, 0], [n, 0], [0, n], [n, n]].map(([x, y]) => ({ x: p.x + x, y: p.y + y }));
  for (const s of list) for (const o of at) for (const dir of new Set([0, 45, 90, 135, 180, 225, 270, 315, ...foes.map(k => deg(g.pos[k].x + (g.pos[k].sz || 1) / 2 - o.x, g.pos[k].y + (g.pos[k].sz || 1) / 2 - o.y))])) {
    const area = { shape: s.shape, x: o.x, y: o.y, dir, size: s.size, ...(s.w ? { w: s.w } : {}) }, hit = targets(area, g.pos).filter(k => !dead(k)); if (!hit.length || !hit.every(k => foes.includes(k) && clear(g.map, p, g.pos[k], D))) continue;
    const on = hit.filter(k => s.cond ? !valsOf(g, k)[s.cond] && !marksOn(g, k)[s.cond] : !immune(k, s.type)), worth = on.length * (s.cond ? HARM[s.cond] || 4 : average(s.dmg) * (s.half ? .8 : .6)) - (s.price || 0); if (on.length && (!best || worth > best.worth + 1e-9)) best = { spell: s, area, on, worth };
  }
  return best;
}
/** MD-220 (owner, 2026-12-30): a night's sleep is far off, so what is a slot worth keeping now? 1 = spend it as ever: at night, without a clock, by the house rule, or in a fight that is not going well. 2 = nobody is down, the party has most of its hit points and at least as many as the foes have left. */
export function thriftOf(g, points) {
  if (houseRule(g, 'nights') === 'spent' || !g.clock || bedtime(g.clock).night || !g.enc || g.enc.phase !== 'combat') return 1;
  const ours = Object.values(g.cards || {}).filter(c => !c.away && g.pos['c:' + c.card.cid] && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').map(c => c.card), foes = Object.keys(g.pos).filter(k => k[0] === 'm' && !(g.enc.down || {})[k]);
  if (!ours.length || ours.some(c => (g.dying || {})['c:' + c.cid])) return 1;
  const cur = ours.reduce((n, c) => n + ((c.hp || {}).cur || 0), 0), max = ours.reduce((n, c) => n + ((c.hp || {}).max || 0), 0); return cur >= max * .6 && foes.reduce((n, k) => n + (points[k] || 0), 0) <= cur ? 2 : 1;
}
/** MD-204: the damage spells a hero of rules without counted actions may cast with the action, as bestSpell wants them; `price` = what a slot is worth keeping, in points of damage. `spare`: slots may be spent. */
export function heroHarm(spells, attacks, spare = true, thrift = 1) {
  return (spells || []).filter(s => s.time === 'action' && !s.acts && !s.ways && !s.conc && !s.boon && !s.innate && (s.level ? spare && s.slots.length : true)).map(s => {
    const row = s.kind === 'attack' ? (attacks || []).find(a => a.key === s.key) : null, at = s.level ? s.slots[0] : 0;
    if (s.kind === 'attack' ? !row || !s.level : !['save', 'sure', 'area'].includes(s.kind)) return null;   // a cantrip that rolls to hit is among the attacks
    return { ...s, at, price: at ? (2 + 2 * at) * thrift : 0, dmg: diceAt(s.dmg || (row && row.dmg), s, at), ...(row ? { bonus: row.bonus || 0, type: row.type, touch: !row.ranged && !row.range } : {}) };
  }).filter(s => s && average(s.dmg) > 0);
}
/** MD-207: what one of these on a single tough foe is worth, in points of damage: so much, and so much more for each friend who can use it; with the save it gets. */
const HOLDS = { 'hold-person': [6, 3], 'hold-monster': [6, 3], laughter: [4, 2], blindness: [3, 1.5], command: [3, 1] };
/** MD-206: the spells that hinder everybody in an area (they name what they leave: `boon`). One needs concentration that is free. */
export const heroHinder = (spells, spare = true, thrift = 1) => (spells || []).filter(s => spare && (s.kind === 'area' ? s.boon : HOLDS[s.boon] && s.save) && s.time === 'action' && !s.acts && !s.innate && !s.ends && s.slots.length).map(s => ({ ...s, at: s.slots[0], price: (2 + 2 * s.slots[0]) * thrift, ...(s.dmg ? { dmg: diceAt(s.dmg, s, s.slots[0]) } : {}) }));
/** MD-232: a monster's, from foeSpells. */
export const foeHinder = casts => casts.filter(s => s.kind === 'area' && s.boon).map(s => ({ ...s, price: 2 + 2 * Math.max(1, s.at) }));
/** Where one of them does the most: {spell, area, on, worth}, or null; `worth` in points of damage. Early in a fight, on two foes or a tough one, and never over a friend. `points`: hit points of the foes that can fall asleep. */
export function bestHinder(g, key, list, { hp = {}, points = {}, immune = () => false, tough = () => false } = {}) {
  let best = null; const foes = foesOf(g, key), side = Math.min(5, 1 + alliesOf(g, key).length); if (!g.enc || g.enc.round > 3) return null;
  for (const s of list) if (s.kind === 'boon') {   // MD-207
    const [base, each] = HOLDS[s.boon], c = BOONS[s.boon].conds[0], on = spellTargets(g, key, s).map(x => x.k).filter(k => foes.includes(k) && tough(k) && (hp[k] ?? 1) > .5 && !immune(k, c) && !Object.keys(spellsOn(g, k)).some(n => (BOONS[n] || {}).conds)).sort((a, b) => (points[b] || 0) - (points[a] || 0)).slice(0, manyAt(s, s.at)), worth = on.length * (base + each * side) - s.price;
    if (on.length && worth > (best ? best.worth + 1e-9 : 0)) best = { spell: s, on, worth };
  } else for (const a of areas(g, key, s)) {
    const hit = targets(a, g.pos).filter(k => ((g.dying || {})[k] || {}).st !== 'dead' && !(g.enc.down && g.enc.down[k] && k[0] === 'm')); if (!hit.length || !hit.every(k => foes.includes(k))) continue;
    const fresh = hit.filter(k => !spellsOn(g, k)[s.boon] && !spared(g, k, s.boon));   // MD-209: no web for spiders
    let on, worth;
    if (s.boon === 'sleep') { on = drowsy(fresh.filter(k => points[k] > 0).map(k => ({ k, hp: points[k] })), Math.floor(average(s.dmg))); worth = .8 * on.reduce((n, k) => n + points[k], 0); }
    else { on = fresh.filter(k => (hp[k] ?? 1) > .35 && !(BOONS[s.boon].esc && immune(k, 'restrained'))); if (on.length < 2 && !(on.length && tough(on[0]))) continue; worth = on.length * .9 * (BOONS[s.boon].esc ? 2 + 1.2 * side : 1.3 * side); }
    if (on.length && worth - s.price > (best ? best.worth + 1e-9 : 0)) best = { spell: s, area: a, on, worth: worth - s.price };
  }
  return best;
}
/** MD-167: the spell of a monster that does the most from where it stands: {spell, on, worth, area?}, or null; `worth` as for a breath weapon. */
export function bestSpell(g, key, list, { hp = {}, focus = '', immune = () => false } = {}) {
  const p = g.pos[key], D = distOf(g), foes = foesOf(g, key), close = foes.some(k => gap(p, g.pos[k], D) <= 5), own = list.filter(s => s.kind === 'area' && !s.range); let best = own.length ? bestArea(g, key, own, { immune }) : null; const try1 = c => { if (!best || c.worth > best.worth + 1e-9) best = c; };
  for (const s of list) {
    if (!['attack', 'save', 'sure', 'area'].includes(s.kind)) continue;   // MD-196: healing and the weapon in the air are planned apart (bots.js)
    if (s.kind === 'area') { if (s.range) for (const a of areas(g, key, s, foes)) { const hit = targets(a, g.pos).filter(k => ((g.dying || {})[k] || {}).st !== 'dead' && !(g.enc && g.enc.down && g.enc.down[k] && k[0] === 'm')), on = hit.filter(k => !immune(k, s.type)); if (on.length && hit.every(k => foes.includes(k))) try1({ spell: s, area: a, on, worth: on.length * average(s.dmg) * (s.half ? .8 : .6) - (s.price || 0) }); } continue; }
    const each = s.kind === 'attack' ? average(s.dmg) * Math.max(.05, Math.min(.95, (s.bonus + 5) / 20)) * (close && !s.touch ? .6 : 1) : s.kind === 'sure' ? average(s.dmg) : (s.dmg ? average(s.dmg) * (s.half ? .8 : .6) : 0) + (s.cond ? (HARM[s.cond] || 4) * .6 : 0) + (s.boon ? (LAID[s.boon] || 4) * .6 : 0);
    if (s.boon && (!g.enc || g.enc.round > 3)) continue;   // as with the spells that hinder a group: early in a fight
    const k = foes.filter(k => gap(p, g.pos[k], D) <= s.range && clear(g.map, p, g.pos[k], D) && !immune(k, s.type || s.cond) && !(s.cond && (valsOf(g, k)[s.cond] || marksOn(g, k)[s.cond])) && !(s.boon && Object.keys(spellsOn(g, k)).some(n => (BOONS[n] || {}).conds))).sort((a, b) => (b === focus) - (a === focus) || (hp[a] ?? 1) - (hp[b] ?? 1) || gap(p, g.pos[a], D) - gap(p, g.pos[b], D) || (a < b ? -1 : 1))[0];
    if (k) try1({ spell: s, on: [k], worth: each - (s.price || 0) });
  }
  return best;
}
/** The best cast from where `key` stands with `acts` actions left: {spell, at, acts, dmg, on: [foes], area?}, and its `worth`; null when nothing reaches. A slot has to be worth it; no friend is caught in an area. */
export function bestCast(g, key, spells, { acts = 3, hp = {}, focus = '', immune = () => false, tough = () => false, thrift = 1 } = {}) {
  let best = null; const foes = foesOf(g, key), try1 = c => { if (!best || c.worth > best.worth + 1e-9) best = c; };
  for (const s of spells || []) {
    if (s.level > 0 && !s.slots.length) continue;
    const at = s.level ? s.slots[0] : 0, price = at ? (2 + at) * thrift : 0;
    for (const w of s.ways || [{ acts: s.acts, dmg: s.dmg }]) {
      if (!(w.acts <= acts)) continue;
      const dmg = diceAt(w.dmg, s, at), each = average(dmg) * (s.kind === 'attack' ? Math.max(.05, Math.min(.95, (s.bonus + 5) / 20)) * 1.15 : s.save ? .75 : 1), base = { spell: s, at, acts: w.acts, dmg }, worth = n => n * each - price - (w.acts - 2);   // an action more is worth about a point
      const early = !!g.enc && g.enc.round <= 3, pals = alliesOf(g, key).filter(k => !((g.npcs || {})[k] && g.npcs[k].mode !== 'fight'));
      if (s.kind === 'boon') { const near = pals.filter(k => gap(g.pos[key], g.pos[k], distOf(g)) <= 15).length; if (s.boon === 'blessing' && early && near > 1 && !spellsOn(g, key).blessing) try1({ ...base, on: [key], worth: 3.5 * near - price }); continue; }   // two Strikes a round for each friend, one in ten or so turned into a hit or a critical, over three or four rounds
      if (s.leaves) { const k = early && spellTargets(g, key, s).map(x => x.k).find(k => tough(k) && !immune(k, s.leaves) && (hp[k] ?? 1) > .6 && !valsOf(g, k).frightened); if (k) try1({ ...base, on: [k], worth: 1.5 + 2.5 * Math.min(4, pals.length) - price }); continue; }   // a tough foe, still fresh: for a round each friend's two Strikes gain about 1.6 on the die, and it hits less
      if (s.kind === 'area') { for (const a of areas(g, key, s)) { const hit = targets(a, g.pos).filter(k => (g.dying || {})[k]?.st !== 'dead' && !(k[0] === 'm' && !foes.includes(k))), on = hit.filter(k => foes.includes(k) && !immune(k, s.type)); if (on.length && hit.every(k => foes.includes(k))) try1({ ...base, area: a, on, worth: worth(on.length) }); } continue; }
      if (!['save', 'sure', 'attack'].includes(s.kind)) continue;
      const on = spellTargets(g, key, s).filter(x => !immune(x.k, s.type)).sort((a, b) => (b.k === focus) - (a.k === focus) || (hp[a.k] ?? 1) - (hp[b.k] ?? 1) || a.d - b.d || (a.k < b.k ? -1 : 1)).slice(0, manyAt(s, at)).map(x => x.k);
      if (on.length) try1({ ...base, on, worth: worth(on.length) });
    }
  }
  return best && best.worth > 0 ? best : null;
}
