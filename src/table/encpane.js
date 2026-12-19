/* PD-342 E3: the Encounter card for the table drawer: start, free-movement queue, initiative, turns, end. Pure view over g.enc (see encounter.js). */
import { combatants } from './encounter.js';

const nameOf = (g, k) => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
const mineKey = (g, me, k) => k[0] === 'c' && g.cards[me] && g.cards[me].card.cid === k.slice(2);
const d20 = () => 1 + Math.floor(Math.random() * 20);

/** The initiative rolls the DM's device submits: d20 plus the card's init (players) or the monster's Dex modifier, ties left in roll order. */
export function rollInitiative(g, monsterMod = () => 0) {
  return combatants(g).map(k => {
    const c = k[0] === 'c' ? Object.values(g.cards).find(x => x.card.cid === k.slice(2)) : null;
    const mod = c ? Number(c.card.init) || 0 : monsterMod(k.slice(2));
    return { key: k, total: d20() + mod };
  });
}

export function renderEnc({ table: t, g, me, isDM, $ }) {
  const e = g.enc;
  if (!g.map) return null;
  if (!e) return isDM ? $('div', { class: 'card', 'data-key': 'enc' }, $('h2', {}, 'Encounter'), $('p', { class: 'muted' }, 'Sends the map to players and opens free movement. A visible monster starts initiative.'),
    $('button', { onclick: () => t.submit('g/enc', {}) }, 'Start encounter')) : null;
  const who = k => nameOf(g, k);
  const kids = [$('div', { class: 'between' }, $('h2', {}, e.phase === 'combat' ? `Round ${e.round}` : 'Encounter'), $('span', { class: 'badge' }, e.phase === 'free' ? 'free movement' : e.phase === 'rolling' ? 'rolling initiative' : 'combat'))];
  if (e.phase === 'free') {
    kids.push($('p', { class: 'muted' }, e.queue.length ? 'Queued moves, oldest first:' : 'Move your token on the board; the DM releases each move in turn.'));
    for (const q of e.queue) kids.push($('div', { class: 'prow' }, $('div', { class: 'nm' }, `${who(q.key)} to ${q.path[q.path.length - 1].x},${q.path[q.path.length - 1].y}`),
      isDM || q.a === me ? $('button', { class: 'small', onclick: () => t.submit('g/unqueue', { id: q.id }) }, 'Retract') : null));
    if (isDM) kids.push($('div', { class: 'row' }, $('button', { disabled: e.queue.length ? null : '', onclick: () => t.submit('g/qgo', {}) }, 'Next move'), $('button', { class: 'small', onclick: () => t.submit('g/enc', { stop: true }) }, 'End encounter')));
  } else if (e.phase === 'rolling') {
    kids.push($('p', { class: 'muted' }, isDM ? 'Rolling initiative for the party and the monsters in view…' : 'The DM is rolling initiative.'));
    if (isDM) kids.push($('button', { onclick: () => t.submit('g/init', { rolls: rollInitiative(g) }) }, 'Roll initiative'));
  } else {
    const act = e.order[e.turn], mine = isDM || mineKey(g, me, act), u = e.acts[act] || {};
    for (const k of e.order) kids.push($('div', { class: 'prow' + (k === act ? ' act' : '') + (e.down[k] ? ' away' : '') }, $('div', { class: 'nm' }, who(k)), $('span', { class: 'st' }, String(e.init[k])),
      isDM && !e.down[k] ? $('button', { class: 'small', onclick: () => t.submit('g/down', { key: k }) }, k[0] === 'm' ? 'Down / fled' : 'Down') : null));
    if (mine) kids.push($('div', { class: 'row' }, $('button', { class: 'small', disabled: u.action ? '' : null, onclick: () => t.submit('g/eact', { key: act, act: 'action' }) }, u.action ? 'Action used' : 'Use action'),
      $('button', { class: 'small', disabled: u.bonus ? '' : null, onclick: () => t.submit('g/eact', { key: act, act: 'bonus' }) }, u.bonus ? 'Bonus used' : 'Use bonus action'), $('button', { onclick: () => t.submit('g/endturn', {}) }, 'End turn')));
    else kids.push($('p', { class: 'muted' }, `${who(act)} is up.`));
    if (isDM) kids.push($('button', { class: 'small', onclick: () => t.submit('g/enc', { stop: true }) }, 'End encounter'));
  }
  if (isDM) kids.push($('button', { class: 'small', onclick: () => t.submit('g/leave', {}) }, 'Leave this map'));
  return $('div', { class: 'card', 'data-key': 'enc' }, ...kids);
}
