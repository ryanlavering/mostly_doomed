/* MD-141: which spell a bot casts, and on whom, under rules that count actions (their spells say `acts` or `ways`, src/spellcast.js). Pure: no dice, no DOM. */
import { spellTargets, diceAt, originOk, manyAt } from './spells.js';
import { targets } from '../map/template.js';
import { clear, distOf, gap } from './range.js';
import { foesOf, alliesOf } from './bots.js';
import { spellsOn } from './boons.js';
import { valsOf } from './stance.js';

const average = dice => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice || ''); return m ? m[1] * (+m[2] + 1) / 2 + +(m[3] || 0) : 0; };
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
/** The best cast from where `key` stands with `acts` actions left: {spell, at, acts, dmg, on: [foes], area?}, and its `worth`; null when nothing reaches. A slot has to be worth it; no friend is caught in an area. */
export function bestCast(g, key, spells, { acts = 3, hp = {}, focus = '', immune = () => false, tough = () => false } = {}) {
  let best = null; const foes = foesOf(g, key), try1 = c => { if (!best || c.worth > best.worth + 1e-9) best = c; };
  for (const s of spells || []) {
    if (s.level > 0 && !s.slots.length) continue;
    const at = s.level ? s.slots[0] : 0, price = at ? 2 + at : 0;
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
