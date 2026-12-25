/* PD-413, step 2: "Other": a player says in their own words what the character tries, and the DM rules on it. Pure (no DOM).
   g.tries = [{id, a, key, name, text, st, cost, skill, dc, total, note}]; st: 'ask' (waits for the DM) -> 'yes' | 'no', or 'roll' (the DM asked for a check) -> 'pass' | 'fail' (waits for the DM to say what happens) -> 'told'.
   The DM decides whether it costs the action, the bonus action or nothing (owner, D61). Every step is one line in the event list. */
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export const SKILLS = ['acrobatics', 'animal handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight of hand', 'stealth', 'survival'];
import { grant } from './stance.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { tell } from './events.js';
export const COSTS = ['action', 'bonus', 'none'];
export const TRY_MAX = 160;
const FEED_MAX = 200;   // as in pd-game.js, which imports this file
export const OPEN = ['ask', 'roll'];   // what blocks the next idea: a rolled one the DM never answered does not hold the player up
const clean = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
const say = (g, text, ev) => tell(g, text, ev);   // PD-459
export const capital = s => String(s).replace(/\b\w/g, c => c.toUpperCase());
/** What waits on this person: the DM rules (ask, pass, fail); the player rolls. */
export const triesFor = (g, isMine, isDM) => (g.tries || []).filter(x => (isDM && ['ask', 'pass', 'fail'].includes(x.st)) || (x.st === 'roll' && (isDM || isMine(x.key))));

export function reduceTries(g, op, ctx, h) {   // h: {dm, owns}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm, list = g.tries || [], x = list.find(t => t.id === d.id), put = o => ({...g, tries: list.map(t => t === x ? {...t, ...o} : t)});
  switch (op.k) {
    case 'g/try': {
      const text = clean(d.text, TRY_MAX), key = typeof d.key === 'string' ? d.key : '', c = Object.values(g.cards || {}).find(q => !q.away && q.card && 'c:' + q.card.cid === key);
      if (!text || !c || !g.pos[key] || !(isDM || h.owns(g, a, key)) || (g.dying && g.dying[key]) || list.some(t => t.key === key && OPEN.includes(t.st))) return g;   // one idea at a time
      const name = String(c.card.name || '?').slice(0, 40);
      if (d.check !== undefined) {   // the DM asks for a check nobody announced: listening at a door, a sound in the dark (run 14, 002)
        const q = d.check; if (!isDM || !isObj(q) || !SKILLS.includes(q.skill) || !Number.isInteger(q.dc) || q.dc < 1 || q.dc > 40) return g;
        return say({...g, tries: [...list.filter(t => t.key !== key), {id: a + ':' + op.s, a, key, name, text, st: 'roll', cost: 'none', skill: q.skill, dc: q.dc}].slice(-12)}, `The DM asks ${name} for ${capital(q.skill)}: ${text}`, {k: 'call', t: key, w: `asks for a ${capital(q.skill)} check from`, x: text});
      }
      return say({...g, tries: [...list.filter(t => t.key !== key), {id: a + ':' + op.s, a, key, name, text, st: 'ask'}].slice(-12)}, `${name} tries something: ${text}`, {k: 'talk', a: key, w: `tries: ${text}`, x: text});
    }
    case 'g/tryres': {   // the DM's ruling
      if (!isDM || !x) return g; const note = clean(d.note, 120), tail = note ? ` ${note}` : '';
      const gift = o => { const y = d.edge === true ? grant(o, x.key) : o; return y === o ? o : say(y, `${x.name} has advantage on their next attack.`, {k: 'cond', t: x.key, w: 'has advantage on the next attack'}); };   // PD-417: granted in words, and it counts
      if (x.st === 'pass' || x.st === 'fail') return d.act === 'tell' ? gift(note ? say(put({st: 'told', note}), `${x.name}: ${note}`, {k: 'talk', a: x.key, w: `: ${note}`}) : put({st: 'told', note: ''})) : g;
      if (d.act === 'back') {   // the DM takes an unanswered check back, to ask again; what it cost this turn is given back (run 16, 031)
        if (x.st !== 'roll') return g; const e = g.enc, u = e && e.phase === 'combat' && x.paid === e.round + ':' + e.turn && e.acts[x.key], {skill: _s, dc: _d, paid: _p, cost, ...ask} = x;
        return say({...g, tries: list.map(t => t === x ? {...ask, st: 'ask'} : t), ...(u ? {enc: {...e, acts: {...e.acts, [x.key]: {...u, [cost]: false}}}} : {})}, `The DM takes back the ${capital(x.skill)} check for ${x.name}.`, {k: 'call', t: x.key, w: `takes back the ${capital(x.skill)} check for`});
      }
      if (x.st !== 'ask' || !['yes', 'no', 'check'].includes(d.act)) return g;
      if (d.act === 'no') return say(put({st: 'no', note}), `The DM rules it out for ${x.name}.${tail}`, {k: 'call', t: x.key, w: 'rules it out for', x: note});
      const cost = COSTS.includes(d.cost) ? d.cost : 'none', e = g.enc, u = e && e.phase === 'combat' && (e.acts[x.key] || {action: false, bonus: false}), mine = u && e.order[e.turn] === x.key;
      const paid = mine && cost !== 'none' && !u[cost] ? {enc: {...e, acts: {...e.acts, [x.key]: {...u, [cost]: true}}}} : {}, word = mine && cost !== 'none' ? ` (${cost === 'bonus' ? 'bonus action' : 'action'})` : '';
      if (d.act === 'yes') return gift({...say(put({st: 'yes', cost, note}), `The DM allows it for ${x.name}${word}.${tail}`, {k: 'call', t: x.key, w: 'allows it for', x: [word.replace(/[ ()]+/, ''), note].filter(Boolean).join('. ')}), ...paid});
      if (!SKILLS.includes(d.skill) || !Number.isInteger(d.dc) || d.dc < 1 || d.dc > 40) return g;
      return {...say(put({st: 'roll', cost, skill: d.skill, dc: d.dc, ...(paid.enc ? {paid: e.round + ':' + e.turn} : {})}), `The DM asks ${x.name} for ${capital(d.skill)}${word}.`, {k: 'call', t: x.key, w: `asks for a ${capital(d.skill)} check from`}), ...paid};   // the DC is the DM's to share
    }
    case 'g/tryroll': {
      const n = d.total; if (!x || x.st !== 'roll' || !Number.isInteger(n) || n < -10 || n > 80 || !(isDM || h.owns(g, a, x.key))) return g;
      const die = Number.isInteger(d.d20) && d.d20 >= 1 && d.d20 <= 20 && n - d.d20 === d.bonus, mod = die && d.bonus ? (d.bonus > 0 ? '+' : '') + d.bonus : '', pass = rulesetOfTable(g).check.meets(n, x.dc);
      const line = {id: a + ':' + op.s, a, label: `${x.name} · ${capital(x.skill)}`.slice(0, 60), notation: '1d20' + mod, faces: die ? [d.d20] : [], total: n, detail: die ? `1d20: ${d.d20}${mod ? '  ·  ' + mod : ''}` : '', notes: [], at: 0};
      const o = say(put({st: pass ? 'pass' : 'fail', total: n}), `${x.name} rolls ${capital(x.skill)}: ${n}, ${pass ? 'a success' : 'a failure'}.`, {k: 'check', a: x.key, n: n >= 0 ? n : undefined, w: `${capital(x.skill)}: ${pass ? 'a success' : 'a failure'}`, x: line.detail}); return {...o, feed: [...(g.feed || []), line].slice(-FEED_MAX)};
    }
    case 'g/tryclose': return x && (isDM || (h.owns(g, a, x.key) && !['pass', 'fail'].includes(x.st))) ? {...g, tries: list.filter(t => t !== x)} : g;   // taken back, or read
    default: return undefined;
  }
}
