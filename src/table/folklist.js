/* MD-252: the people the party knows, for everybody. Pure. g.folk = [{id, name, look, at: where they were last met, t: what they said there, n: how often, dead?}], by g/folk from the DM's device; it is not there until somebody has been met. Only what the party has seen and heard; what somebody thinks of them or is still to say stays with the DM (cast.js). */
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', ID = /^[a-z0-9-]{1,16}$/;
export const FOLK_MOST = 40;
export const folkOf = g => g.folk || [];
/** g/folk {id, name, look?, at?, t?} met, or met again | {id, dead: true} | {clear: true}. */
export function reduceFolk(g, op, { dm }) {
  switch (op.k) { case 'g/folk': break; default: return undefined; }
  const d = isObj(op.d) ? op.d : {}, l = folkOf(g); if (op.a !== dm) return g; if (d.clear === true) { const { folk: _f, ...rest } = g; return g.folk ? rest : g; }
  const was = l.find(x => x.id === d.id); if (d.dead === true) return was && !was.dead ? { ...g, folk: l.map(x => x === was ? { ...x, dead: true } : x) } : g;
  const p = { id: d.id, name: str(d.name, 40), look: str(d.look, 140) || (was || {}).look || '', at: str(d.at, 40), t: str(d.t, 200), n: ((was || {}).n || 0) + 1 }; if (!ID.test(d.id) || !p.name) return g;
  return { ...g, folk: [...l.filter(x => x !== was), p].slice(-FOLK_MOST) };
}
