// STAND-IN for lane C's character card (docs/design/first-settling.md). The signature is the design's; at the merge lane C's file replaces this one.
import { el, button, icon, classGlyph } from './icons.js';

const hexHue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function make({ name, species, cls, level, hp }, { size = 'full', tags = [], actions = [], open } = {}) {
  const box = el('div', 'ccard ' + size); box.dataset.card = name;
  const head = open ? button('cchead', null, open) : el('div', 'cchead');
  if (open) head.setAttribute('aria-label', `${name}: open the sheet`);
  const dot = el('span', 'ccdot'); dot.innerHTML = icon(classGlyph(cls), 22); dot.style.background = `hsl(${hexHue(name)},50%,38%)`;
  const who = el('span', 'ccwho'); who.append(el('b', '', name), el('small', '', [level ? 'Level ' + level : '', species, cls].filter(Boolean).join(' ')));
  head.append(dot, who); if (open) head.append(el('span', 'ccgo', '›'));
  box.append(head);
  if (hp && hp.max) {
    const cur = hp.cur ?? hp.max, pct = Math.max(0, Math.min(100, 100 * cur / hp.max));
    const line = el('div', 'cchp'), bar = el('i'), fill = el('i'); fill.style.width = pct + '%'; if (pct <= 50) fill.className = pct <= 25 ? 'low' : 'half'; bar.append(fill);
    line.append(bar, el('span', '', `HP ${cur}/${hp.max}`)); box.append(line);
  }
  const list = tags.filter(Boolean); if (list.length) { const t = el('div', 'cctags'); t.append(...list.map(x => el('span', '', x))); box.append(t); }
  if (actions.length) {
    const row = el('div', 'ccacts'), why = new Set();
    for (const a of actions) { const b = button(a.primary ? 'gold' : '', a.label, a.onclick); if (a.disabled) { b.disabled = true; if (a.why) { b.title = a.why; why.add(a.why); } } row.append(b); }
    box.append(row); for (const w of why) box.append(el('p', 'ccwhy', w));
  }
  return box;
}
/** A bag character as a card. */
export function charCard(c, opts) { return make({ name: c.name, species: c.species, cls: c.class, level: c.level || 1, hp: c.hp }, opts); }
/** The same look from a table's public card, showing only what that holds. */
export function publicCard(card, opts) { return make({ name: card.name, species: card.species, cls: card.cls, level: card.level, hp: card.hp }, opts); }
