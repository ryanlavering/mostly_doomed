// A name for a copy of something of one's own that nothing else has (monsters.js, map/ownstories.js). `most`: how much of the old name is kept.
/** `name`, or "name copy", "name copy (2)", ... that nobody else has. */
export function freeName(name, taken, most = 30) {
  const used = new Set(taken.map(x => x.toLowerCase())), base = name.replace(/ copy( \(\d+\))?$/, '').slice(0, most);
  for (let n = 1; ; n++) { const t = n === 1 ? `${base} copy` : `${base} copy (${n})`; if (!used.has(t.toLowerCase())) return t; }
}
