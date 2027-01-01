/* MD-251: a story map in play (docs/design/story-maps.md). Two parts:
   public, g.saga = {facts: [{id, t, from, at}], choice?: {id, q, opts: [{id, label}], votes: {key: answer}}, end?: {id, title, t}}, by g/saga from the DM and g/pick from whoever answers for a character. It is not there until a story map needs it.
   On the DM's device alone, md.table.saga.<room> = {map: the story map as it was checked, done, picks, marks: what it remembers of the party on all its maps and never says (MD-278), on?: {id, n}: the beat going on and its next step, past: [the same for the story maps they were on before (MD-244), the latest last]}. */
import { tell } from './events.js';
import { host } from './host.js';
import { houseRule } from './allow.js';
import { isOut, quietRounds } from './encounter.js';
import { waits, playsItself } from './decide.js';
import { readers } from './moments.js';
import { tieOn, tieClock } from './tiebreak.js';
import { undoPending } from './undo.js';
import { isMine } from './owners.js';
import { waitK } from '../map/walk.js';
import { nextName, namesInUse, rowOf } from '../map/newmon.js';
import { chestSpot, standUp, hideInScene, tellFeats } from '../map/mappane.js';
import { nextBeat, unfinished, featOf, cleanStoryMap, openTo, foesFor } from '../map/storymap.js';
import { WRITTEN } from './writing.js';
import { capFirst } from './feats.js';
import { coinWords } from '../map/traders.js';
import { feel } from './cast.js';   // MD-252

export const FACTS_MAX = 40;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', ID = /^[a-z0-9-]{1,16}$/;
export const factsOf = g => (g.saga || {}).facts || [];
/** The choice before the party, or null. Play waits for it (decide.js). */
export const choiceOf = g => (g.saga || {}).choice || null;
/** How the campaign ended: {id, title, t}, or null. */
export const endOf = g => (g.saga || {}).end || null;
const alive = (g, k) => !!g.pos[k] && !(g.dying && g.dying[k]) && !isOut(g, k);
/** Who has a voice: every character on the map who is up. */
export const voices = g => Object.values(g.cards || {}).filter(c => !c.away && alive(g, 'c:' + c.card.cid)).map(c => 'c:' + c.card.cid);
/** {counts: {answer: n}, open: how many have not spoken, best: the answers with most votes, sure: nobody still to come can change it}. */
export function countOf(g) {
  const c = choiceOf(g), all = voices(g), counts = Object.fromEntries(c.opts.map(o => [o.id, 0])); let open = 0; for (const k of all) if (Object.hasOwn(counts, c.votes[k] || '')) counts[c.votes[k]]++; else open++;
  const top = Math.max(...Object.values(counts)), best = c.opts.map(o => o.id).filter(x => counts[x] === top), next = Math.max(0, ...Object.entries(counts).filter(([x]) => x !== best[0]).map(([, n]) => n)); return { counts, open, best, sure: best.length === 1 && top > next + open };
}
export function reduceSaga(g, op, ctx, h) {   // h: {dm, owns}
  const d = isObj(op.d) ? op.d : {}, s = g.saga || { facts: [] }, put = o => ({ ...g, saga: { ...s, ...o } });
  switch (op.k) {
    case 'g/saga': {
      if (op.a !== h.dm) return g; if (d.clear === true) { const { saga: _s, ...rest } = g; return g.saga ? rest : g; }
      if (isObj(d.fact)) { const f = { id: str(d.fact.id, 16), t: str(d.fact.t, 160), from: str(d.fact.from, 40), at: str(d.fact.at, 40) }; if (!ID.test(f.id) || !f.t || s.facts.some(x => x.id === f.id)) return g; return tell(put({ facts: [...s.facts, f].slice(-FACTS_MAX) }), null, { k: 'story', w: `The party learns: ${f.t}` }); }
      if (isObj(d.end)) { const e = { id: str(d.end.id, 16), title: str(d.end.title, 60), t: str(d.end.t, 200) }; if (s.end || !ID.test(e.id) || !e.title || !e.t) return g; return tell(put({ end: e }), null, { k: 'story', w: `${e.title}, the end. ${e.t}` }); }
      if (Number.isInteger(d.paid)) { const key = typeof d.key === 'string' ? d.key : ''; if (d.paid < 1 || d.paid > 1e9 || !g.pos[key] || key[0] !== 'c') return g; return tell({ ...g }, null, { k: 'loot', a: key, w: `pays ${str(d.to, 40) ? str(d.to, 40) + ' ' : ''}${coinWords(d.paid)}` }); }
      if (isObj(d.ask)) {
        const opts = (Array.isArray(d.ask.opts) ? d.ask.opts : []).slice(0, 4).map(o => ({ id: str(o && o.id, 16), label: str(o && o.label, 30) })), q = str(d.ask.q, 140); if (s.choice || !q || !ID.test(d.ask.id) || opts.length < 2 || opts.some(o => !ID.test(o.id) || !o.label)) return g;
        return tell(put({ choice: { id: d.ask.id, q, opts, votes: {} } }), null, { k: 'talk', w: q });
      }
      if (typeof d.pick === 'string') { const o = s.choice && s.choice.id === d.id && s.choice.opts.find(x => x.id === d.pick); if (!o) return g; const { choice: _c, ...rest } = s; return tell({ ...g, saga: rest }, null, { k: 'vote', w: `The party decides${d.coin === true ? ', by a coin' : ''}: ${o.label.charAt(0).toLowerCase() + o.label.slice(1)}` }); }
      if (isObj(d.as)) { const l = Object.entries(d.as).map(([n, k]) => [str(n, 40), str(k, 40)]).filter(([n, k]) => n && k && n !== k && !/^__/.test(n)); if (!l.length) return g; const had = Object.entries(s.as || {}).filter(([n]) => !l.some(([x]) => x === n)); return put({ as: Object.fromEntries([...had, ...l].slice(-FACTS_MAX)) }); }   // MD-285: {name: kind} of those who go by another name
      if (typeof d.gift === 'string') { const label = str(d.gift, 60), key = typeof d.key === 'string' ? d.key : ''; if (!label || !g.pos[key] || key[0] !== 'c') return g; return tell({ ...g, fx: [...g.fx, { id: `${op.a}:${op.s}`, key, kind: 'item', n: 1, label }].slice(-30) }, null, { k: 'loot', a: key, w: `is given ${label}` }); }
      return g;
    }
    case 'g/pick': {   // {id, key, v}: one voice for each character, changeable while the question is open
      const c = s.choice; if (!c || d.id !== c.id || !c.opts.some(o => o.id === d.v) || !voices(g).includes(d.key) || !(op.a === h.dm || h.owns(g, op.a, d.key)) || c.votes[d.key] === d.v) return g;
      return put({ choice: { ...c, votes: { ...c.votes, [d.key]: d.v } } });
    }
    default: return undefined;
  }
}

/* ---- the DM's device ---- */
const KEY = t => 'md.table.saga.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { const r = JSON.parse(localStorage.getItem(KEY(t))); return isObj(r) && isObj(r.map) ? r : null; } catch { return null; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
export const clearSaga = t => { try { localStorage.removeItem(KEY(t)); } catch {} };
export const exportSaga = t => load(t);
const marksOf = r => (r && Array.isArray(r.marks) ? r.marks : []).filter(x => ID.test(x)).slice(-40);
/** One of them, checked like a new one; null when it is none. */
function sound(r) {
  const m = isObj(r) && cleanStoryMap({ ...r.map }).map; if (!m) return null; const ids = new Set(m.beats.map(b => b.id)), on = isObj(r.on) && ids.has(r.on.id) ? { on: { id: r.on.id, n: Math.max(0, r.on.n | 0) } } : {};
  return { map: m, done: (Array.isArray(r.done) ? r.done : []).filter(x => ids.has(x)), picks: Object.fromEntries(Object.entries(isObj(r.picks) ? r.picks : {}).filter(([k, v]) => ID.test(k) && ID.test(v)).slice(0, 20)), marks: marksOf(r), ...on };
}
const PAST = 8, pastOf = r => r && Array.isArray(r.past) ? r.past.filter(x => isObj(x) && isObj(x.map)) : [], alone = ({ past: _p, ...r }) => r;
/** The next DM's device takes it on. */
export function importSaga(t, r) { const now = sound(r); if (now) keep(t, { ...now, past: pastOf(r).slice(-PAST).map(sound).filter(Boolean) }); }
export function startSaga(t, map) { const r = load(t); keep(t, { map, done: [], picks: {}, marks: marksOf(r), past: r ? [...pastOf(r), alone(r)].filter(x => x.map.id !== map.id).slice(-PAST) : [] }); }
/** The story map they are on; back on an earlier one, its story goes on where it was. */
function here(t, g) {
  const r = load(t), is = x => x.map.label === g.map.label; if (!r || !g.map) return null; if (is(r)) return r;
  const old = pastOf(r).find(is); if (!old) return null; const now = { ...old, marks: marksOf(r), past: [...pastOf(r).filter(x => x !== old), alone(r)] }; keep(t, now); return now;
}
const knownTo = (g, r) => new Set([...factsOf(g).map(f => f.id), ...marksOf(r)]);
const standOf = (g, r) => ({ done: r.done, picks: r.picks, facts: knownTo(g, r), told: new Set((g.feats || []).filter(f => f.told).map(f => f.id)), party: Object.entries(g.pos).filter(([k]) => k[0] === 'c').map(([, p]) => p), calm: !Object.keys(g.pos).some(k => k[0] === 'm' && !isOut(g, k)) });
export const SLOW = 2, GIVE_UP = 10;   // quiet rounds before the story goes on by itself; and before it lets the party walk on whatever is left
/** Does the story hold the party here (onward.js)? */
export const sagaHolds = (t, g) => { const r = here(t, g); return !!r && (!!r.on || quietRounds(g) < GIVE_UP && unfinished(r.map, standOf(g, r))); };

const lean = (al, want) => want === 'lawful' ? al[0] === 'l' : want === 'chaotic' ? al[0] === 'c' : want === 'good' ? al.endsWith('g') : al.endsWith('e');
/** What a bot says: any answer, three times as likely one that suits its alignment. */
export function leanTo(opts, al = '', rng = Math.random) { const w = opts.map(o => o.for && al && lean(al, o.for) ? 3 : 1); let n = rng() * w.reduce((a, b) => a + b, 0); return (opts.find((_, i) => (n -= w[i]) < 0) || opts.at(-1)).id; }
/** The characters this person answers for. */
export const askedOf = (t, g, me) => voices(g).filter(k => Object.values(g.cards).some(c => 'c:' + c.card.cid === k && !c.bot && isMine(g, me, c)));
const tieId = (g, c) => `saga:${c.id}:${g.restored ? g.restored.at : ''}`;
export const choiceTie = tieId;
const pick = (t, c, v, coin = false) => t.submit('g/saga', { id: c.id, pick: v, ...(coin ? { coin: true } : {}) });
export const decideIt = (t, g, v) => pick(t, choiceOf(g), v);
export const tossIt = (t, g, rng = Math.random) => { const { best } = countOf(g); return pick(t, choiceOf(g), best[Math.floor(rng() * best.length)], best.length > 1); };
const THINK_MS = 1200; let mem = { at: 0, was: '' };
function askRound(t, g, r, c, now, rng) {
  if (mem.was !== tieId(g, c)) mem = { at: now, was: tieId(g, c) }; const n = countOf(g), human = askedOf(t, g, t.view().me).length > 0, others = voices(g).some(k => Object.values(g.cards).some(x => 'c:' + x.card.cid === k && !x.bot) && !c.votes[k]);
  if (n.sure || !n.open && n.best.length === 1) return pick(t, c, n.best[0]);
  const bot = voices(g).find(k => !c.votes[k] && Object.values(g.cards).some(x => 'c:' + x.card.cid === k && x.bot));
  if (bot) { if (now - mem.at < THINK_MS * waitK(g)) return false; mem.at = now; const pd = host(), said = r.map.beats.flatMap(b => b.do).find(s => s.choice === c.id); return t.submit('g/pick', { id: c.id, key: bot, v: leanTo(said ? said.opts.filter(o => c.opts.some(x => x.id === o.id)) : c.opts, pd && pd.alignment ? pd.alignment(bot.slice(2)) || '' : '', rng) }); }
  if (others || !playsItself(t)) return false;   // somebody at the table still has to say, or settles the tie
  return !tieOn() || human || tieClock(tieId(g, c)) ? tossIt(t, g, rng) : false;
}
const spotOf = (g, r, id) => { const all = [...r.map.folk, ...r.map.things, ...r.map.beats.flatMap(b => b.do).filter(s => s.come).map(s => s.come)]; return (g.feats || []).find(f => f.id === id) || all.find(f => f.id === id); };
const levelHere = g => { const l = voices(g).map(k => { const c = Object.values(g.cards).find(x => 'c:' + x.card.cid === k); return Number(c && c.card.level) || 1; }); return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : 1; };
/** Everybody whose purse is kept here pays their share: 'all' they have, or so much each. */
function payUp(t, g, s) {
  const pd = host(); if (!pd || !pd.purseOf) return; for (const k of voices(g)) { const cid = k.slice(2), has = pd.purseOf(cid).cp, cp = s.pay === 'all' ? has : Math.min(has, s.pay); if (cp > 0 && pd.payCoins(cid, cp)) t.submit('g/saga', { paid: cp, key: k, to: s.to || '' }); }
}
/** One step of a beat. True when it is done with. */
function play(t, g, s, r) {
  const line = (text, say, k = 'talk') => t.submit('g/elog', { text: text.slice(0, 280), ev: { k, w: text.slice(0, 280), ...(say ? { say } : {}) } }) !== false;
  if (s.say) { const f = spotOf(g, r, s.say), by = s.by || capFirst(f.name.split(',')[0]); return line(`${by}: “${s.t}”`, { x: f.x, y: f.y, by, t: s.t }); }
  if (s.show) { const f = s.at ? spotOf(g, r, s.at) : s; return line(`${s.by ? `${s.by}: ` : ''}${s.t}`, { x: f.x, y: f.y, ...(s.by ? { by: s.by } : {}), t: s.t, on: WRITTEN.includes(s.show) ? s.show : 'plaque' }); }
  if (s.log) return line(s.log);
  if (s.fact) { t.submit('g/saga', { fact: { id: s.fact, t: s.t, from: s.from, at: g.map.label } }); return true; }   // known already: nothing to add
  if (s.gift) { const k = voices(g)[0]; if (k) t.submit('g/saga', { gift: s.gift, key: k }); return true; }
  if (s.come) { tellFeats(t, l => [...l.filter(f => f.id !== s.come.id), featOf(s.come)]); return true; }
  if (s.pay) { payUp(t, g, s); return true; }
  if (s.end) { t.submit('g/saga', { end: { id: s.end, title: s.title, t: s.t } }); return true; }
  if (s.feel) { feel(t, s.who, s.feel); return true; }
  if (s.leave) { tellFeats(t, l => l.filter(f => f.id !== s.leave)); t.submit('g/feats', { set: true, list: (g.feats || []).filter(f => f.id !== s.leave) }); return true; }
  if (s.fight) {
    const pd = host(), pool = (pd && pd.monsterPool && pd.monsterPool()) || [], I = pd.bag.init || (pd.bag.init = { round: 1, turn: 0, rows: [] });
    const foes = foesFor(s.fight, voices(g).length, levelHere(g)), as = Object.fromEntries(foes.filter(f => f.name.toLowerCase() !== f.kind.toLowerCase()).map(f => [f.name, f.kind])); if (Object.keys(as).length) t.submit('g/saga', { as });
    for (const f of foes) { const mon = pool.find(m => m.name.toLowerCase() === f.kind.toLowerCase()); if (!mon) continue; const now = t.view().game, name = nextName(f.name, namesInUse(now, I.rows)), at = chestSpot(t, now, f); I.rows = [...(I.rows || []), rowOf(mon, name, houseRule(g, 'mhp') === 'roll')];
      if (at) standUp(t, now, 'm:' + name, at); else hideInScene(t, { monsters: [{ key: 'm:' + name, x: f.x, y: f.y, sz: 1 }] }); }
    try { pd.save(); } catch {} return true;
  }
  if (s.choice) return t.submit('g/saga', { ask: { id: s.choice, q: s.q, opts: openTo(s.opts, knownTo(g, r)).map(({ id, label }) => ({ id, label })) } }) !== false;
  return true;
}
let last = { at: 0, map: '' };
/** Every tick on the DM's device: one step at a time, each when the one before has been read. True when something was done. */
export function tickSaga(t, g, now = Date.now(), rng = Math.random) {
  const r = here(t, g); if (!r || !g.enc || g.halt || undoPending()) return false; const c = choiceOf(g);
  if (c) return !!askRound(t, g, r, c, now, rng);
  const open = r.on && r.map.beats.find(b => b.id === r.on.id), asked = open && (open.do[r.on.n - 1] || {}).choice;
  if (asked && !r.picks[asked]) { const v = [...(g.events || [])].reverse().find(e => e.k === 'vote' && /^The party decides/.test(e.w || '')), o = v && open.do[r.on.n - 1].opts.find(x => v.w.toLowerCase().endsWith(': ' + x.label.toLowerCase())); if (!o) { keep(t, { ...r, on: { ...r.on, n: r.on.n - 1 } }); return true; } keep(t, { ...r, picks: { ...r.picks, [asked]: o.id } }); return true; }   // taken back by an undo: asked again
  if (g.enc.phase !== 'free' || g.enc.defeat || g.flight && g.flight.st === 'gone' || waits(t) || readers(t).size || now - last.at < 450) return false;
  if (open) {
    if (r.on.n >= open.do.length) { const { on: _o, ...rest } = r; keep(t, { ...rest, done: [...r.done, open.id] }); return true; }
    last = { at: now }; const st = open.do[r.on.n], only = st.choice && openTo(st.opts, knownTo(g, r)), next = { ...r, on: { ...r.on, n: r.on.n + 1 } };
    if (st.mark) { keep(t, { ...next, marks: [...new Set([...marksOf(r), st.mark])] }); return true; }
    if (only && only.length === 1) { keep(t, { ...next, picks: { ...r.picks, [st.choice]: only[0].id } }); return true; }   // nothing to choose between: no question
    if (!play(t, g, st, r)) return false; keep(t, next); return true;
  }
  const b = nextBeat(r.map, standOf(g, r), quietRounds(g) >= SLOW); if (!b) return false; keep(t, { ...r, on: { id: b.id, n: 0 } }); return true;
}
