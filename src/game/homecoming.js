// MD-258: who is back from somebody else's table, over the menu of the start screen: what comes home, or the dream. Pictures first shown to the owner 2027-01-02.
import { el, button } from './icons.js';
import { formatCopper, purseCopper, cleanPurse } from '../economy.js';

const folded = new Set(), TIMES = ['', 'One fight won there.', 'Two fights won there.', 'Three fights won there.'];
const num = n => n.toLocaleString('en-US');
/** What a line makes of the sheet at home, in small print. */
function small(l, c) {
  if (l.id === 'xp') return `${num(c.xp || 0)} → ${num((c.xp || 0) + l.n)}`;
  if (l.id === 'coins') { const have = purseCopper(cleanPurse(c.purse)); return `${formatCopper(have)} → ${formatCopper(Math.max(0, have + l.cp))}`; }
  if (l.id === 'level' && (c.level || 1) !== l.from) return 'Has levelled up at home already, so only the XP counts.';
  return '';
}
/** What a hero's card says about it, in the list of characters. */
export function stayTags({ at, left = [], news, dream }) {
  return [news ? { text: 'Something to bring home', due: true } : null, dream ? { text: 'Woke from a dream', due: true } : null, at.length > 1 ? { text: `At ${at.length} other tables` } : at.length ? { text: at[0] ? `At ${at[0]}’s table` : 'At another table' } : null, left.length ? { text: left.length > 1 ? `Left with ${left.length} parties` : left[0] ? `With ${left[0]}’s party` : 'With another party' } : null].filter(Boolean);
}
/** `changed()`: after every tap in here, for a list beside it that has to be drawn again. */
export function homecoming({ stays, sheet, changed = null, waiting = false }) {   // `waiting`: also those left with a party somewhere
  const box = el('div', 'homebox'); box.hidden = true; let sig = '', done = null, asked = '';
  const again = () => { sig = ''; sync(); if (changed) changed(); };
  function card(s) {
    const c = el('div', `homecard${s.dream ? ' dream' : ''}`), from = s.table ? `${s.table}’s table` : 'the other table', gold = (w, fn) => button('gold', w, fn); c.dataset.stay = s.id; c.setAttribute('role', 'group');
    const head = w => { c.append(el('h2', '', w)); c.setAttribute('aria-label', w); }, p = (w, cls = '') => c.append(el('p', cls, w)), two = (...x) => { const r = el('div', 'hometwo'); r.append(...x); c.append(r); };
    if (folded.has(s.id)) { c.append(button('', s.dream ? `${s.name} is home` : `${s.name} is back. See what comes home`, () => { folded.delete(s.id); again(); })); c.classList.add('folded'); return c; }
    const drop = () => { stays.drop(s.id); again(); }, later = button('', 'Later', () => { folded.add(s.id); again(); });
    if (s.dream) { const moon = el('div', 'homemoon'); moon.setAttribute('aria-hidden', 'true'); c.append(moon); head(`${s.name} wakes up at home`); p(`They dreamt that they died at ${from}.`); p('It was only a dream, and so was the gold.'); c.append(gold('OK', () => { if (!s.home) return drop(); stays.settle(s.id); again(); })); return c; }
    head(`${s.name} is back from ${from}`);
    if (!s.home) { p(`${s.name} is no longer among your characters.`); c.append(gold(`Keep ${s.name} as they came back`, () => { const id = stays.adopt(s.id); again(); if (id) sheet(id); })); two(later, button('', 'Let them go', drop)); return c; }
    if (!s.lines.length) { p('Nothing new to bring home.'); c.append(gold('OK', drop)); return c; }
    p(`${TIMES[s.fights] ?? `${s.fights} fights won there.`} What do they bring home?`.trim(), 'dim');
    for (const l of s.lines) { const row = el('label', 'homeline'), i = el('input'), t = el('span', l.kind === 'used' || l.cp < 0 ? 'loss' : '', l.text), x = small(l, s.home); i.type = 'checkbox'; i.checked = true; i.value = l.id; if (x) t.append(el('small', '', x)); row.append(i, t); c.append(row); }
    p('Wounds and spent spell slots stay there.', 'dim'); if (s.dead) p(`${s.name} is dead at home, and stays dead.`, 'dim');
    c.append(gold('Bring these home', () => { const on = [...c.querySelectorAll('input:checked')].map(x => x.value), notes = stays.settle(s.id, on); if (notes) done = { name: s.name, id: s.home.id, notes, none: !on.length }; again(); }));
    two(later, button('', 'Bring nothing', () => { if (stays.settle(s.id, [])) done = { name: s.name, id: s.home.id, notes: [], none: true }; again(); })); return c;
  }
  /** Left with a party: the way to call it off, for a game that will not be played again. */
  function away(s) {
    const c = el('div', 'homecard'), where = s.table ? `${s.table}’s party` : 'another party'; c.dataset.left = s.id;
    c.append(el('p', '', `${s.name} is with ${where}${s.since ? ` since ${new Date(s.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}.`));
    if (asked !== s.id) { c.append(el('p', 'dim', 'Join that game again to play them or take them home. Or ask for their file, and open it with Load from a file below.'), button('', 'Stop waiting', () => { asked = s.id; again(); })); return c; }
    const r = el('div', 'hometwo'); r.append(button('', 'Keep waiting', () => { asked = ''; again(); }), button('', 'Stop waiting', () => { asked = ''; stays.drop(s.id); again(); }));
    c.append(el('p', 'dim', `Nothing ${s.name} gains there will come home then. At home nothing changes.`), r); return c;
  }
  function sync() {
    const list = stays.back(), left = waiting ? stays.left() : [], may = stays.mayUndo(), now = JSON.stringify([list.map(s => [s.id, s.lines.length, s.home && [s.home.xp, s.home.level, s.home.purse, s.home.name]]), [...folded], done, may, left, asked]); if (now === sig) return; sig = now;
    const ticks = new Map([...box.querySelectorAll('[data-stay] input')].map(i => [i.closest('[data-stay]').dataset.stay + i.value, i.checked])); box.replaceChildren(); if (done && !may && !done.notes.length) done = null;
    if (done) { const d = done, r = el('div', 'homecard'), t = el('p', '', [d.none ? `${d.name} is home. Everything else was left there.` : `${d.name} is home.`, ...d.notes].join(' ')), ok = button('', 'OK', () => { done = null; again(); }), two = el('div', 'hometwo'); r.dataset.homedone = ''; t.setAttribute('role', 'status'); r.append(t); two.append(ok, button('', 'Open sheet', () => sheet(d.id))); if (may) two.append(button('', 'Undo', () => { stays.undo(); done = null; again(); })); r.append(two); box.append(r); }
    for (const s of list) box.append(card(s)); for (const s of left) box.append(away(s)); for (const i of box.querySelectorAll('[data-stay] input')) { const k = i.closest('[data-stay]').dataset.stay + i.value; if (ticks.has(k)) i.checked = ticks.get(k); }
    box.hidden = !box.childElementCount;
  }
  return { el: box, sync };
}
