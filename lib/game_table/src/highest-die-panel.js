// Game panel for the stand-in game. Reads table.view().game, writes through table.submit().
import {rollD6} from './game-highest-die.js'
const FACE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']

export function renderHighestDie({table, view, $}) {
  const g = view.game, r = g.round
  const name = u => view.members.find(m => m.uid === u)?.name || 'Former player'
  const open = r && !r.done
  const rows = []
  if (r) {
    const subs = [...r.history, ...(open ? [r.rolls] : [])]
    subs.forEach((rolls, i) => {
      const entries = Object.entries(rolls)
      if (!entries.length && !open) return
      rows.push($('div', {class: 'sub'}, $('div', {class: 'muted'}, i === 0 ? 'First roll' : `Roll-off ${i}`),
        $('div', {class: 'dice'}, entries.map(([u, v]) => $('div', {class: 'die' + (r.done && u === r.winner && i === subs.length - 1 ? ' win' : '')}, $('div', {class: 'face'}, FACE[v]), $('div', {class: 'dn'}, name(u) + ' · ' + v))))))
    })
  }
  const mine = open && r.contenders.includes(view.me) && r.rolls[view.me] === undefined
  const waiting = open ? r.contenders.filter(u => r.rolls[u] === undefined) : []
  return $('div', {class: 'card'},
    $('h2', {}, 'Highest die'),
    !r ? $('p', {class: 'muted'}, 'Everyone rolls one die. Highest wins; ties roll off.') : null,
    r && r.done ? $('p', {class: 'winner'}, r.winner ? `${name(r.winner)} wins round ${r.n}` : `Round ${r.n} ended with no winner`) : null,
    open && r.sub > 0 ? $('p', {class: 'muted'}, 'Tie! Only the tied players roll again.') : null,
    ...rows,
    open ? $('p', {class: 'muted'}, waiting.length ? 'Waiting for ' + waiting.map(name).join(', ') : '') : null,
    $('div', {class: 'row'},
      mine ? $('button', {class: 'primary big', onclick: () => table.submit('g/roll', {v: rollD6()})}, 'Roll') : null,
      !open ? $('button', {class: mine ? '' : 'primary', disabled: view.members.length < 2, onclick: () => table.submit('g/start', {players: view.members.filter(m => m.online).map(m => m.uid)})}, r ? 'New round' : 'Start round') : null,
      ...waiting.filter(u => u !== view.me).map(u => $('button', {class: 'small', onclick: () => table.submit('g/skip', {who: u})}, `Skip ${name(u)}`))),
    view.members.length < 2 ? $('p', {class: 'muted'}, 'Add at least one more player to start.') : null,
    g.results.length > 1 ? $('p', {class: 'muted'}, 'Earlier: ' + g.results.slice(1, 6).map(x => x.winner ? name(x.winner) : '—').join(', ')) : null)
}
