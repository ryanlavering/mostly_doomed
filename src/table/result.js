/* PD-425, second half: after the dice and before anything changes, the DM sees what the rules give and sends it, changed or not. Pure (no DOM).
   g.allow.res = 'off' | 'players' | 'all'   whose results in a fight wait for the DM: nobody's, the players' own, or every bot's and monster's too.
   g.res = [{id, a, key, target, kind: 'attack', total, hit, crit, n, arm, how, behind, detail, rider, oa, dice} | {id, a, key, target, kind: 'heal', n, head, detail}], with st: 'hold' (the DM is thinking) or 'sent' (a heal the caster's device now carries out).
   Only what the attacker's own player knows is in here: never an AC or a monster's HP. An attack is carried out by the DM's device, a heal by the caster's. */
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const plain = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').slice(0, n) : '';
export const RES = {off: 'go out at once', players: 'players\' wait for me', all: 'all wait for me'};
const amount = n => Number.isInteger(n) && n >= 0 && n <= 999;
/** Does what this creature does now wait for the DM? */
export function resultOn(g, key, isDM) {
  const m = g.allow && g.allow.res; if (!m || m === 'off' || !g.enc || g.enc.phase !== 'combat') return false;
  return m === 'all' || (!isDM && !Object.values(g.cards || {}).some(c => !c.away && c.bot && 'c:' + c.card.cid === key));
}
/** The sentence everybody reads. `was` = the result as it was rolled: what the DM changed is told without the numbers that no longer fit. */
export function resText(x, name, was = x, note = '') {
  if (x.kind === 'heal') return `${x.head}${x.n === was.n ? x.detail : x.n ? ` for ${x.n}` : ', to no effect'}.`;
  if (!x.hit) return `${name(x.key)} attacks ${name(x.target)}${x.arm}${x.behind}${x.how}${was.hit ? ' and misses' : `: ${x.total} misses`}.`;
  return `${name(x.key)} hits ${name(x.target)}${x.arm}${x.crit ? ' (critical)' : ''}${x.how} for ${was.hit && x.n === was.n ? x.detail : x.n}${note}.`;
}
/** Is a result of this creature still with the DM? */
export const undecided = (g, key) => (g.res || []).some(x => x.st !== 'sent' && (!key || x.key === key));

export function reduceResult(g, op, ctx, h) {   // h: {dm, owns, keyOk, open(g, id): the asker may let it go}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm, list = g.res || [], x = list.find(y => y.id === d.id);
  switch (op.k) {
    case 'g/res': {
      if (!h.keyOk(d.key) || !h.keyOk(d.target) || !(isDM || h.owns(g, a, d.key)) || !resultOn(g, d.key, isDM) || !g.pos[d.key] || !amount(d.n) || list.length >= 10) return g;
      const base = {id: a + ':' + op.s, a, key: d.key, target: d.target, n: d.n, detail: plain(d.detail, 160)};
      if (d.kind === 'heal') return {...g, res: [...list, {...base, kind: 'heal', head: plain(d.head, 120)}]};
      if (d.kind !== 'attack' || !Number.isInteger(d.total) || typeof d.hit !== 'boolean') return g;
      return {...g, res: [...list, {...base, kind: 'attack', total: d.total, hit: d.hit, crit: d.crit === true, arm: plain(d.arm, 50), how: plain(d.how, 160), behind: plain(d.behind, 80), rider: plain(d.rider, 40), oa: d.oa === true, ...(d.far === true ? {far: true} : {}), ...(d.cut === true ? {cut: true} : {}), ...(d.bane === true ? {bane: true} : {}), ...(d.sear === true ? {sear: true} : {}), dice: /^\d{1,2}d\d{1,3}([+-]\d{1,3})?$/.test(d.dice) ? d.dice : ''}]};
    }
    case 'g/reshold': return isDM && x && !x.st ? {...g, res: list.map(y => y === x ? {...x, st: 'hold'} : y)} : g;
    case 'g/resend': {   // a heal goes back to the caster's device with what the DM made of it
      if (!x || x.kind !== 'heal' || x.st === 'sent' || !(isDM || (a === x.a && d.n === x.n && !d.text && h.open(g, x.id))) || !amount(d.n)) return g;
      const text = plain(d.text, 300).trim(); return {...g, res: list.map(y => y === x ? {...x, st: 'sent', to: d.n, ...(text ? {text} : {})} : y)};
    }
    case 'g/resdone': return x && (isDM || (a === x.a && (x.st === 'sent' || h.open(g, x.id)))) ? {...g, res: list.filter(y => y !== x)} : g;   // whoever takes it off the list carries it out, so it lands once
    default: return undefined;
  }
}
