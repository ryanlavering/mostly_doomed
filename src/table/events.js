/* PD-459: what happened, as facts instead of sentences. Pure (the DM's notes alone touch localStorage).
   g.events (last 60) = [{id, k, a, t, n, d, r, tn, x, w}]: kind, who, to whom (token keys), the number that matters, what was rolled (to hit; for save and burn the total of the save by `t`, never a monster's), round, turn, the dice in words, free text.
   Everything here is public: only these fields are kept, no HP, AC or DC, nothing about a creature the players cannot see. The DM's extra stays on the DM's device, by event id. */
import { WRITTEN } from './writing.js';
import { healRule, houseRule } from './allow.js';

export const EVENTS_MAX = 60;
/** kind: [icon, how the number is shown] */
export const KINDS = {move: ['steps', 'ft'], hit: ['sword', 'dmg'], shot: ['shot', 'dmg'], crit: ['burst', 'dmg'], miss: ['shield', 'miss'], guard: ['guard', ''], spell: ['magic', ''], power: ['power', ''], burn: ['fire', 'dmg'], save: ['effort', 'dmg'], hurt: ['blood', 'dmg'],
  heal: ['heal', 'heal'], down: ['skull', ''], dsave: ['d20', 'roll'], up: ['heart', ''], cond: ['stunned', ''], turn: ['turn', ''], join: ['person', ''], door: ['door', ''], loot: ['loot', ''], check: ['d20', 'roll'], roll: ['d20', 'roll'], call: ['scales', ''], rest: ['night', ''], xp: ['star', 'roll'], vote: ['vote', ''], talk: ['talk', ''], sight: ['eye', ''], story: ['scroll', ''], back: ['undo', '']};

const keyOk = k => typeof k === 'string' && /^[cmn]:.{1,38}$/.test(k);
/** A monster the players have not got in sight (hidden, or gone from view) makes no event; one that fell or fled was seen. */
const unseen = (g, k) => keyOk(k) && k[0] === 'm' && !(g.pos && g.pos[k]) && !(g.enc && g.enc.down && g.enc.down[k]);
/** Numbers that belong to the DM never travel in words (a second guard: the callers leave them out). */
export const scrub = s => String(s).replace(/\s*\((escape )?DC \d+\)/gi, '').replace(/ (against|vs\.?) DC ?\d+/gi, '').replace(/\b(DC|AC) ?\d+\b/g, '')
  .replace(/,? ?\b(who has )?\d+ of \d+ HP/gi, '').replace(/\b\d+\/\d+( HP)?\b/g, '').replace(/ ?\b(with|at|to|keeps them at)? ?\d+ HP\b( healed)?/gi, '').replace(/\s+/g, ' ').replace(/ ([.,:;])/g, '$1').trim();
const text = (v, n) => { const s = typeof v === 'string' ? scrub(v.replace(/[\u0000-\u001f\u007f]+/g, ' ')) : ''; return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
/** One event as the table keeps it, or null when there is nothing it may say. */
export function cleanEvent(g, ev) {
  if (!ev || typeof ev !== 'object' || !Object.hasOwn(KINDS, ev.k)) return null;
  if (unseen(g, ev.a) || unseen(g, ev.t)) return null;
  const e = g.enc && g.enc.phase === 'combat' ? g.enc : null, out = {k: ev.k, r: e ? e.round | 0 : 0, tn: e ? e.turn | 0 : 0};
  if (keyOk(ev.a)) out.a = ev.a; if (keyOk(ev.t)) out.t = ev.t;
  if (Number.isInteger(ev.n) && ev.n >= 0 && ev.n <= 99999) out.n = ev.n;
  if (Number.isInteger(ev.d) && ev.d >= 0 && ev.d <= 999 && !(['save', 'burn'].includes(ev.k) && !(out.t && out.t[0] !== 'm')) && !(out.a && out.a[0] === 'm' && houseRule(g, 'mdice') === 'hide')) out.d = ev.d;
  const x = text(ev.x, 300), w = text(ev.w, 300); if (x) out.x = x; if (w) out.w = w;
  const s = ev.say; if (s && typeof s === 'object' && [s.x, s.y].every(v => Number.isInteger(v) && v >= 0 && v < 1000)) { const t = text(s.t, 220), by = text(s.by, 40); out.say = {x: s.x, y: s.y, ...(t ? {t} : {}), ...(by ? {by} : {}), ...(t && WRITTEN.includes(s.on) ? {on: s.on} : {}), ...(s.soft === true ? {soft: true} : {})}; }   // MD-208: a bubble over whoever stands there (moments.js); on: written on that (MD-214)
  if (out.k === 'heal' && out.t && out.t[0] === 'm') {   // the house rule on a monster's healing (allow.js HEALS)
    const rule = healRule(g); if (rule === 'none') return null; if (rule !== 'number') { delete out.n; delete out.x; }
  }
  return out;
}
/** The one way something is told: `line` joins g.elog as before (null: it was never there), `ev` the events: an object, a list, false for none, nothing for a line without a kind (a speech bubble with its text). */
export function tell(g, line, ev) {
  const o = line ? {...g, elog: [...(g.elog || []), line].slice(-8)} : g;
  if (ev === false) return o;
  let list = [...(g.events || [])], added = false;
  for (const e of Array.isArray(ev) ? ev : ev ? [ev] : line ? [{k: 'talk', w: line}] : []) {
    let row = cleanEvent(g, e); if (!row) continue;
    const last = list.at(-1);
    if (row.k === 'move' && last && last.k === 'move' && last.a === row.a && last.r === row.r && last.tn === row.tn) { list.pop(); row = {...row, n: (last.n || 0) + (row.n || 0)}; }   // steps one after another make one line
    list.push(row); added = true;
  }
  return added ? {...o, events: list.slice(-EVENTS_MAX)} : o;
}
/** New rows get their id from the op that made them, the same on every device. */
export function stamp(g, op) {
  let i = 0;
  return (g.events || []).some(e => !e.id) ? {...g, events: g.events.map(e => e.id ? e : {id: `${op.a}:${op.s}.${i++}`, ...e})} : g;
}

/* The DM's extra part (armour, HP before and after, what was changed): on this device only, by event id. */
const noteKey = t => 'md.table.dmnote.' + ((t.meta && t.meta.roomId) || 'x');
export function dmNotes(t) { try { const v = JSON.parse(localStorage.getItem(noteKey(t))); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
const newest = t => (((t.view().game || {}).events || []).at(-1) || {}).id;
/** Runs `run` (which tells something); `note` is kept beside the event it made. */
export function noted(t, note, run) {
  const was = newest(t), out = run(), now = newest(t);
  if (note && now && now !== was) { const all = dmNotes(t), had = all[now]; all[now] = had ? `${had} ${note}` : note; try { localStorage.setItem(noteKey(t), JSON.stringify(Object.fromEntries(Object.entries(all).slice(-EVENTS_MAX)))); } catch {} }
  return out;
}

/* ---------- the words ---------- */
/** What strikes, as it stands in a line: "Claws (Hybrid Form Only)" is "claws", a bow sends an arrow. */
export function striker(w) {
  const s = String(w || '').replace(/\s*[(,].*$/, '').trim().toLowerCase().replace(/ spell$/, '');
  return /crossbow/.test(s) ? 'bolt' : /bow\b/.test(s) ? 'arrow' : /\bsling\b/.test(s) ? 'sling stone' : s;
}
const many = s => /[^su]s$/.test(s.split(' of ')[0]);   // claws hit, a claw hits
const blow = (e, one, more, end = '') => { const s = striker(e.w); return s ? `{a}'s ${s} ${many(s) ? more : one} {t}${end}` : `{a} ${one} {t}${end}`; };
/** The spell or burst a save was made against, from the start of its details. */
const against = e => { const m = /^([^:(]{2,40})/.exec(e.x || ''); return m ? ` against ${m[1].trim()}` : ''; };
const PHRASE = {
  move: () => '{a} moves', hit: e => blow(e, 'hits', 'hit'), shot: e => blow(e, 'hits', 'hit'), crit: e => blow(e, 'hits', 'hit', ' hard'), miss: e => blow(e, 'misses', 'miss'),
  guard: e => `{a} ${e.w || 'holds back'}${e.t ? ' {t}' : ''}`, spell: e => `{a} casts ${e.w || 'a spell'}${e.t ? ' on {t}' : ''}`,
  burn: e => e.a && !e.t ? `{a} ${e.w}` : e.w === 'failed' ? against(e) ? `{t} fails${against(e)}` : '{t} fails the save' : '{t} is caught in it', save: e => `{t} saves${against(e)}${e.w === 'half' ? ', half' : ''}`, hurt: () => '{t} is hurt',
  heal: e => e.w === 'potion' ? '{a} drinks a potion' : e.a ? (e.a === e.t ? '{a} heals themselves' : '{a} heals {t}') : e.n === undefined ? '{t} looks better' : '{t} recovers',
  down: e => `{t} ${e.w || 'falls'}`, dsave: e => `${e.a ? '{a}: ' : ''}death save${e.w ? ', ' + e.w : ''}`, up: e => e.a ? `{a} ${e.w || 'sees to'} {t}` : e.t ? `{t} ${e.w || 'is up again'}` : e.w || 'is up again',
  power: e => `{a} ${e.w || 'does something'}${e.t ? ' {t}' : ''}`,
  cond: e => e.a ? `{a} ${e.w || ''} {t}` : `{t} ${e.w || ''}`, turn: () => "{a}'s turn is over", join: e => `{a} joins the fight${e.w ? (/^from /.test(e.w) ? ' ' : ' and ') + e.w : ''}`,
  roll: e => `${e.a ? '{a} rolls ' : 'Roll: '}${e.w || ''}`, call: e => e.t ? `The DM ${e.w} {t}` : `The DM ${e.w || 'decides'}`, xp: e => e.w || 'The party earns XP',
};
/** The line in parts: strings, and {key} where a name goes. */
export const lineParts = e => (PHRASE[e.k] || (x => `${x.a ? String(x.w).startsWith(':') ? '{a}' : '{a} ' : ''}${x.w || ''}`))(e).split(/(\{a\}|\{t\})/).filter(Boolean).map(p => p === '{a}' ? {key: e.a} : p === '{t}' ? {key: e.t} : p);
const MONEY = /\b(\d[\d,]*) ?(cp|sp|ep|gp|pp)\b/i;
/** The money this event moves for a character: {n, coin, deal: bought or sold} or null. What somebody talks about, what stands written on a thing and a gem "worth 50 gp" are no money. */
export function moneyOf(e) {
  if (!e || !e.a || e.a[0] !== 'c' || !['loot', 'check'].includes(e.k)) return null; let w = String(e.w || '').replace(/“[^”]*”/g, '');
  if (e.k === 'check') { const at = /.*(?: There is also | hands over )(.+)$/s.exec(w); if (!at) return null; w = at[1]; }   // what a look brought stands at the end
  const deal = /^(buys|sells|pays) /.test(w), m = MONEY.exec(w); return m && (deal || !/\bworth\b/i.test(w)) ? { n: Number(m[1].replace(/,/g, '')), coin: m[2].toLowerCase(), ...(deal ? { deal } : {}) } : null;
}
/** MD-222: found money at the end of its line, "+65 gp"; the words say it already, so nothing for a screen reader. */
export const foundNumber = e => { const m = moneyOf(e); return m && !m.deal ? { text: `+${m.n} ${m.coin}`, tone: 'coin', say: '' } : null; };
/** The number at the end of a line: {text, tone, say (for a screen reader)} or null. */
export function lineNumber(e) {
  const kind = (KINDS[e.k] || [])[1], n = e.n;
  if (e.k === 'loot') return foundNumber(e);
  if (kind === 'miss') return {text: 'miss', tone: 'no', say: 'a miss'};
  if (kind === 'heal' && n === undefined) return e.w === 'potion' ? null : {text: '+', tone: 'heal', say: ''};
  if (n === undefined || (kind === 'dmg' && !n && e.k === 'save')) return null;
  return kind === 'dmg' ? {text: '−' + n, tone: 'dmg', say: `${n} damage`} : kind === 'heal' ? {text: '+' + n, tone: 'heal', say: `plus ${n}`} : kind === 'ft' ? {text: `${n} ft`, tone: 'no', say: `${n} feet`} : kind === 'roll' ? {text: String(n), tone: 'no', say: e.k === 'xp' ? `${n} XP` : `rolled ${n}`} : null;
}
/** What was rolled for a line whose number says something else (the damage): {n, say} or null. A check or a death save has its roll as its number. */
export function lineRoll(e) {
  if ((KINDS[e.k] || [])[1] === 'roll') return e.k === 'xp' || e.n === undefined ? null : {n: e.n, say: ''};   // its number, drawn as a die; lineNumber says it
  return e.d === undefined ? null : {n: e.d, say: ['save', 'burn'].includes(e.k) ? `save ${e.d}` : `rolled ${e.d} to hit`};
}
/** The whole line as a sentence: what a screen reader says, and what the tests read. */
export const lineText = (e, name) => { const n = lineNumber(e), r = lineRoll(e); return lineParts(e).map(p => typeof p === 'string' ? p : p.key ? name(p.key) : '').join('').replace(/\s+/g, ' ').trim() + (r && r.say ? `, ${r.say}` : '') + (n && n.say ? `, ${n.say}` : ''); };
/** Names as the main screen's log writes them: a hero's first name, unless two share it. `full`: the whole name of a key. */
const fullNamer = g => k => !k ? '' : k[0] !== 'c' ? k.slice(2) : ((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || { card: {} }).card.name || '?');
export const logNamer = (g, full = fullNamer(g)) => { const first = n => n.split(' ')[0]; return k => { const n = full(k); if (!k || k[0] !== 'c') return n; return Object.values(g.cards || {}).filter(x => x.card && first(x.card.name || '') === first(n)).length > 1 ? n : first(n); }; };
/** Whose line it is, for the colour and the edge: 'us' (party, blue), 'them' (foes, red), 'dm' (gold) or ''. */
export const sideOf = e => e.k === 'call' ? 'dm' : (e.a || e.t) ? (e.a || e.t)[0] === 'm' ? 'them' : 'us' : '';
/** The lines of the main screen, newest first: a move is folded away once the same creature has done something else in that turn, and so is its own roll. */
export function shownEvents(events = []) {
  const same = (a, b) => a.a && a.a === b.a && a.r === b.r && a.tn === b.tn, other = e => e.k !== 'move' && e.k !== 'roll';
  return events.filter((e, i) => !(e.k === 'move' && events.slice(i + 1).some(f => same(e, f) && other(f))) && !(e.k === 'roll' && e.r > 0 && events.some(f => same(e, f) && other(f)))).reverse();
}
