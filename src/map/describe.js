/* What is on a square, in words (PD-415, owner 2026-12-21). Pure. `o` holds what this person may know: map = the map they see (the DM's own, or the public one), and for the DM only: unrevealed, secret, staged and featNotes.
   Players get nothing here that the board does not already send them. Returns {title, lines: [string]}, or null off the map. */
import { kindAt } from './grid.js';
import { isPost, lanternsOn } from './lamppost.js';

const KIND = {
  o: ['Floor'], d: ['Rough ground', 'Difficult terrain: costs double to cross.'], w: ['Water', 'Difficult terrain: costs double to cross.'], s: ['Wall', 'Blocks movement and sight.'],
  D: ['Closed door', 'Blocks movement and sight until it is opened.'], L: ['Locked door', 'Has to be unlocked first.'], O: ['Open door'], h: ['Half cover', '+2 AC for whoever stands here.'], t: ['Three-quarters cover', '+5 AC for whoever stands here.'], H: ['Solid half cover', 'Nobody can walk through it. +2 AC for whoever is behind it.'], T: ['Solid three-quarters cover', 'Nobody can walk through it. +5 AC for whoever is behind it.'], u: ['Unexplored', 'Nobody has seen this square yet.'],
};
const SIZES = {2: 'Large', 3: 'Huge', 4: 'Gargantuan'};
const on = (p, x, y) => x >= p.x && x < p.x + (p.sz || 1) && y >= p.y && y < p.y + (p.sz || 1);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/** MD-291: a thing in the room nobody has looked over yet: its words are for the plaque. People, animals and whoever sells something say at once what they are. */
const unseen = f => !(f.who || f.beast || f.trade || f.cp) && (!!f.ask || !(f.told || Object.keys(f.by || {}).length));
/** `o.unread`: a mouse only passes over, so a thing nobody has looked over yet says nothing, and its square neither unless there is something else on it. */
export function describeCell(o, x, y) {
  const {map, tokens = [], loot = [], areas = [], feats = [], featNotes = []} = o; if (!map || x < 0 || y < 0 || x >= map.w || y >= map.h) return null;
  const id = x + ',' + y, k = kindAt(map, x, y), post = isPost(k, x, y, (i, j) => i < 0 || j < 0 || i >= map.w || j >= map.h ? undefined : kindAt(map, i, j), (map.mood || {}).kit), [name, rule] = post ? ['Lamppost', `${lanternsOn(map).length ? 'Its lantern is lit.' : 'Its lantern is out until evening.'} Half cover: ${KIND.h[1]}`] : KIND[k] || ['Square'], lines = [];
  if (rule) lines.push(rule); const bare = lines.length; let quiet = false;
  if ((o.secret || []).includes(id)) lines.push('Secret door: players see a wall.');
  if ((o.unrevealed || []).includes(id)) lines.push('Hidden from players.');
  for (const [key, p] of tokens) if (on(p, x, y)) lines.push(tokenLine(o, key, p));
  for (const [key, p] of o.staged || []) if (on(p, x, y)) lines.push(`${tokenLine(o, key, p)} Hidden from players.`);
  for (const f of featNotes) if (f.x === x && f.y === y) { if (!feats.some(p => p.id === f.id)) lines.push(`${cap(f.name)}: ${f.text} The party has not seen it.`); if (f.hides && !f.told) lines.push(`Only you know (DC ${f.dc}): ${f.wants ? `wants ${f.wants}. Knows: ` : ''}${f.hides.text}${f.hides.loot ? ` It holds ${f.hides.loot}.` : f.hides.door ? ' It points to the secret door.' : ''}`); }
  if (k !== 'u') {
    for (const f of feats) if (f.x === x && f.y === y) if (o.unread && unseen(f)) quiet = true; else lines.push(`${cap(f.name)}: ${f.text}${f.told ? ' ' + f.told : ''}`);
    for (const l of loot) if (l.x === x && l.y === y) lines.push(l.kind === 'npc' ? `${cap(l.label || 'a captive')}: ${l.about ? l.about + ' ' : ''}Stand next to them to Examine or Free.` : `${cap(l.label || 'a reward')}: stand next to it to ${l.chest ? 'open' : 'take'} it.`);
    for (const a of o.ground || []) if (a.cells.some(([i, j]) => i === x && j === y)) lines.push(`Under ${a.word}: each foot costs 2.${a.catches ? ' Whoever walks in or begins a turn here must save, or is stuck.' : ''}`);
    for (const a of areas) if (a.cells.some(([i, j]) => i === x && j === y)) lines.push(`In the area of ${a.name || 'a spell'}${a.save ? ` (${a.dc ? `DC ${a.dc} ` : ''}${a.save.toUpperCase()} save)` : ''}.`);
  }
  if (quiet && lines.length === bare) return null;
  return {title: `${name} · ${x},${y}`, lines};
}
function tokenLine(o, key, p) {
  const t = (o.info && o.info(key)) || {}, bits = [t.what, SIZES[p.sz], t.hp, t.state, ...(t.conds || [])].filter(Boolean);
  return `${t.name || key.slice(2)}${bits.length ? ': ' + bits.join(', ') : ''}.`;
}
