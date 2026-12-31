/* PD-413: what a character can do right now, in one place: the palette on the strip shows it, and a spec checks it against the reducer. Pure (no DOM, no dice).
   legalActions(g, key, pd) -> [{id, group: 'action'|'bonus'|'free', label, ok, why, weight, ...data}]. Things that do not apply (no captive next to you) are left out; standard things that cannot be done now stay, with the reason. */
import { keyFor, keyName } from './keys.js';
import { isChannel, channelWhy, turnable } from './channel.js';
import { isMend, mendWhy, mendTargets } from './mend.js';
import { activeKey, isOut, reactionSpent } from './encounter.js';
import { pickAttack, offHand } from './attack.js';
import { gap, rangeOf, distOf } from './range.js';
import { spellWhy, costText } from './spells.js';
import { beside, watchers, standCost, sheetProne, halfSpeed, helpless, slowed, stanceOf, mayReckless } from './stance.js';
import { shieldFor } from './botrun.js';
import { gripOf } from './conds.js';
import { sleepersBy } from './boons.js';
import { pullable } from './gullet.js';
import { powerWhy, powerTargets } from './powers.js';
import { houseRule } from './allow.js';
import { foesOf } from './bots.js';
import { plainName, dyingBy, isDead, loadOf } from './npc.js';
import { fleeing, atWay } from './flight.js';   // MD-53
import { handsFor } from './hands.js';
import { hasFor } from './lamppane.js';
import { kindAt } from '../map/grid.js';
import { openBodies, searchWhy } from './bodies.js';
import { openFeats, lookWhy, lookWords } from './feats.js';
import { bodyRule } from './allow.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { isDark, lampOf, lampChoices, blindHere } from './lamps.js';

const near = (p, o) => Math.max(o.x - (p.x + (p.sz || 1) - 1), p.x - o.x, o.y - (p.y + (p.sz || 1) - 1), p.y - o.y) <= 1;
const short = l => String(l || '').replace(/ (spell )?attack\b.*$/i, '');
export function legalActions(g, key, pd, want = {}) {
  const p = g.pos[key], e = g.enc; if (!p || !e || e.phase !== 'combat' || activeKey(g) !== key || isOut(g, key) || e.defeat) return [];
  const T = rulesetOfTable(g).turn, S = T.SAYS, may = act => !!T.stanceCost(act);   // MD-127: what these rules' turns have
  const u = e.acts[key] || {}, use = (g.use || {})[key] || {}, out = [], add = (group, id, label, o = {}) => out.push({ id, group, label, ok: !o.why, why: o.why || '', weight: o.weight || 0, ...(o.data || {}) });
  const foes = foesOf(g, key).map(k => gap(p, g.pos[k], distOf(g))), close = foes.some(d => d <= 5), held = helpless(g, key), act = why => u.action ? S.spent : held ? `You are ${held}: no actions.` : why || '';
  const a = pickAttack(g, key, pd, want), named = a.target ? a.target.slice(2) : '';
  const more = u.action && u.more > 0;   // MD-86
  add('action', 'attack', more || u.strikes ? 'Attack again' : 'Attack', { why: more ? (held ? `You are ${held}: no actions.` : a.why || '') : act(a.why), weight: a.why ? 0 : 100, data: { spent: !!u.action && !more, hint: a.attack && !a.why ? `${short(a.attack.label)} on ${named}` : '' } });
  for (const l of g.loot || []) if (near(p, l) && l.kind === 'npc' && !isDead(l)) add('action', 'free:' + l.id, `Free ${plainName(l.label)}`, { why: act(), weight: 80, data: { loot: l.id } });
  for (const x of dyingBy(g, key)) add('action', 'tend:' + x.on, `Stabilise ${x.name}`, { why: act(), weight: 88, data: { tend: x.on, hint: `Medicine against DC ${rulesetOfTable(g).down.TEND_DC}: no more ${rulesetOfTable(g).down.saveName}s` } });
  const ch = ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), hp = ch && ch.hp ? (ch.hp.cur ?? ch.hp.max) / ch.hp.max : 1;
  if (pd && pd.hasPotion && ch && pd.hasPotion(ch.id)) add('action', 'potion', 'Drink potion', { why: act(hp >= 1 ? 'You are at full HP.' : ''), weight: hp <= 0.5 ? 90 : 20 });
  const nm = k => ((Object.values(g.cards || {}).find(c => 'c:' + c.card.cid === k) || { card: {} }).card || {}).name || k.slice(2);
  const grip = gripOf(g, key); for (const k of pullable(g, key)) add('action', 'pull:' + k, `Pull ${nm(k)} out`, { why: act(), weight: 92, data: { pull: k, hint: 'A Strength check. It burns.' } });   // MD-187
  for (const k of sleepersBy(g, key)) add('action', 'shake:' + k, `Shake ${nm(k)} awake`, { why: act(), weight: 91, data: { shake: k, hint: 'They are in a magic sleep' } });   // MD-206
  if (grip) add('action', 'escape', 'Break free', { why: act(), weight: 96, data: { hint: `${grip.by ? grip.by.slice(2) + ' holds you. ' : grip.spell ? 'Vines hold you. ' : ''}${grip.str ? 'Strength' : 'Athletics or Acrobatics'}${houseRule(g, 'esc') === 'show' ? ` against DC ${grip.dc}` : ''}` } });
  if (T.MOVES.disengage) add('action', 'disengage', 'Disengage', { why: act(use.dis ? 'You have already disengaged.' : ''), weight: close ? 60 : 5 });
  add('action', 'dash', S.dash, { why: act(use.dash ? S.dashed : ''), weight: a.why && !close ? 70 : 10, data: { hint: S.dashHint } });
  if (T.MOVES.step) add('action', 'step', 'Step', { why: act(use.step ? 'Tap a square next to you.' : ''), weight: close ? 40 : 3, data: { hint: 'One square, and nobody may strike at you for it' } });
  { const n = may('raise') ? shieldFor(g, key, pd) : 0; if (n) add('action', 'raise', 'Raise your shield', { why: act(), weight: u.strikes > 1 ? 101 : 45, data: { n, hint: `+${n} AC until your next turn` } }); }
  if (mayReckless(g, key)) add('free', 'reckless', 'Reckless', key[0] === 'c' ? { weight: close && a.attack && a.attack.str && !a.attack.ranged ? 94 : 20, data: { hint: 'Advantage on your Strength melee attacks this turn; attacks on you have advantage until your next turn' } } : { weight: close || !a.why ? 94 : 30, data: { hint: 'Advantage on its melee attacks this turn; attacks on it have advantage until its next turn' } });   // MD-189
  if (may('dodge')) add('action', 'dodge', 'Dodge', { why: act(), weight: close ? (hp <= 0.5 ? 55 : 15) : 4, data: { hint: 'Attacks on you have disadvantage until your next turn' } });
  const by = beside(g, key), pals = Object.keys(g.pos).some(k => k !== key && k[0] !== 'm' && !isOut(g, k));
  if (may('help')) { if (by.length && pals) for (const f of by) add('action', 'help:' + f, `Help against ${f.slice(2)}`, { why: act(), weight: a.why ? 50 : 12, data: { on: f, hint: 'An ally\'s next attack on it has advantage, until your next turn' } });
  else add('action', 'help', 'Help', { why: act(pals ? 'No foe is next to you.' : 'Nobody is there to help.') }); }
  const eyes = watchers(g, key); if (may('hide')) add('action', 'hide', 'Hide', { why: act(eyes.length ? `${eyes[0].slice(2)} can see you.` : ''), weight: 30, data: { hint: houseRule(g, 'peek') === 'turn' ? 'Roll Stealth: your next attack has advantage' : 'Roll Stealth: unseen until a foe has you in clear view' } });
  const shots = (a.attacks || []).filter(x => !x.slot), ft = shots.length ? Math.max(...shots.map(rangeOf)) : 0;
  if (may('ready')) add('action', 'ready', 'Ready an attack', { why: act(!ft ? 'No attack to ready.' : reactionSpent(g, key) ? 'Your reaction is used.' : ''), weight: a.why ? 35 : 2, data: { ft, hint: 'Attack later, with your reaction' } });
  for (const s of (pd && pd.spellsOf && key[0] === 'c' && pd.spellsOf(key.slice(2))) || []) {   // each spell says its cost and what is left
    const why = spellWhy(g, key, s, pd), hurt = foes.length > 0 && Math.min(...foes) <= (s.kind === 'area' ? s.range + s.size : s.range), need = s.kind === 'heal' && Object.keys(g.dying || {}).some(k => g.pos[k] && g.dying[k].st !== 'dead' && gap(p, g.pos[k], distOf(g)) <= s.range);
    add('spell', 'spell:' + s.id, s.name, { why, weight: why ? 0 : need ? 92 : s.kind === 'heal' && hp <= 0.5 ? 65 : ['area', 'sure'].includes(s.kind) && hurt ? 58 : s.many > 1 && !s.ends && g.enc.round < 3 ? 57 : 1, data: { spell: s, hint: costText(s) } }); }
  for (const p of (pd && pd.powersOf && key[0] === 'c' && pd.powersOf(key.slice(2))) || []) {   // MD-28: class features
    if (p.kind === 'quick') { for (const act of p.acts) { const seen = act === 'hide' && watchers(g, key)[0], no = held ? `You are ${held}: no actions.` : u.bonus ? S.bonus : p.left !== undefined && p.left < 1 ? 'No ki left: rest to get it back.' : act === 'dash' && use.dash ? 'You have already dashed.' : act === 'disengage' && use.dis ? 'You have already disengaged.' : seen ? `${seen.slice(2)} can see you.` : '';   // MD-50
      add('bonus', `quick:${act}`, `${act[0].toUpperCase()}${act.slice(1)} (bonus action)`, { why: no, weight: no ? 0 : { dash: a.why && !close ? 72 : 7, disengage: close ? 52 : 3, hide: 48, dodge: close && u.action ? 53 : 5 }[act], data: { quick: { act, id: p.id, cost: p.left === undefined ? 0 : 1 }, hint: p.hint } }); } continue; }
    const why = held ? `You are ${held}: no actions.` : isChannel(p) ? channelWhy(g, key, p, pd) : isMend(p) ? mendWhy(g, key, p) : p.kind === 'flurry' && !powerWhy(g, key, p) ? pickAttack(g, key, pd, {}, true).why || '' : powerWhy(g, key, p), need = (p.kind === 'touch' ? powerTargets(g, key, p) : isMend(p) ? mendTargets(g, key, p, p.ways[1], pd) : []).some(x => (g.dying || {})[x.k]);
    add(p.time, 'power:' + (isChannel(p) || p.kind === 'flurry' ? p.kind : p.id), p.name, { why, weight: why ? 0 : { rage: foes.some(d => d <= 35) ? 94 : 5, heal: hp <= 0.5 ? 89 : 3, die: 45, touch: need ? 93 : hp <= 0.5 ? 64 : 6, mend: need ? 93 : hp <= 0.5 ? 64 : 6, again: 86, flurry: 98, turn: turnable(g, key, p, pd).length > 1 ? 91 : 50, share: 62, sacred: g.enc.round < 3 ? 60 : 8, shape: foes.some(d => d <= 35) ? 75 : 20, unshape: 2 }[p.kind], data: { power: p, hint: `${p.hint} (${p.left}${p.unit ? ' ' + p.unit : ''} left)` } }); }
  const off = S.bonus && offHand(g, key, pd)[0], two = off ? pickAttack(g, key, pd, want, true) : null;
  if (off) add('bonus', 'offhand', off.free ? off.name : `Off-hand: ${off.name}`, { why: two.why || '', weight: two.why ? 0 : 95 });
  else if (S.bonus && pd && pd.handsOf && (pd.handsOf(key.slice(2)) || []).filter(h => h.kind === 'weapon' && h.state === 'held' && h.light && !h.ranged).length > 1) add('bonus', 'offhand', 'Off-hand attack', { why: u.bonus ? S.bonus : 'Attack with one light weapon first.' });
  if (T.standSpends() && (stanceOf(g, key).prone || sheetProne(g, key))) add('action', 'stand', 'Stand up', { why: act(), weight: 102, data: { hint: S.stand } });
  else if (standCost(g, key) || sheetProne(g, key)) add('free', 'stand', 'Stand up', { why: slowed(g, key) > 30 ? 'Your speed is 0.' : '', weight: 97, data: { hint: `Costs ${halfSpeed(g, key)} ft of movement. Prone: your attacks have disadvantage, attacks from next to you have advantage` } });
  if (key[0] === 'c') {   // MD-53: the wounded, and the way out
    const run = fleeing(g, key);
    if (run && atWay(g, key)) add('free', 'out', 'Leave by the way out', { weight: 99, data: { hint: loadOf(g, key) ? 'With whoever you carry' : 'Off the map: your part in this fight is over' } });
    for (const [w, x] of Object.entries(g.dying || {})) if (w !== key && x.st !== 'dead' && g.pos[w] && !g.pos[w].in && !(g.carry || {})[w] && near(p, g.pos[w])) add('free', 'lift:' + w, `Carry ${nm(w)}`, { why: pd && pd.handsOf && !handsFor(g, key, pd).now ? 'Free a hand first.' : '', weight: run ? 98 : 25, data: { lift: w, hint: 'Takes a hand, and each step costs more' } });
    for (const w of Object.keys(g.carry || {})) if (g.carry[w] === key) add('free', 'drop:' + w, `Put ${nm(w)} down`, { weight: run ? 1 : 30, data: { lay: w } });
  }
  for (const l of g.loot || []) if (near(p, l) && l.kind !== 'npc') add('free', 'take:' + l.id, l.chest ? 'Open the chest' : `Take ${l.label || 'the reward'}`, { weight: 75, data: { loot: l.id } });
  if (key[0] === 'c' && isDark(g)) {   // MD-102
    const ch = ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), burns = lampOf(g, key), blind = blindHere(g, key);
    if (!burns && ch) for (const c of lampChoices(g, key, hasFor(g, key, pd))) add('action', 'lamp:' + c.kind, c.kind === 'light' ? 'Cast Light' : c.kind === 'torch' ? 'Light a torch' : 'Light the belt lamp', { why: act(c.why), weight: blind ? 56 : 3, data: { lamp: c.kind, hint: blind ? 'You see nothing here but what is next to you' : 'Lights the place around you' } });
  }
  const bodies = openBodies(g).filter(b => searchWhy(g, b, key) !== null), free = bodyRule(g) === 'free';   // PD-469
  for (const b of bodies) add(free ? 'free' : 'action', 'body:' + b.id, bodies.length > 1 ? `Search the body (${b.key.slice(2)})` : 'Search the body', { why: free ? '' : act(), weight: free ? 60 : 30, data: { body: b.id, hint: `${b.key.slice(2)}${free ? '' : `: ${S.cost[0].toLowerCase()}${S.cost.slice(1)}`}` } });
  for (const f of openFeats(g)) if (lookWhy(g, f, key) !== null) add('action', 'feat:' + f.id, lookWords(f), { why: act(), weight: 2, data: { feat: f.id, hint: S.cost } });   // MD-24
  if (g.map) for (let y = p.y - 1; y <= p.y + (p.sz || 1); y++) for (let x = p.x - 1; x <= p.x + (p.sz || 1); x++) {
    if (x < 0 || y < 0 || x >= g.map.w || y >= g.map.h) continue; const k = kindAt(g.map, x, y), what = { D: ['open', 'Open the door'], O: ['close', 'Close the door'], L: ['unlock', 'Try the lock'] }[k]; if (!what) continue;
    const blocked = k === 'O' && Object.values(g.pos).some(q => x >= q.x && x < q.x + (q.sz || 1) && y >= q.y && y < q.y + (q.sz || 1)), sent = (g.dreq || []).some(r => r.key === key && r.x === x && r.y === y);
    const ring = k === 'L' && keyFor(g), roll = k === 'L' && !ring; if (ring) what[1] = `Use ${keyName(ring)}`;   // MD-237
    add(roll ? 'action' : 'free', `door:${x},${y}`, `${what[1]} at ${x},${y}`, { why: blocked ? 'Someone is standing in the doorway.' : sent ? 'Asked: waiting for the DM\'s device.' : roll ? act() : '', weight: k === 'D' || ring ? 40 : 3, data: { door: { act: what[0], x, y }, ...(roll ? { hint: `${S.cost}: d20 + Dexterity` } : {}) } });
  }
  return out;
}
/** The few to show at once: the likeliest that can be done now, and always Attack while the action is unspent (it says itself why it cannot be made). The rest is behind More. */
export function likeliest(list, n = 3) {
  const out = list.filter(a => a.ok && a.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, n), atk = list.find(a => a.id === 'attack' && !a.spent);
  return !atk || out.includes(atk) ? out : [...out.slice(0, n - 1), atk];
}
