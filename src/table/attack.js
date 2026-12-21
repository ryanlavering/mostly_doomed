/* PD-348 run 5 (friction 009): the person playing a character attacks from the Now strip. The nearest foe in reach of the character's own attack is rolled against its AC and, on a hit, damage is rolled
   and applied, exactly as a bot's attack is (botrun.playTurn does the work), then the action is marked used. */
import { foesOf } from './bots.js';
import { meOf, playTurn } from './botrun.js';

const gap = (a, b) => Math.max(0, Math.max(Math.abs(a.x - b.x) - ((a.x < b.x ? (a.sz || 1) : (b.sz || 1)) - 1), Math.abs(a.y - b.y) - ((a.y < b.y ? (a.sz || 1) : (b.sz || 1)) - 1))) * 5;

/** The attack and target the Attack button would use, or {why} when there is none. */
export function pickAttack(g, key, pd) {
  const me = meOf(g, key, pd), foes = foesOf(g, key).map(k => ({ k, d: gap(g.pos[key], g.pos[k]) })).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1));
  const atks = (me.attacks || []).filter(a => a.damageKey);
  if (!atks.length) return { why: 'This character has no attack on the sheet.' };
  if (!foes.length) return { why: 'No foe to attack.' };
  for (const f of foes) { const a = atks.find(x => f.d <= (x.reach || 5) && !x.ranged) || atks.find(x => x.ranged && f.d <= (x.range || 60)); if (a) return { attack: a, target: f.k }; }
  return { why: `Nothing in reach: the nearest foe is ${foes[0].d} ft away.` };
}

export function attackNow(t, g, key, pd, say = () => {}) {
  const p = pickAttack(g, key, pd);
  if (p.why) { say(p.why); return false; }
  playTurn(t, g, key, pd, { say, steps: [{ t: 'attack', target: p.target, attack: p.attack.key }] });
  return true;
}
