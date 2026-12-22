/* PD-361: the DM's "Offer a rest" control, the table's status card, and the device-side tick for characters held without a person. Design: src/table/rest.js. */

/** Take a rest on this device's own character, after the reducer accepted the answer (so a second tap or a stale prompt applies nothing). */
export function takeRest(t, pd, rid, cid, kind) {
  if (!t.submit('g/restans', { id: rid, cid, ok: true })) return false;
  try { pd.charOps.rest(cid, kind); pd.save(); } catch {}
  return true;
}
const inFight = g => !!(g.enc && g.enc.phase !== 'free');

/** DM only: the Long / Short buttons. Not available in a fight. */
export function renderRestOffer({ table: t, g, isDM, $ }) {
  if (!isDM || !Object.values(g.cards || {}).some(c => !c.away && c.card && c.card.cid)) return null;
  const off = inFight(g), btn = (kind, label) => $('button', Object.assign({ class: 'small', onclick: () => t.submit('g/rest', { kind }) }, off ? { disabled: '' } : {}), label);
  return $('div', { class: 'card', 'data-key': 'restoffer' }, $('h2', {}, 'Offer a rest'),
    $('div', { class: 'row' }, btn('long', 'Long'), btn('short', 'Short')), off ? $('p', { class: 'muted' }, 'Not during a fight.') : null);
}

/** Everyone: who has rested, who said not now, who has not answered. The DM closes it. */
export function renderRest({ table: t, g, isDM, $ }) {
  const r = g.rest; if (!r) return null;
  const word = { ask: 'waiting', taken: 'rested', declined: 'not now' };
  return $('div', { class: 'card', 'data-key': 'rest' }, $('div', { class: 'between' }, $('h2', {}, `${r.kind === 'long' ? 'Long' : 'Short'} rest offered`), $('span', { class: 'badge' }, `${r.rows.filter(x => x.st === 'taken').length} of ${r.rows.length} rested`)),
    ...r.rows.map(x => $('div', { class: 'prow', 'data-rest-row': x.cid }, $('div', { class: 'nm' }, x.name), $('span', { class: 'st' }, word[x.st] || x.st))),
    isDM ? $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => t.submit('g/rest', { stop: true }) }, 'Close')) : null);
}

/** Seats on the DM device and bot-played characters on their own device rest at once. */
export function tickRest(t, g, me, isDM, pd) {
  const r = g.rest; if (!r || !pd || !pd.charOps || typeof pd.charOps.list !== 'function') return;
  const mine = new Set(pd.charOps.list().map(c => c.id));
  for (const row of r.rows) {
    if (row.st !== 'ask' || !mine.has(row.cid)) continue;
    const en = Object.values(g.cards).find(c => !c.away && c.card.cid === row.cid);
    if (en && ((en.seat && isDM) || (en.bot && g.cards[me] === en))) takeRest(t, pd, r.id, row.cid, r.kind);
  }
}
