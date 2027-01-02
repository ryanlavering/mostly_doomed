/* PD-425: the DM is asked before a player's action happens: Allow (on a countdown), Wait or Deny. Pure (no DOM).
   g.allow = undefined | {on, res (result.js), heal, secs, rules: {type: {free, fight}}}   the DM's choice; undefined = nobody asks, and the DM releases queued moves by hand (as before PD-425).
     rule: 'once' at once | 'count' allowed when the countdown ends | 'wait' for the DM | 'deny' switched off. secs 0 = a countdown never ends by itself.
   g.decl = [{id, a, key, type, text, st: 'ask'|'hold'|'ok'|'no', why}]   one per member. The action itself stays on the asker's device (allowpane.js) and runs there once the answer is 'ok', so nothing is rolled or spent before.
   A move in free movement is not declared: it already waits in g.enc.queue, and the same answers go to it there. */
import { guestly } from './owners.js';
import { RES, resText } from './result.js';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const plain = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
export const TEXT_MAX = 120, WHY_MAX = 80, SECS_MAX = 10;
export const MODES = {once: 'Allow at once', count: 'Countdown', wait: 'Wait for the DM', deny: 'Deny'};
/** The action types with their name and start values. Ending a turn, standing up, death saves and reactions are never asked about; a free-text request always waits for the DM. */
export const TYPES = {
  move:   {name: 'Move', free: 'count', fight: 'once'},
  basic:  {name: 'Dash, Disengage, Dodge, Hide, Help, Break free, Ready', free: 'once', fight: 'once'},
  attack: {name: 'Attack, spell that harms', free: 'count', fight: 'once'},
  aid:    {name: 'Heal, potion, other spells', free: 'once', fight: 'once'},
  object: {name: 'Open a door, take loot, free a captive', free: 'count', fight: 'once'},
  friend: {name: 'Harm a party member or an ally', free: 'wait', fight: 'wait'},
};
export const SWITCHED_OFF = 'The DM has switched this off.', OWN_SIDE = 'That would hit your own side. Aim it somewhere else.';
/** Why an action of this type is refused. */
export const denyWhy = (g, type) => g.own && type === 'friend' ? OWN_SIDE : SWITCHED_OFF;
/** House rule: what players learn when a monster heals (owner, 2026-12-22). */
export const HEALS = {sign: 'a plus sign, no number', number: 'the number', none: 'nothing'};
/** House rules on what the books leave open (owner, 2026-12-23: decide, and let the table change it): who shares the XP, whether players see the number that breaks a grapple, and whether they see what monsters roll. */
export const HOUSE = {
  xp: {name: 'XP of a fight goes to', opts: {living: 'the living', all: 'everyone, the dead too'}},
  mile: {name: 'Levels for fights won', opts: {on: '5 fights, then 1 more each level', off: 'no, XP only'}},
  esc: {name: 'The number to escape a grapple', opts: {hide: 'only I see it', show: 'players see it'}},
  peek: {name: 'Whoever hides and steps into view', opts: {once: 'is seen at once', turn: 'stays unseen until the turn ends'}},
  flank: {name: 'Flanking (5e): two on opposite sides of a foe', opts: {off: 'gives nothing', adv: 'gives advantage in melee'}},   // an optional rule of 5e, for both sides alike
  lore: {name: 'What players read about a monster', opts: {words: 'a description, no numbers', all: 'its whole stat block', none: 'nothing'}},   // MD-123
  mdice: {name: 'What monsters roll to hit', opts: {show: 'shows on the map', hide: 'only I know'}},
  mhp: {name: 'Hit points of monsters', opts: {roll: 'rolled for each one when it appears', book: 'the fixed number of the book'}},   // MD-221
  mill: {name: 'Monsters nobody sees, while the party explores', opts: {on: 'wander about, unless they guard something', off: 'stay where they are'}},   // MD-89
  dark: {name: 'Caves, crypts, mines, sewers and cellars', opts: {on: 'are dark: one needs light or darkvision', off: 'can be seen like any other place'}},   // MD-102
  torch: {name: 'Torches', opts: {doom: 'run out on Doomed: merchants sell more', count: 'always run out', free: 'never run out'}},   // MD-108
  back: {name: 'Back to a shop', opts: {all: 'for torches, potions and better gear', torch: 'only for torches', never: 'never'}},   // MD-110: what a party of bots turns round for
  feats: {name: 'Things to look over in a room', opts: {on: 'chests, graves, wells and the like, and people to talk to', off: 'none'}},   // MD-24
  dead: {name: 'When some of the party died (Just me games)', opts: {both: 'a point brings one back, or somebody new may come', points: 'a point brings one back', new: 'somebody new may come', none: 'they are gone'}},   // MD-51
  ends: {name: 'The game ends', opts: {party: 'when the whole party is dead', first: 'when the last of the first heroes is dead'}},   // MD-116
  flee: {name: 'When half the party is down in a fight', opts: {vote: 'the others vote: stand or flee', off: 'nobody asks'}},   // MD-53
  heart: {name: 'When the leader of the monsters falls', opts: {on: 'the others may lose heart and run', off: 'they fight on'}},   // MD-132
  boss: {name: 'A boss when the party is close to a new level', opts: {on: 'yes, once per level', off: 'no'}},   // MD-60
  hard: {name: 'Hard rooms: far more enemies, far better loot', opts: {on: 'now and then; the party may run at once', off: 'no'}},   // MD-170
  sneak: {name: 'Sneak rooms: the party sees the enemies first', opts: {on: 'now and then; the party may creep by', off: 'no'}},   // MD-171
  vault: {name: 'Secret rooms', opts: {on: 'some maps have one, with a hint to it and a rich prize', off: 'no'}},   // MD-236
  keys: {name: 'Keys to locked doors', opts: {on: 'turn up; each opens one door, some of them places away', off: 'no'}},   // MD-237
  passage: {name: 'Shortcuts behind locked doors', opts: {on: 'now and then, to the nearest place of a story or a task they have heard of', off: 'no'}},   // MD-302
  patrons: {name: 'Rough company in taverns', opts: {calm: 'keeps to itself until somebody provokes it, most of the time', foes: 'attacks on sight, like anywhere'}},   // MD-242
  traps: {name: 'Traps', opts: {on: 'in some places: one that rings, and monsters come, or a pit some floors deep', bells: 'only those that ring', off: 'none'}},
  snare: {name: 'Snares that carry a hero off', opts: {on: 'now and then, when somebody is alone: the next new place has them', off: 'never'}},   // MD-238
  mimic: {name: 'Mimics: a chest that bites', opts: {on: 'about one chest in ten, when the party can bear it', off: 'no'}},   // MD-175
  stops: {name: 'Taverns and markets, where nobody wants a fight', opts: {on: 'to begin with, and now and then between fights', hand: 'only when I pick one'}},   // MD-32
  story: {name: 'A story told by letters and people on the way', opts: {on: 'yes: clues, then a villain', off: 'no'}},   // MD-33
  heed: {name: 'Whether bots follow your orders', opts: {align: 'by alignment: the chaotic not always', all: 'always'}},   // MD-59
  depth: {name: 'Deeper down or higher up', opts: {on: 'more danger, better loot', off: 'the same as on the ground'}},   // MD-139
  guests: {name: 'Guests have this long to act', opts: {mid: '45 s', short: '30 s', long: '2 min', none: 'no limit'}},   // MD-129
  coin: {name: 'Coins and treasure', opts: {fair: 'grow with the level', rich: 'three times as much', poor: 'half as much'}},   // MD-288
  load: {name: 'What bots carry (5e)', opts: {str: '15 pounds for each point of Strength; they leave the rest behind', free: 'as much as they like'}},   // MD-288
  nights: {name: 'A long rest between places', opts: {dusk: 'after 8 in the evening, or when half the party is down', spent: 'as soon as somebody is spent'}},   // MD-220
  quests: {name: 'People ask the party for things', opts: {on: 'yes: quests', off: 'no'}},   // MD-244
  cast: {name: 'People the party has met come back', opts: {on: 'yes, and they remember', off: 'no'}},   // MD-252
  pets: {name: 'Animals that come along', opts: {on: 'one that is won over goes with its hero; hurt, it comes back', hard: 'the same, but it may die when its hero falls', off: 'none'}},   // MD-253
  beasts: {name: 'Animals in the places', opts: {on: 'farm and wild animals that mind their own business', off: 'none'}},   // MD-253
  trips: {name: 'Back to a place more than three away', opts: {ten: 'quickly; each place passed: 1 chance in 10 to meet somebody', five: 'quickly; each place passed: 1 chance in 5', safe: 'quickly and safely', walk: 'on foot, place by place'}},   // MD-270
  refill: {name: 'After a long rest, new monsters in places you left', opts: {half: 'half the time', always: 'always', never: 'never'}},   // MD-31
};
export const houseRule = (g, id) => { const o = HOUSE[id].opts, v = g.allow && g.allow[id]; return Object.hasOwn(o, v) ? v : Object.keys(o)[0]; };
/** MD-288: how much of its coins the table wants, times the rule set's own. */
export const coinK = g => ({ rich: 3, poor: .5 })[houseRule(g, 'coin')] || 1;
export const healRule = g => (g.allow && Object.hasOwn(HEALS, g.allow.heal) && g.allow.heal) || 'sign';
/** PD-469 house rule: searching the body of a fallen monster. */
export const BODIES = {on: 'yes, as an action', free: 'yes, free in fights', off: 'no'};
export const bodyRule = g => (g.allow && Object.hasOwn(BODIES, g.allow.body) && g.allow.body) || 'on';
/** The settings, with everything unknown put right. */
export function cleanAllow(v) {
  v = isObj(v) ? v : {}; const r = isObj(v.rules) ? v.rules : {}, one = (t, w) => isObj(r[t]) && Object.hasOwn(MODES, r[t][w]) ? r[t][w] : TYPES[t][w];
  return {on: v.on !== false, res: Object.hasOwn(RES, v.res) ? v.res : 'players', heal: Object.hasOwn(HEALS, v.heal) ? v.heal : 'sign', body: Object.hasOwn(BODIES, v.body) ? v.body : 'on', ...Object.fromEntries(Object.keys(HOUSE).map(k => [k, houseRule({allow: v}, k)])), secs: Number.isInteger(v.secs) && v.secs >= 0 && v.secs <= SECS_MAX ? v.secs : 3, rules: Object.fromEntries(Object.keys(TYPES).map(t => [t, {free: one(t, 'free'), fight: one(t, 'fight')}]))};
}
/** What happens to an action of this type now. Before the encounter starts nothing is asked. */
export function ruleOf(g, type) {
  if (g.own && type === 'friend') return 'deny';   // MD-129: at a table that runs itself nobody could say no to a guest (the table's own person is never asked)
  const c = g.allow; if (!c || !c.on || !g.enc || !TYPES[type]) return 'once';
  return c.rules[type][g.enc.phase === 'combat' ? 'fight' : 'free'];
}
/** What waits for the DM, oldest first: results of what was rolled (result.js), declared actions, then the players' queued moves. `secs` = the countdown (0 = at once), null = until the DM answers. Bots' and the DM's own moves are not asked about. */
export function pending(g, dm, nameOf = k => k) {
  if (!g.allow) return [];
  const secs = (type, held) => { const r = ruleOf(g, type); return held ? null : r === 'once' ? 0 : r === 'count' && g.allow.secs ? g.allow.secs : null; };
  const bot = k => Object.values(g.cards || {}).some(c => !c.away && c.bot && 'c:' + c.card.cid === k);
  return [...(g.res || []).filter(x => x.st !== 'sent').map(x => ({id: x.id, a: x.a, key: x.key, res: x, text: resText(x, nameOf), secs: x.st === 'hold' ? null : g.allow.res === 'off' ? 0 : g.allow.secs || null})),
    ...(g.decl || []).filter(x => x.st === 'ask' || x.st === 'hold').map(x => ({id: x.id, a: x.a, key: x.key, type: x.type, text: x.text, secs: secs(x.type, x.st === 'hold')})),
    ...((g.enc && g.enc.phase === 'free' && g.enc.queue) || []).filter(q => q.a !== dm && !bot(q.key)).map(q => { const p = q.path[q.path.length - 1]; return {id: q.id, a: q.a, key: q.key, type: 'move', move: true, text: `${nameOf(q.key)}: move to ${p.x},${p.y}`, secs: secs('move', q.hold)}; })];
}
const byBot = (g, k) => Object.values(g.cards || {}).some(c => !c.away && c.bot && 'c:' + c.card.cid === k);
/** Rulings that are not a yes or no to an action: an idea in a player's own words, a look at something, what a check brought, a death effect. What a bot looks over holds nobody up, nor does a death effect in a fight that only bots play: that is there to be watched (owner, 2026-12-22). */
const rulings = (g, nameOf) => [
  ...(g.tries || []).filter(x => ['ask', 'pass', 'fail'].includes(x.st)).map(x => ({id: x.id, key: x.key, text: `${x.name}: ${x.text}`})),
  ...(g.exams || []).filter(x => (x.st === 'ask' || x.st === 'pass') && !byBot(g, x.key)).map(x => ({id: x.id, key: x.key, text: `${nameOf(x.key)} looks something over`})),
  ...(Object.values(g.cards || {}).some(c => !c.away && !c.bot && !guestly(g, c)) ? (g.enc && g.enc.burst) || [] : []).map(b => ({id: 'burst:' + b.name, key: 'm:' + b.name, text: `what the death of ${b.name} does`}))];
/** PD-447 (owner, 2026-12-22): the call the DM has to make now, {id, key, text}, or null. While there is one no other action is carried out and no turn begins or ends; what is asked meanwhile lines up behind it. */
export function dmCall(g, dm, nameOf = k => k) {
  if (!g.enc) return null;
  return rulings(g, nameOf)[0] || pending(g, dm, nameOf)[0] || null;   // a queued move under the old rule (no ask-first) is a plan, not a question: others may plan too
}
/** What a player's device may not do meanwhile, whatever its screen offered. */
export const CALL_OPS = new Set(['g/move', 'g/endturn']);
export const callText = c => `The DM is deciding: ${c.text}. Everything else waits.`;
/** The one the countdown runs for: the first in line only. Nothing passes one the DM holds, nor a ruling that is open. */
export const counting = (list, g = {}) => list.length && list[0].secs !== null && !rulings(g, k => k).length ? list[0] : null;

export function reduceAllow(g, op, ctx, h) {   // h: {dm, owns, release(g, id)}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm, list = g.decl || [];
  switch (op.k) {
    case 'g/allowset': return isDM ? {...g, allow: cleanAllow(d)} : g;
    case 'g/decl': {
      const text = plain(d.text, TEXT_MAX);
      if (isDM || !g.allow || !g.allow.on || !g.enc || !text || !Object.hasOwn(TYPES, d.type) || ruleOf(g, d.type) === 'deny' || typeof d.key !== 'string' || !h.owns(g, a, d.key) || list.some(x => x.a === a && x.st !== 'no')) return g;
      return {...g, decl: [...list.filter(x => x.a !== a), {id: a + ':' + op.s, a, key: d.key, type: d.type, text, st: 'ask'}]};
    }
    case 'g/declans': {   // the DM's answer. When the DM's phone is gone the asker's device ends the countdown itself: `ok` only, and never for what the DM holds
      const act = d.act, q = ((g.enc && g.enc.queue) || []).find(x => x.id === d.id), x = q ? null : list.find(y => y.id === d.id && (y.st === 'ask' || y.st === 'hold')), it = q || x;
      if (!it || !g.allow || !['ok', 'hold', 'no'].includes(act)) return g;
      if (!isDM && !(act === 'ok' && it.a === a && !g.halt && (counting(pending(g, h.dm), g) || {}).id === d.id)) return g;
      const no = o => ({...o, st: 'no', why: plain(d.why, WHY_MAX)});
      if (x) return x.st === act ? g : {...g, decl: list.map(y => y === x ? (act === 'no' ? no(x) : {...x, st: act}) : y)};
      if (act === 'ok') return h.release(g, d.id);
      if (act === 'hold') return q.hold ? g : {...g, enc: {...g.enc, queue: g.enc.queue.map(y => y === q ? {...q, hold: true} : y)}};
      return {...g, enc: {...g.enc, queue: g.enc.queue.filter(y => y !== q)}, ...(list.some(y => y.a === q.a && y.st !== 'no') ? {} : {decl: [...list.filter(y => y.a !== q.a), no({id: q.id, a: q.a, key: q.key, type: 'move', text: ''})]})};
    }
    case 'g/declx': return list.some(x => x.id === d.id && x.a === a) ? {...g, decl: list.filter(x => x.id !== d.id)} : g;   // taken back, done, or a refusal that was read
    default: return undefined;
  }
}
