/* PD-413: what a character can do right now, in one place: the palette on the strip shows it, and a spec checks it against the reducer. Pure (no DOM, no dice).
   legalActions(g, key, pd) -> [{id, group: 'action'|'bonus'|'free', label, ok, why, weight, ...data}]. Things that do not apply (no captive next to you) are left out; standard things that cannot be done now stay, with the reason. */
import { activeKey, isOut } from './encounter.js';
import { pickAttack, offHand } from './attack.js';
import { gap } from './range.js';
import { foesOf } from './bots.js';
import { plainName } from './npc.js';
import { kindAt } from '../map/grid.js';

const SPENT = 'Your action is used this turn.', BSPENT = 'Your bonus action is used this turn.';
const near = (p, o) => Math.max(o.x - (p.x + (p.sz || 1) - 1), p.x - o.x, o.y - (p.y + (p.sz || 1) - 1), p.y - o.y) <= 1;
const short = l => String(l || '').replace(/ (spell )?attack\b.*$/i, '');
export function legalActions(g, key, pd, want = {}) {
  const p = g.pos[key], e = g.enc; if (!p || !e || e.phase !== 'combat' || activeKey(g) !== key || isOut(g, key) || e.defeat) return [];
  const u = e.acts[key] || {}, use = (g.use || {})[key] || {}, out = [], add = (group, id, label, o = {}) => out.push({ id, group, label, ok: !o.why, why: o.why || '', weight: o.weight || 0, ...(o.data || {}) });
  const foes = foesOf(g, key).map(k => gap(p, g.pos[k])), close = foes.some(d => d <= 5), act = why => u.action ? SPENT : why || '';
  const a = pickAttack(g, key, pd, want), named = a.target ? a.target.slice(2) : '';
  add('action', 'attack', 'Attack', { why: act(a.why), weight: a.why ? 0 : 100, data: { hint: a.attack && !a.why ? `${short(a.attack.label)} on ${named}` : '' } });
  for (const l of g.loot || []) if (near(p, l) && l.kind === 'npc') add('action', 'free:' + l.id, `Free ${plainName(l.label)}`, { why: act(), weight: 80, data: { loot: l.id } });
  const ch = ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), hp = ch && ch.hp ? (ch.hp.cur ?? ch.hp.max) / ch.hp.max : 1;
  if (pd && pd.hasPotion && ch && pd.hasPotion(ch.id)) add('action', 'potion', 'Drink potion', { why: act(hp >= 1 ? 'You are at full HP.' : ''), weight: hp <= 0.5 ? 90 : 20 });
  add('action', 'disengage', 'Disengage', { why: act(use.dis ? 'You have already disengaged.' : ''), weight: close ? 60 : 5 });
  add('action', 'dash', 'Dash', { why: act(use.dash ? 'You have already dashed.' : ''), weight: a.why && !close ? 70 : 10 });
  const off = offHand(g, key, pd)[0], two = off ? pickAttack(g, key, pd, want, true) : null;
  if (off) add('bonus', 'offhand', `Off-hand: ${off.name}`, { why: two.why || '', weight: two.why ? 0 : 95 });
  else if (pd && pd.handsOf && (pd.handsOf(key.slice(2)) || []).filter(h => h.kind === 'weapon' && h.state === 'held' && h.light && !h.ranged).length > 1) add('bonus', 'offhand', 'Off-hand attack', { why: u.bonus ? BSPENT : 'Attack with one light weapon first.' });
  for (const l of g.loot || []) if (near(p, l) && l.kind !== 'npc') add('free', 'take:' + l.id, `Take ${l.label || 'the reward'}`, { weight: 75, data: { loot: l.id } });
  if (g.map) for (let y = p.y - 1; y <= p.y + (p.sz || 1); y++) for (let x = p.x - 1; x <= p.x + (p.sz || 1); x++) {
    if (x < 0 || y < 0 || x >= g.map.w || y >= g.map.h) continue; const k = kindAt(g.map, x, y), what = { D: ['open', 'Open the door'], O: ['close', 'Close the door'], L: ['unlock', 'Try the lock'] }[k]; if (!what) continue;
    const blocked = k === 'O' && Object.values(g.pos).some(q => x >= q.x && x < q.x + (q.sz || 1) && y >= q.y && y < q.y + (q.sz || 1)), sent = (g.dreq || []).some(r => r.key === key && r.x === x && r.y === y);
    add('free', `door:${x},${y}`, `${what[1]} at ${x},${y}`, { why: blocked ? 'Someone is standing in the doorway.' : sent ? 'Asked: waiting for the DM\'s device.' : '', weight: k === 'D' ? 40 : 3, data: { door: { act: what[0], x, y } } });
  }
  return out;
}
/** The few to show at once: the likeliest that can be done now, and always Attack while the action is unspent (it says itself why it cannot be made). The rest is behind More. */
export function likeliest(list, n = 3) {
  const out = list.filter(a => a.ok && a.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, n), atk = list.find(a => a.id === 'attack' && a.why !== SPENT);
  return !atk || out.includes(atk) ? out : [...out.slice(0, n - 1), atk];
}
