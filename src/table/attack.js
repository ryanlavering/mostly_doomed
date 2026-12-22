/* PD-348 run 5 (friction 009): the person playing a character attacks from the Now strip. The nearest foe in reach of the character's own attack is rolled against its AC and, on a hit, damage is rolled
   and applied, exactly as a bot's attack is (botrun.playTurn does the work), then the action is marked used. */
import { foesOf } from './bots.js';
import { meOf, playTurn } from './botrun.js';
import { gap, whyNot } from './range.js';


/** The attack and target the Attack button would use, or {why} when there is none. */
export function pickAttack(g, key, pd) {
  const me = meOf(g, key, pd), foes = foesOf(g, key).map(k => ({ k, d: gap(g.pos[key], g.pos[k]) })).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1));
  const atks = (me.attacks || []).filter(a => a.damageKey);
  const hv = key[0] === 'c' && pd && pd.handsOf ? pd.handsOf(key.slice(2)) || [] : [], ch = ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2));
  if (hv.some(x => x.kind === 'weapon') && !hv.some(x => x.kind === 'weapon' && x.state === 'held') && !/monk/i.test((ch && ch.class) || '')) return { why: 'Nothing in your hands: draw a weapon first (Weapons, above).' };   // PD-365: only weapons in hand attack
  if (!atks.length) return { why: 'This character has no attack on the sheet.' };
  if (!foes.length) return { why: 'No foe to attack.' };
  const can = (f, x) => !whyNot(g.map, g.pos[key], g.pos[f.k], x);
  for (const f of foes) { const a = atks.find(x => !x.ranged && f.d <= (x.reach || 5) && can(f, x)) || atks.find(x => can(f, x)); if (a) return { attack: a, target: f.k }; }
  if (atks.some(x => /wall/.test(whyNot(g.map, g.pos[key], g.pos[foes[0].k], x) || ''))) return { why: 'No clear line to the nearest foe: a wall or a closed door is in the way.' };
  return { why: `Nothing in reach: the nearest foe is ${foes[0].d} ft away.` };
}

export function attackNow(t, g, key, pd, say = () => {}) {
  const p = pickAttack(g, key, pd);
  if (p.why) { say(p.why, true); return false; }   // true: for this person only, not the table's event list
  playTurn(t, g, key, pd, { say, steps: [{ t: 'attack', target: p.target, attack: p.attack.key }] });
  return true;
}
