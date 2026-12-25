// Pure: the shared table state is a fold over the sorted op log, so every device that has the same ops has the same state.
// Op: {a: author userId, s: per-author seq, l: lamport, k: kind, d: data}. Invalid ops (wrong author for the role, closed table...) are ignored.
export const opKey = op => op.a + ':' + op.s
export const opOrder = (x, y) => x.l - y.l || (x.a < y.a ? -1 : x.a > y.a ? 1 : 0) || x.s - y.s

// `from` goes on from a state (it is not changed): folding only the ops that sort after it gives what a fold of all of them gives.
export function reduce(ops, game, from) {
  const st = from ? {...from, members: {...from.members}} : {created: false, title: '', members: {}, order: [], host: null, closed: false, game: game.init()}
  const active = u => !!st.members[u]?.active
  const ctx = {isActive: active, get host() { return st.host }, get order() { return st.order }, l: 0}
  for (const op of [...ops].sort(opOrder)) {
    const a = op.a, d = op.d || {}
    ctx.l = op.l
    if (op.k === 'create') {
      if (st.created) continue
      st.created = true; st.title = String(d.title || 'Table').slice(0, 60)
      st.members[a] = {name: clean(d.name), active: true}; st.order = [a]; st.host = a
      continue
    }
    if (!st.created) continue
    if (op.k === 'join') {
      if (st.closed || active(a)) continue
      st.members[a] = {name: clean(d.name), active: true, by: d.by || null}
      st.order = [...st.order.filter(u => u !== a), a]
    } else if (op.k === 'leave') {
      if (!active(a)) continue
      st.members[a] = {...st.members[a], active: false}; st.order = st.order.filter(u => u !== a)
      if (st.host === a) st.host = st.order[0] || null
      if (game.onLeave) st.game = game.onLeave(st.game, a, ctx)
      if (!st.order.length) st.closed = true
    } else if (op.k === 'handoff') {
      if (!st.closed && a === st.host && active(d.to)) st.host = d.to
    } else if (op.k === 'close') {
      if (a === st.host) st.closed = true
    } else if (op.k.startsWith('g/')) {
      if (!st.closed && active(a)) { try { st.game = game.reduce(st.game, op, ctx) } catch (e) { console.error('game reduce skipped op', op.k, e) } }
    }
  }
  return st
}

const clean = n => String(n || 'Player').slice(0, 24)
