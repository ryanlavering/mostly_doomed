// Stand-in game: everyone rolls one d6, highest wins, ties roll off. A game is {id, init(), reduce(g, op, ctx), onLeave(g, uid, ctx)}.
// The table core only routes ops whose kind starts with "g/" here; swap this module to put another game (pretty_dice) on the table.
export const game = {
  id: 'highest-die',
  init: () => ({round: null, results: [], count: 0}),

  reduce(g, op, ctx) {
    const r = g.round
    const open = r && !r.done
    if (op.k === 'g/start') {
      if (open) return g
      const players = [...new Set(op.d.players || [])].filter(ctx.isActive)
      if (players.length < 2) return g
      return {...g, count: g.count + 1, round: {n: g.count + 1, contenders: players, sub: 0, rolls: {}, history: [], done: false, winner: null}}
    }
    if (!open) return g
    if (op.k === 'g/roll') {
      const v = op.d.v
      if (!r.contenders.includes(op.a) || r.rolls[op.a] !== undefined || !Number.isInteger(v) || v < 1 || v > 6) return g
      return settle({...g, round: {...r, rolls: {...r.rolls, [op.a]: v}}})
    }
    if (op.k === 'g/skip') {
      const who = op.d.who
      if (!r.contenders.includes(who) || r.rolls[who] !== undefined) return g
      return settle({...g, round: {...r, contenders: r.contenders.filter(u => u !== who)}})
    }
    return g
  },

  onLeave(g, uid) {
    const r = g.round
    if (!r || r.done || !r.contenders.includes(uid)) return g
    const rolls = {...r.rolls}; delete rolls[uid]
    return settle({...g, round: {...r, contenders: r.contenders.filter(u => u !== uid), rolls}})
  }
}

function settle(g) {
  const r = g.round
  if (!r.contenders.every(u => r.rolls[u] !== undefined)) return g
  if (!r.contenders.length) return finish(g, null)
  const max = Math.max(...r.contenders.map(u => r.rolls[u]))
  const tied = r.contenders.filter(u => r.rolls[u] === max)
  const history = [...r.history, r.rolls]
  if (tied.length === 1) return finish({...g, round: {...r, history}}, tied[0])
  return {...g, round: {...r, contenders: tied, sub: r.sub + 1, rolls: {}, history}}
}

function finish(g, winner) {
  const r = {...g.round, done: true, winner}
  return {...g, round: r, results: [{n: r.n, winner, history: r.history}, ...g.results]}
}

// Unbiased d6 from the platform CSPRNG.
export function rollD6() {
  const b = new Uint8Array(1)
  do crypto.getRandomValues(b); while (b[0] >= 252)
  return (b[0] % 6) + 1
}
