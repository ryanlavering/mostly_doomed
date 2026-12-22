// What changed, and what can never be right. Pure, so the machine finds the plain faults and the referee only has to judge rules.
const at = p => p ? `${p.x},${p.y}` : 'off the map';
export function diffState(a, b) {
  const out = []; if (!a || !b) return ['no table'];
  if (a.phase !== b.phase) out.push(`phase ${a.phase} -> ${b.phase}`); if (a.round !== b.round || a.turn !== b.turn) out.push(`round ${a.round ?? '-'} ${a.turn ?? '-'} -> round ${b.round ?? '-'} ${b.turn ?? '-'}`);
  if (JSON.stringify(a.order) !== JSON.stringify(b.order)) out.push(`order: ${b.order.join(', ')}`);
  for (const k of new Set([...Object.keys(a.pos), ...Object.keys(b.pos)])) if (at(a.pos[k]) !== at(b.pos[k])) out.push(`${k} ${at(a.pos[k])} -> ${at(b.pos[k])}`);
  for (const k in b.cards) { const x = a.cards[k] || {}, y = b.cards[k]; if (x.hp !== y.hp) out.push(`${k} HP ${x.hp} -> ${y.hp}`); if (String(x.conds) !== String(y.conds)) out.push(`${k} conditions: ${y.conds.join(', ') || 'none'}`); }
  for (const k of new Set([...Object.keys(a.foes), ...Object.keys(b.foes)])) if (a.foes[k] !== b.foes[k]) out.push(`${k} HP ${a.foes[k] ?? 'new'} -> ${b.foes[k] ?? 'gone'}`);
  for (const k of b.down) if (!a.down.includes(k)) out.push(`${k} is down`); for (const k of a.down) if (!b.down.includes(k)) out.push(`${k} is no longer down`);
  for (const k of new Set([...Object.keys(a.conds), ...Object.keys(b.conds)])) if (a.conds[k] !== b.conds[k]) out.push(`${k} is now ${b.conds[k] || 'free of conditions'}`); if (String(a.loot) !== String(b.loot)) out.push(`on the floor: ${b.loot.join(', ') || 'nothing'}`);
  const fresh = (x, y) => { let i = Math.min(x.length, y.length); while (i > 0 && JSON.stringify(x.slice(-i)) !== JSON.stringify(y.slice(0, i))) i--; return y.slice(i); };
  for (const l of fresh(a.elog, b.elog)) out.push(`event "${l}"`); for (const l of fresh(a.feed, b.feed)) out.push(`roll "${l}"`); return out;
}
const cells = p => { const r = [], z = p.sz || 1; for (let i = 0; i < z; i++) for (let j = 0; j < z; j++) r.push(`${p.x + i},${p.y + j}`); return r; };
/** before, after: {dm, player?} states; phones: {name: {problems}} */
export function checkState(before, after, phones = {}, met = new Set()) {   // met: foes the table has seen at some time; those may stay in the fight list while out of sight (6c6e51d)
  const out = [], s = after.dm; if (!s) return ['the DM\'s table is gone'];
  for (const [n, p] of Object.entries(phones)) for (const t of new Set(p.problems || [])) out.push(`${n}: ${t}`);
  const spot = {}; for (const [k, p] of Object.entries(s.pos)) { if (s.down.includes(k)) continue; for (const c of cells(p)) { if (spot[c]) out.push(`${k} and ${spot[c]} share the square ${c}`); spot[c] = k; } if (p.x < 0 || p.y < 0 || p.x + (p.sz || 1) > s.w || p.y + (p.sz || 1) > s.h) out.push(`${k} is outside the map`); }
  for (const [k, c] of Object.entries(s.cards)) if (c.hp < 0 || c.hp > c.max) out.push(`${k} has ${c.hp} of ${c.max} HP`);
  if (s.phase === 'combat') { if (s.turn && !s.order.includes(s.turn)) out.push(`the turn is with ${s.turn}, who is not in the order`); if (s.turn && s.turn[0] === 'm' && s.down.includes(s.turn)) out.push(`the turn is with ${s.turn}, who is down`); if (new Set(s.order).size !== s.order.length) out.push('someone is in the order twice');
    for (const [k, h] of Object.entries(s.foes)) if (h <= 0 && s.pos['m:' + k] && !s.down.includes('m:' + k)) out.push(`${k} has ${h} HP and still fights`); }
  const hidden = s.staged.filter(k => k[0] === 'm' && !s.pos[k]).map(k => k.slice(2)).filter(m => !met.has('m:' + m)); for (const m of hidden) { if (s.wire.includes(`"${m}"`) || s.wire.includes(`m:${m}`)) out.push(`the shared state names ${m}, who is hidden`); if (after.player && after.player.text.includes(m)) out.push(`the player's screen names ${m}, who is hidden`); }
  if (after.player) for (const k of s.staged) if (after.player.pos[k]) out.push(`the player's phone still has a place for ${k}, who is out of sight`);
  if (after.player) for (const k of ['pos', 'round', 'turn', 'order', 'down', 'cards', 'loot', 'phase']) if (JSON.stringify(s[k]) !== JSON.stringify(after.player[k])) out.push(`the two phones differ in ${k}: ${JSON.stringify(s[k]).slice(0, 120)} / ${JSON.stringify(after.player[k]).slice(0, 120)}`);
  return [...new Set(out)];
}
