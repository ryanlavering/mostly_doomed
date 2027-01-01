/* MD-263: the account of a game, made from its record (chronicle.js): which rows are told at which depth, and what a fight comes to in one line. Pure. Docs: docs/design/chronicle.md. */
export const DEPTHS = [['story', 'Story'], ['scenes', 'Scenes'], ['turns', 'Turns'], ['detail', 'Detail']];
export const FILTERS = [['', 'Everything'], ['story', 'The story'], ['fights', 'Fights'], ['finds', 'Finds and rewards'], ['people', 'People met']];
const hero = k => !!k && k[0] === 'c';
/** MD-268: what happened to a hero for good: 'dead', 'left' (behind, and so dead), 'life' (brought back), or ''. Down, dying, stable and awake again are not. */
export function fateOf(e) {
  if (e.k === 'down' && hero(e.t)) return /\bleft behind$/.test(e.w || '') ? 'left' : /\b(dead|killed outright)$/.test(e.w || '') ? 'dead' : '';
  if (e.k === 'dsave' && hero(e.a)) return e.w === 'dead' ? 'dead' : '';
  return e.k === 'up' && hero(e.t) && /\bback to life$/.test(e.w || '') ? 'life' : '';
}
/** The same in words for the shortest account. */
export const fateWords = (fate, name) => `${name} ${{ dead: 'is dead', left: 'was left behind for dead', life: 'is brought back to life' }[fate]}.`;
/** Of the log, only this is told in the shortest account: a hero's death or return, somebody new, a choice of the campaign. (A new level has a row of its own.) */
const milestone = e => !!fateOf(e) || e.k === 'join' && hero(e.a) || e.k === 'vote' && !e.a && /^The party decides\b/.test(e.w || '');
/** From which depth on (1 to 4) a row is told. */
export function depthOf(r) {
  if (r.k === 'place' || r.k === 'story') return 1; if (r.k !== 'event') return r.k === 'walk' ? 4 : 9;
  const { e } = r;
  if (e.gone) return 3;
  if (milestone(e)) return 1;
  if (['move', 'turn', 'story'].includes(e.k)) return 4;   // a line about the story: its own row says it
  return ['rest', 'xp', 'loot', 'vote'].includes(e.k) || (e.k === 'talk' || e.k === 'check') && e.say && e.say.t ? 2 : 3;
}
/** Does a row belong to what is asked for? `want`: '' all, one of FILTERS, or the key of a hero. */
export function fits(r, want) {
  if (!want) return true; const e = r.e || {};
  if (want === 'story') return r.k === 'story' || e.k === 'vote'; if (want === 'fights') return !!r.f; if (want === 'finds') return ['loot', 'xp'].includes(e.k); if (want === 'people') return !!(e.say && e.say.by) || r.k === 'story' && !!r.from;
  return e.a === want || e.t === want || !!r.w && r.w.key === want;
}
/** A fight in short: {f, i (its first row), rounds, foes: [[kind, how many]], felled, lost: [keys of heroes who went down], over}. `rows`: everything of that fight. */
export function fightOf(rows) {
  const foes = new Set(), felled = new Set(), lost = new Set(); let rounds = 0;
  for (const r of rows) {
    rounds = Math.max(rounds, r.r || 0); if (r.k === 'frame') { for (const k of Object.keys(r.pos)) if (k[0] === 'm') foes.add(k); }
    const e = r.e; if (!e || e.gone) continue; for (const k of [e.a, e.t]) if (k && k[0] === 'm') foes.add(k); if (e.k === 'down' && e.t) (e.t[0] === 'm' ? felled : hero(e.t) ? lost : new Set()).add(e.t);
  }
  const by = new Map(); for (const k of foes) { const n = k.slice(2).replace(/ \d+$/, ''); by.set(n, (by.get(n) || 0) + 1); }
  return { f: rows[0].f, i: rows[0].i, rounds, foes: [...by], felled: felled.size, all: foes.size, lost: [...lost] };
}
const plural = (n, w) => n === 1 ? `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}` : `${n} × ${w}`;
/** What it comes to, in words. `name(key)` gives a hero's name. */
export function fightWords(x, name) {
  const who = x.foes.map(([w, n]) => plural(n, w)), list = who.length > 1 ? `${who.slice(0, -1).join(', ')} and ${who.at(-1)}` : who[0] || 'an enemy nobody saw', fell = x.lost.map(name);
  return { head: `Fight against ${list}`, tail: [`${x.rounds} round${x.rounds === 1 ? '' : 's'}`, x.all ? x.felled >= x.all ? x.all > 1 ? 'all of them fell' : 'it fell' : `${x.felled} of ${x.all} fell` : '', fell.length ? `${fell.length > 1 ? `${fell.slice(0, -1).join(', ')} and ${fell.at(-1)}` : fell[0]} went down` : ''].filter(Boolean).join(', ') };
}
/** The account at `depth` (1 to 4) for `want`: {items, out}; `out` = rows this depth has that the filter leaves out.
    An item is {t: 'place', row, again}, {t: 'fight', fight, rows: its lines, closed: they are not told by themselves}, {t: 'row', row}. A place with nothing in it is told only when nothing is filtered. */
export function tellAll(rows, depth, want = '') {
  const items = [], been = new Set(); let out = 0, head = null;
  const put = x => { if (head) { items.push(head); head = null; } items.push(x); };
  const fights = new Map(); for (const r of rows) if (r.f) { const l = fights.get(r.f) || []; if (!l.length) fights.set(r.f, l); l.push(r); }
  const told = new Set();
  for (const r of rows) {
    if (r.k === 'place') { const x = { t: 'place', row: r, again: been.has(r.p || r.name) }; been.add(r.p || r.name); if (want) head = x; else items.push(x); continue; }
    if (r.f && depth > 1 && !told.has(r.f)) {
      told.add(r.f); const all = fights.get(r.f), lines = all.filter(x => x.k === 'event' && depthOf(x) <= 3), mine = lines.filter(x => fits(x, want));
      if (!want || want === 'fights' || mine.length && want[1] === ':') put({ t: 'fight', fight: fightOf(all), rows: want[1] === ':' ? mine : lines, closed: depth === 2 });
    }
    const d = depthOf(r); if (d > depth || r.f && depth === 2 && d > 1) continue;
    if (!fits(r, want)) { out++; continue; } put({ t: 'row', row: r });
  }
  return { items, out };
}
/** The row a line of the log leads to (or '#12', the row with that number): its own, or, when it only said that there is something new of the story, that. */
export function rowFor(rows, id) { if (id && id[0] === '#') return rows.find(x => x.i === Number(id.slice(1))); const n = rows.findIndex(x => x.e && x.e.id === id), r = rows[n]; if (!r || r.e.k !== 'story') return r; return rows.slice(Math.max(0, n - 6), n + 7).filter(x => x.k === 'story').sort((a, b) => Math.abs(a.i - r.i) - Math.abs(b.i - r.i))[0] || r; }
/** The smallest depth at which the line `id` is told. */
export const depthFor = (rows, id) => { const r = rowFor(rows, id); return r ? Math.min(4, r.f ? Math.max(3, depthOf(r)) : depthOf(r)) : 0; };
