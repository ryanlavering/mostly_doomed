/* PD-361: a rest the DM offers the whole table. Pure (no DOM).
   g.rest = null | {id, kind: 'long'|'short', rows: [{cid, name, st: 'ask'|'taken'|'declined'|'dead'|'dying'}]}   (the dead and the dying are listed and not asked)
   Each person's prompt is a g.fx entry (kind 'rest', rid = the offer id), shown in "For your character". The prompt is answered once, with g/restans, and only
   the answering device applies the rest to its own sheet, after the reducer accepted the answer: a second tap, a stale prompt or a repeated offer cannot apply it twice. */
import { wakeRested } from './npc.js';
import { tell } from './events.js';
import { entriesOf, isMine } from './owners.js';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const entryOfCid = (g, cid) => Object.entries(g.cards || {}).find(([, c]) => !c.away && c.card && c.card.cid === cid);
export const FX_MAX = 30;
/** No rest helps the dead, or somebody still dying (run 11 friction 025: a long rest raised the dead). */
const cannot = (g, cid) => { const x = (g.dying || {})['c:' + cid]; return x && x.st !== 'stable' ? x.st : ''; };

export function reduceRest(g, op, ctx, h) {   // h: {dm}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm;
  switch (op.k) {
    case 'g/rest': {   // the DM offers a short or long rest to everyone at the table; not in a fight
      if (!isDM) return g;
      if (d.stop === true) return g.rest ? {...g, rest: null, fx: (g.fx || []).filter(f => f.kind !== 'rest')} : g;
      if (!['long', 'short'].includes(d.kind) || (g.enc && g.enc.phase !== 'free')) return g;
      const rows = Object.values(g.cards || {}).filter(c => !c.away && c.card && c.card.cid).slice(0, FX_MAX).map(c => ({cid: String(c.card.cid).slice(0, 40), name: String(c.card.name || 'Character').slice(0, 40), st: cannot(g, c.card.cid) || 'ask'}));
      if (!rows.some(r => r.st === 'ask')) return g;
      const id = a + ':' + op.s, word = d.kind === 'long' ? 'long' : 'short';
      const fx = rows.filter(r => r.st === 'ask').map(r => ({id: id + ':' + r.cid, key: 'c:' + r.cid, kind: 'rest', rk: d.kind, rid: id, n: 0, label: `Take a ${word} rest now?`}));
      return {...g, rest: {id, kind: d.kind, rows}, fx: [...(g.fx || []).filter(f => f.kind !== 'rest'), ...fx].slice(-FX_MAX)};   // a new offer retires the old prompts: one prompt can only ever answer its own offer
    }
    case 'g/restans': {   // one person answers for their own character (the DM only for a seat, which has no player)
      const r = g.rest, row = r && d.id === r.id && typeof d.cid === 'string' && r.rows.find(x => x.cid === d.cid);
      if (!row || row.st !== 'ask' || typeof d.ok !== 'boolean' || (d.ok && cannot(g, d.cid))) return g;
      const en = entryOfCid(g, d.cid), mine = entriesOf(g, a).some(([, c]) => !c.away && c.card.cid === d.cid);
      if (!mine && !(isDM && en && en[1].seat)) return g;
      const o = {...(d.ok ? tell(g, `${row.name} takes a ${r.kind} rest.`, {k: 'rest', a: 'c:' + d.cid, w: `takes a ${r.kind} rest`}) : g), rest: {...r, rows: r.rows.map(x => x === row ? {...x, st: d.ok ? 'taken' : 'declined'} : x)}, fx: (g.fx || []).filter(f => !(f.kind === 'rest' && f.rid === r.id && f.key === 'c:' + d.cid))};
      return d.ok && r.kind === 'long' ? wakeRested(o) : o;
    }
    case 'g/resthd': {   // PD-373: one line for the table about Hit Dice spent on a short rest, from the device that holds the sheet (or the DM for a seat)
      const en = typeof d.cid === 'string' && entryOfCid(g, d.cid), n = d.n, hp = d.hp;
      if (!en || !Number.isInteger(n) || n < 1 || n > 20 || !Number.isInteger(hp) || hp < 0 || hp > 999) return g;
      if (!(isMine(g, a, en[1]) || (isDM && en[1].seat))) return g;
      return tell(g, `${String(en[1].card.name || 'Character').slice(0, 40)} spends ${n} Hit ${n === 1 ? 'Die' : 'Dice'} and regains ${hp} HP.`, {k: 'heal', t: 'c:' + d.cid, n: hp, x: `${n} Hit ${n === 1 ? 'Die' : 'Dice'}`});
    }
    default: return undefined;
  }
}
