/* PD-361: a rest the DM offers the whole table. Pure (no DOM).
   g.rest = null | {id, kind: 'long'|'short', rows: [{cid, name, st: 'ask'|'taken'|'declined'|'dead'|'dying'}]}   (the dead and the dying are listed and not asked)
   Each person's prompt is a g.fx entry (kind 'rest', rid = the offer id), shown in "For your character". The prompt is answered once, with g/restans, and only
   the answering device applies the rest to its own sheet, after the reducer accepted the answer: a second tap, a stale prompt or a repeated offer cannot apply it twice. */
import { wakeRested } from './npc.js';
import { tell } from './events.js';
import { entriesOf, isMine } from './owners.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { careWords } from './care.js';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const entryOfCid = (g, cid) => Object.entries(g.cards || {}).find(([, c]) => !c.away && c.card && c.card.cid === cid);
export const FX_MAX = 30;
/** Who cannot rest: the rules say (run 11 friction 025: a long rest raised the dead). */
const cannot = (g, cid) => rulesetOfTable(g).rest.barred((g.dying || {})['c:' + cid]);

/** MD-153: somebody trained saw to the wounds of `en` ({cid, by, deg, n: the check, hp: what it gave or took}); the sheet was changed by the device that holds it. */
function treated(g, d, en, may) {
  const T = rulesetOfTable(g), R = T.rest, by = typeof d.by === 'string' && Object.values(g.cards || {}).find(c => !c.away && c.card && 'c:' + c.card.cid === d.by), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!may || !by || !(by.card.med > 0) || !R.treats('short') || (g.enc && g.enc.phase !== 'free') || !int(d.deg, -1, 2) || !int(d.n, 1, 99) || !(d.deg > 0 ? int(d.hp, 0, 99) : d.deg < 0 ? int(d.hp, -99, 0) : d.hp === 0)) return g;
  const nm = c => String(c.card.name || 'Character').slice(0, 40), text = careWords(nm(by), nm(en[1]), d.deg, d.n, R.TREAT_DC), t = 'c:' + d.cid;
  if (d.deg > 0) return tell(g, `${text}: ${d.hp} HP.`, {k: 'heal', a: d.by, t, n: d.hp, x: text});
  return tell(g, `${text}${d.hp < 0 ? `: ${-d.hp} HP lost` : ''}.`, {k: 'power', a: d.by, t, w: d.deg < 0 ? 'makes the wounds worse of' : 'cannot help', x: text});
}

export function reduceRest(g, op, ctx, h) {   // h: {dm}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm, R = rulesetOfTable(g).rest;
  switch (op.k) {
    case 'g/rest': {   // the DM offers a short or long rest to everyone at the table; not in a fight
      if (!isDM) return g;
      if (d.stop === true) return g.rest ? {...g, rest: null, fx: (g.fx || []).filter(f => f.kind !== 'rest')} : g;
      if (!R.KINDS.includes(d.kind) || (g.enc && g.enc.phase !== 'free')) return g;
      const rows = Object.values(g.cards || {}).filter(c => !c.away && c.card && c.card.cid).slice(0, FX_MAX).map(c => ({cid: String(c.card.cid).slice(0, 40), name: String(c.card.name || 'Character').slice(0, 40), st: cannot(g, c.card.cid) || 'ask'}));
      if (!rows.some(r => r.st === 'ask')) return g;
      const id = a + ':' + op.s, word = R.WORDS[d.kind][1];
      const fx = rows.filter(r => r.st === 'ask').map(r => ({id: id + ':' + r.cid, key: 'c:' + r.cid, kind: 'rest', rk: d.kind, rid: id, n: 0, label: `Take ${word} now?`}));
      return {...g, rest: {id, kind: d.kind, rows}, fx: [...(g.fx || []).filter(f => f.kind !== 'rest'), ...fx].slice(-FX_MAX)};   // a new offer retires the old prompts: one prompt can only ever answer its own offer
    }
    case 'g/restans': {   // one person answers for their own character (the DM only for a seat, which has no player)
      const r = g.rest, row = r && d.id === r.id && typeof d.cid === 'string' && r.rows.find(x => x.cid === d.cid);
      if (!row || row.st !== 'ask' || typeof d.ok !== 'boolean' || (d.ok && cannot(g, d.cid))) return g;
      const en = entryOfCid(g, d.cid), mine = entriesOf(g, a).some(([, c]) => !c.away && c.card.cid === d.cid);
      if (!mine && !(isDM && en && en[1].seat)) return g;
      const o = {...(d.ok ? tell(g, `${row.name} takes ${R.WORDS[r.kind][1]}.`, {k: 'rest', a: 'c:' + d.cid, w: `takes ${R.WORDS[r.kind][1]}`}) : g), rest: {...r, rows: r.rows.map(x => x === row ? {...x, st: d.ok ? 'taken' : 'declined'} : x)}, fx: (g.fx || []).filter(f => !(f.kind === 'rest' && f.rid === r.id && f.key === 'c:' + d.cid))};
      return d.ok && R.wakes(r.kind) ? wakeRested(o) : o;
    }
    case 'g/resthd': {   // PD-373: one line for the table about Hit Dice spent on a short rest, from the device that holds the sheet (or the DM for a seat)
      const en = typeof d.cid === 'string' && entryOfCid(g, d.cid), n = d.n, hp = d.hp;
      if (en && d.by !== undefined) return treated(g, d, en, isMine(g, a, en[1]) || (isDM && en[1].seat));   // MD-153
      if (!en || !R.diceOk(n, hp)) return g;
      if (!(isMine(g, a, en[1]) || (isDM && en[1].seat))) return g;
      return tell(g, `${String(en[1].card.name || 'Character').slice(0, 40)} spends ${R.diceWords(n)} and regains ${hp} HP.`, {k: 'heal', t: 'c:' + d.cid, n: hp, x: R.diceWords(n)});
    }
    default: return undefined;
  }
}
