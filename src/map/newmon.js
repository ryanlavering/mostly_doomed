// A monster the DM improvises: straight from the packs onto the map, without a trip to the tracker (PD-348.33). Pure helpers.
const crNum = cr => { const [a, b] = String(cr ?? 0).split('/').map(Number); return b ? a / b : a || 0; };
/** The pool as [[cr, [names…]]…], weakest first, names in order, each name once. */
export function byDanger(pool) {
  const groups = new Map(), had = new Set();
  for (const m of pool || []) { if (!m || !m.name || had.has(m.name)) continue; had.add(m.name); const cr = String(m.cr ?? 0); if (!groups.has(cr)) groups.set(cr, []); groups.get(cr).push(m.name); }
  return [...groups].sort((a, b) => crNum(a[0]) - crNum(b[0])).map(([cr, names]) => [cr, names.sort((a, b) => a.localeCompare(b))]);
}
/** "Goblin 3" when 1 and 2 are in use: a name is a token's identity, so it is never given twice. */
export function nextName(base, used) { const u = new Set(used); let n = 1; while (u.has(`${base} ${n}`)) n++; return `${base} ${n}`; }
/** Every monster name in use: tracker rows, tokens, hidden tokens, and who fell in this fight. */
export const namesInUse = (g, rows, staged) => [...(rows || []).map(r => r.name), ...[...Object.keys((g && g.pos) || {}), ...Object.keys(staged || {}), ...Object.keys((g && g.enc && g.enc.down) || {}), ...((g && g.enc && g.enc.order) || [])].filter(k => k[0] === 'm').map(k => k.slice(2))];
/** The tracker row of a monster record. */
export const rowOf = (m, name) => ({ name, total: 0, kind: 'npc', ac: m.ac, hp: { cur: m.hp, max: m.hp } });
