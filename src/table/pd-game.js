/* v5.1 game module for game_table (seam: {id, init, reduce(g, op, ctx), onLeave}). Design: docs/design/v5.1-table.md.
   Everything here is public to every member: private data never becomes an op (see project.js). */
export const FEED_MAX = 200, IMG_MAX = 12000;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const TOKEN_KINDS = ['disc', 'standee'];
const cleanToken = t => {
  if (!isObj(t)) return null;
  const o = {kind: TOKEN_KINDS.includes(t.kind) ? t.kind : 'disc', color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#888888', initial: String(t.initial || '').slice(0, 3)};
  if (typeof t.img === 'string' && t.img.startsWith('data:image/') && t.img.length <= IMG_MAX) o.img = t.img;
  return o;
};
export const game = {
  id: 'pretty-dice',
  init: () => ({dm: null, cards: {}, proj: null, projV: 0, feed: [], tokens: {}, reqs: [], claims: [], released: {}}),

  reduce(g, op, ctx) {
    const d = isObj(op.d) ? op.d : {}, a = op.a;
    const dm = g.dm || ctx.host;
    switch (op.k) {
      case 'g/dm':   // the DM (default: the host) hands the role to an active member
        return a === dm && ctx.isActive(d.to) ? {...g, dm: d.to} : g;
      case 'g/card': {   // own public card only
        if (!isObj(d.card)) return g;
        const cid = d.card.cid;   // a character belongs to the first member to publish it; a second claimant is ignored until the holder leaves (JC-11: the DM confirms a takeover with g/claim)
        if (cid && Object.entries(g.cards).some(([u, c]) => u !== a && !c.away && c.card.cid === cid)) return g;
        if (cid && g.released[cid] && g.released[cid] !== a) return g;   // released by the DM to a named claimant only
        const released = cid && g.released[cid] === a ? Object.fromEntries(Object.entries(g.released).filter(([k]) => k !== cid)) : g.released;
        const cur = g.cards[a];   // last write wins by fold order (no client version: a cleared storage must not freeze the card)
        return {...g, released, claims: cid ? g.claims.filter(c => !(c.a === a && c.cid === cid)) : g.claims, cards: {...g.cards, [a]: {card: d.card, away: false, token: cur && cur.token}}};
      }
      case 'g/roll': {
        const r = d.roll;
        const faces = r && r.faces === undefined ? [] : r && r.faces;   // faces are optional (the roll log keeps a text detail)
        if (!isObj(r) || !Array.isArray(faces) || !faces.every(Number.isInteger) || r.secret || !(Number.isFinite(r.total) || (typeof r.total === 'string' && r.total.length <= 40))) return g;
        const id = a + ':' + op.s;
        if (g.feed.some(e => e.id === id)) return g;
        return {...g, feed: [...g.feed, {id, a, label: String(r.label || '').slice(0, 60), notation: String(r.notation || '').slice(0, 40), faces: faces.slice(0, 40), total: typeof r.total === 'string' ? r.total : r.total, detail: String(r.detail || '').slice(0, 120), notes: (r.notes || []).slice(0, 6).map(n => String(n).slice(0, 80)), at: Number.isFinite(d.at) ? d.at : 0}].slice(-FEED_MAX)};
      }
      case 'g/proj': {   // tracker projection: the DM only
        if (a !== dm || !isObj(d.proj) || !Array.isArray(d.proj.rows)) return g;
        return {...g, proj: d.proj, projV: g.projV + 1};
      }
      case 'g/token': {   // a player sets own token; the DM sets monster tokens (key "m:<name>")
        const t = cleanToken(d.token), key = String(d.key || '');
        if (!t) return g;
        if (key.startsWith('m:')) return a === dm ? {...g, tokens: {...g.tokens, [key.slice(0, 40)]: t}} : g;
        if (!g.cards[a]) return g;
        return {...g, cards: {...g.cards, [a]: {...g.cards[a], token: t}}};
      }
      case 'g/req': {   // player request to the DM; applied only if the DM accepts (separate DM-local step)
        const text = String(d.text || '').slice(0, 120);
        return text ? {...g, reqs: [...g.reqs, {id: a + ':' + op.s, a, text}].slice(-50)} : g;
      }
      case 'g/claim': {   // ask the DM for a character another online device holds (JC-111)
        const cid = String(d.cid || '').slice(0, 40);
        const holder = Object.keys(g.cards).find(u => u !== a && !g.cards[u].away && g.cards[u].card.cid === cid);
        if (!cid || !holder || g.claims.some(c => c.a === a && c.cid === cid)) return g;
        return {...g, claims: [...g.claims, {id: a + ':' + op.s, a, cid, holder}].slice(-20)};
      }
      case 'g/claimdone': {   // the DM grants (frees the character for that claimant) or denies
        const c = a === dm && g.claims.find(x => x.id === d.id);
        if (!c) return g;
        const claims = g.claims.filter(x => x.id !== d.id);
        if (!d.ok || !g.cards[c.holder] || g.cards[c.holder].card.cid !== c.cid) return {...g, claims};
        return {...g, claims, released: {...g.released, [c.cid]: c.a}, cards: {...g.cards, [c.holder]: {...g.cards[c.holder], away: true}}};
      }
      case 'g/reqdone':
        return a === dm ? {...g, reqs: g.reqs.filter(r => r.id !== d.id)} : g;
      default: return g;
    }
  },

  onLeave(g, uid, ctx) {
    const cards = g.cards[uid] ? {...g.cards, [uid]: {...g.cards[uid], away: true}} : g.cards;
    const dm = g.dm === uid ? null : g.dm;   // falls back to the host
    return {...g, cards, dm};
  }
};
