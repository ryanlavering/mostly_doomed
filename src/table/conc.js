/* MD-35: concentration saves. Pure (no DOM). Damage from the table to someone concentrating asks for a Constitution save, DC 10 or half the damage (SRD 5.1); the sheet works out the DC and already ends the spell at 0 HP.
   g.conc = [{id, key, dc, ok?, total?}], one for each hit. The spell's name stays off it (the sheet knows it). `ok` = the DM answered for a sheet on another device, which then carries it out. */
import { tell } from './events.js';
import { uidOf } from './owners.js';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export const CONC_MAX = 20;
const entry = (g, key) => Object.entries(g.cards || {}).find(([, c]) => !c.away && 'c:' + c.card.cid === key) || Object.entries(g.cards || {}).find(([, c]) => 'c:' + c.card.cid === key);
/** Who holds the sheet: the DM for a seat (and for a player who is away), else the player. */
export const holderOf = (g, key, dm) => { const e = entry(g, key); return !e || e[1].seat || e[1].away ? dm : uidOf(...e); };
const nameOf = (g, key) => ((entry(g, key) || [0, {card: {}}])[1].card || {}).name || '?';
const total = v => Number.isInteger(v) && v >= -10 && v <= 99;
/** What a snapshot may put back. */
export const cleanConc = v => (Array.isArray(v) ? v : []).filter(x => isObj(x) && typeof x.id === 'string' && /^c:.{1,38}$/.test(x.key) && Number.isInteger(x.dc)).slice(-CONC_MAX);
/** After damage to a sheet (charOps.hp answered `r`): the save it asks for, if any. */
export const concHit = (t, key, r) => { if (r && r.ok && r.conc) t.submit('g/conc', {key, dc: r.conc.dc}); };

export function reduceConc(g, op, ctx, h) {   // h: {dm, owns}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm, list = g.conc || [];
  switch (op.k) {
    case 'g/conc':
      return typeof d.key === 'string' && entry(g, d.key) && (isDM || h.owns(g, a, d.key)) && Number.isInteger(d.dc) && d.dc >= 10 && d.dc <= 500
        ? {...g, conc: [...list, {id: a + ':' + op.s, key: d.key, dc: d.dc}].slice(-CONC_MAX)} : g;
    case 'g/concres': {
      const x = list.find(y => y.id === d.id); if (!x || !(isDM || h.owns(g, a, x.key))) return g;
      const gone = {...g, conc: list.filter(y => y !== x)};
      if (d.drop === true) return gone;   // the spell had ended anyway: nothing to tell
      const answered = x.ok !== undefined, ok = answered ? x.ok : d.ok, n = answered ? x.total : d.total;
      if (typeof ok !== 'boolean' || (n !== undefined && !total(n))) return g;
      if (a !== holderOf(g, x.key, h.dm)) return isDM && !answered ? {...g, conc: list.map(y => y === x ? {...x, ok, ...(n === undefined ? {} : {total: n})} : y)} : g;
      const spell = typeof d.spell === 'string' ? d.spell.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 40) : '', words = `${ok ? 'keeps' : 'loses'} ${ok || !spell ? 'concentration' : spell}${n === undefined ? '' : ` (${n})`}`;
      return tell(gone, `${nameOf(g, x.key)} ${words}.`, {k: 'talk', a: x.key, w: words});
    }
    default: return undefined;
  }
}
