/* MD-23 (docs/design/first-table.md): "To start you need", for the DM of a game with friends, and what a player waits for. Pure: worked out from the table, nothing is ticked by hand and nothing is an op. */
import { handEntry } from './hand.js';

/** The first scene has been started: an encounter runs, or something is left of one (the clock a rolled scene starts, a fight fought, XP owed). A map built by hand is not a scene yet. */
export const started = g => !!(g.enc || g.clock || g.fights || g.award);

const names = l => l.filter(Boolean).join(', ');
/** The card's state, or null when there is no card. `members`: view().members; `canRoll`: this device can roll a scene. */
export function toStart({ g, members = [], isDM = false, solo = false, canRoll = false }) {
  if (!g || !isDM || solo || started(g)) return null;
  const others = members.filter(m => !m.me).map(m => m.name), party = Object.values(g.cards || {}).filter(c => !c.away).map(c => c.card.name);
  const rows = [
    { id: 'table', title: 'A table', text: 'It is open.', ok: true },
    { id: 'dm', title: 'A DM', text: 'You', ok: true },
    { id: 'players', title: 'Players', text: names(others) || names(party) || 'Nobody yet', ok: !!(others.length || party.length), act: others.length ? null : { id: 'invite', label: 'Invite' } },
    { id: 'map', title: 'A map', text: g.map ? g.map.label || 'Ready' : 'Optional, but it helps', ok: !!g.map, act: !g.map && canRoll ? { id: 'roll', label: 'Roll a scene' } : null },
  ];
  const need = rows.slice(0, 3), done = need.filter(r => r.ok).length, first = rows.find(r => !r.ok);   // the map never holds anything up: it is not counted
  const ready = done === need.length, stands = Object.keys(g.pos || {}).some(k => k[0] === 'c');   // on a map the start waits for a character standing there
  return { rows, done, of: need.length, ready, say: !ready ? '' : !party.length ? 'Now the players pick their characters.' : g.map && !stands ? 'Now put the characters on the map.' : 'That is all. You can start.', next: first ? first.id : '' };
}

/** What a player sees in place of an empty map before the first scene, or null. */
export function playerWaits({ g, me, isDM = false }) {
  if (!g || isDM || g.map || started(g)) return null;
  if (g.own) return handEntry(g, me) ? { id: 'scene', text: 'Waiting for the next scene.' } : null;   // MD-129: nobody is waited for at a table that runs itself
  return handEntry(g, me) ? { id: 'scene', text: 'Waiting for the DM to set the scene.' } : { id: 'character', text: 'You need a character. Pick one, then wait for the DM to set the scene.' };
}
