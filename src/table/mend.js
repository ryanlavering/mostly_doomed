/* MD-140: healing that takes one, two or three actions (the kind `mend`: the second edition's Heal, rulesets/pf2/heal.js). Whom it reaches, what it costs, and how it is done; no DOM.
   A way = {acts, range, dice, all?}. What it `harms` (the undead) saves against it, on a template of its own (castrun.js); `all` reaches every creature near, so living foes are healed as well. */
import { gap, clear, distOf } from './range.js';
import { out, nameOf, powerWhy, payActs } from './powers.js';
import { areaFor } from './burst.js';

const kindOf = (pd, k) => ((pd && pd.monsterInfo && pd.monsterInfo(k.slice(2).replace(/\s+\d+$/, ''))) || {}).kind;
export const isMend = p => p.kind === 'mend';
/** Are there `n` actions left for it? Between fights nobody counts. */
export const affords = (g, key, n) => !g.enc || g.enc.phase !== 'combat' || !!payActs(g, key, n);
/** Whom one way reaches: [{k, d, foe}], friends first, nearest first; never the dead. Foes: those it harms, and with `all` also those it heals. */
export function mendTargets(g, key, p, way, pd) {
  const here = g.pos[key]; if (!here) return [];
  return Object.keys(g.pos).filter(k => k[0] === 'm' ? !out(g, k) && (kindOf(pd, k) === p.harms || (way.all && kindOf(pd, k) !== 'construct')) : ((g.dying || {})[k] || {}).st !== 'dead')
    .map(k => ({ k, foe: k[0] === 'm', d: k === key ? 0 : gap(here, g.pos[k], distOf(g)) })).filter(x => x.k === key || (x.d <= way.range && (!g.map || clear(g.map, here, g.pos[x.k], distOf(g)))))
    .sort((a, b) => a.foe - b.foe || a.d - b.d || (a.k < b.k ? -1 : 1));
}
/** Why it cannot be used now, or ''. */
export const mendWhy = (g, key, p, way = p.ways[0]) => powerWhy(g, key, p) || (affords(g, key, way.acts) ? '' : `Takes ${way.acts} actions.`);
/** Use it: pay, tell, heal the friends (`heal(k, n, words)`) and lay the saves of those it harms. Returns why not, or ''. */
export function doMend(t, g, key, p, { acts = 1, on = key, pd, heal, roll }) {
  const way = p.ways.find(w => w.acts === acts); if (!way) return 'That cannot be used now.';
  const why = mendWhy(g, key, p, way), all = mendTargets(g, key, p, way, pd), list = way.all ? all : all.filter(x => x.k === on); if (why) return why; if (!list.length) return `${nameOf(g, on)} is out of reach.`;
  if (!(pd.usePower(key.slice(2), p.id, 1) || {}).ok) return 'That cannot be used now.';
  t.submit('g/power', { key, kind: 'mend', name: p.name, acts });
  const n = roll(way.dice), words = `${p.name}, ${acts} action${acts > 1 ? 's' : ''}`;
  for (const x of list) {
    if (!x.foe) { heal(x.k, n, words); continue; }
    const harm = kindOf(pd, x.k) === p.harms, base = { ...areaFor(g.pos[x.k], { r: 0 }), by: key, spell: p.name, on: x.k, dmg: p.harm, type: p.type, auto: true, n: way.all ? n : roll(p.harm) };
    t.submit('g/tpl', harm ? { ...base, save: p.save, dc: p.dc, half: true } : { ...base, mend: true });
  }
  return '';
}
