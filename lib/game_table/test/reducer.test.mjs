import assert from 'node:assert'
import {reduce} from '../src/reducer.js'
import {game} from '../src/game-highest-die.js'
let seq = {}, l = 0
const op = (a, k, d = {}) => ({a, s: (seq[a] = (seq[a] || 0) + 1), l: ++l, k, d})
const ops = [op('A', 'create', {title: 'T', name: 'A'}), op('B', 'join', {name: 'B'}), op('C', 'join', {name: 'C'})]
let st = reduce(ops, game)
assert.deepEqual(st.order, ['A', 'B', 'C']); assert.equal(st.host, 'A')
ops.push(op('B', 'close')); assert.equal(reduce(ops, game).closed, false, 'non-host cannot close')
ops.push(op('A', 'g/start', {players: ['A', 'B', 'C']}))
ops.push(op('A', 'g/roll', {v: 4}), op('B', 'g/roll', {v: 4}), op('C', 'g/roll', {v: 2}))
st = reduce(ops, game)
assert.deepEqual(st.game.round.contenders, ['A', 'B']); assert.equal(st.game.round.sub, 1, 'tie goes to roll-off')
ops.push(op('A', 'g/roll', {v: 6}), op('B', 'g/roll', {v: 1}))
st = reduce(ops, game); assert.equal(st.game.round.winner, 'A'); assert.equal(st.game.results.length, 1)
// order independence: shuffled input gives the same state
assert.deepEqual(reduce([...ops].reverse(), game), st)
// host leaves -> next member; leaver mid-round resolves it
ops.push(op('A', 'g/start', {players: ['A', 'B', 'C']}), op('B', 'g/roll', {v: 3}), op('C', 'g/roll', {v: 5}), op('A', 'leave'))
st = reduce(ops, game); assert.equal(st.host, 'B'); assert.equal(st.game.round.winner, 'C')
ops.push(op('B', 'handoff', {to: 'C'}), op('C', 'close')); st = reduce(ops, game)
assert.equal(st.host, 'C'); assert.equal(st.closed, true)
console.log('reducer ok')
