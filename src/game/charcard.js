// A character's card (docs/design/first-settling.md, lane C): one look for My characters, the party screen and the member's card at the table.
// charCard(c) reads a character of the bag; publicCard(card) reads a table's public card and nothing else. Every number comes from the rules' own functions.
import { el, button, icon, classGlyph } from './icons.js';
import { rulesetOf } from '../rulesets/index.js';
import { makePacks } from '../packref.js';
import { hexOf } from '../table/party.js';
import { deadTag, isGone } from '../table/dead.js';
import { hpBar } from '../table/hppane.js';
import { css } from './css.js';

css(new URL('./charcard.css', import.meta.url));

const builtin = makePacks({ ops: () => window.__pd && window.__pd.charOps }).packRef();
const game = () => { const t = window.__pdTable; return t && t.active && t.view().ready ? t.view().game : null; };
const seatOf = (g, cid) => g && Object.values(g.cards).find(x => !x.away && x.card.cid === cid);
const hpOf = hp => hp && Number.isFinite(hp.max) && hp.max > 0 ? { cur: hp.cur ?? hp.max, max: hp.max } : null;

/** What a sheet puts on its card: what its rule set says, with the name, HP and colour the game itself knows. */
function fromSheet(c, packRef) {
  const ref = typeof packRef === 'function' ? packRef() : packRef || builtin, rules = rulesetOf(c), g = game(), key = 'c:' + c.id;
  const dead = rules.dead(c) || (!!g && isGone(g, key)), seat = seatOf(g, c.id), r = rules.card(c, ref);
  const d = { name: String(c.name || '?'), sub: r.identity, note: r.note, cls: c.class, color: (seat && seat.token && seat.token.color) || hexOf(c.name), dead: dead ? deadTag(g, key, true) : '', hp: hpOf(c.hp), tags: [], conds: [], stats: [] };
  if (dead) return d;
  Object.assign(d, { stats: r.facts, down: r.down, attack: r.attack, pips: r.pips, conds: r.conditions, tags: [...r.tags], xp: r.progress && r.progress.text, known: rules.known });
  if (c.temporary) d.tags.push(c.temporary.stay ? { text: 'A copy' } : c.temporary.lent ? { text: 'A friend’s hero' } : { text: 'Temporary', temp: true });
  const conc = Object.keys(c.active || {}).find(k => k.startsWith('conc:') && c.active[k]);   // MD-255: for the card at a glance
  Object.assign(d, { abilities: ((rules.head && rules.head(c, ref)) || {}).abilities || [], gear: (c.items || []).filter(i => i.equipped).map(i => i.name), conc: conc ? conc.slice(5) : '' });
  return d;
}

/** What a public card holds, and no more. */
function fromPublic(card, rules) {
  const g = game(), key = 'c:' + card.cid, dead = !!g && isGone(g, key), r = rulesetOf({ system: rules || (g && g.rules) }).publicCard(card);
  const d = { name: card.name || '?', sub: r.identity, note: r.note, cls: card.cls, color: hexOf(card.name || '?'), dead: dead ? deadTag(g, key) : '', hp: hpOf(card.hp), tags: [], conds: [], stats: [] };
  if (dead) return d;
  return Object.assign(d, { stats: r.facts, down: r.down, conds: r.conditions });
}

/** The facts as tiles: up to four in a row, two when the words are long. */
export function factGrid(list) {
  const row = el('dl', 'chc-stats'), long = list.some(f => f.short.length > 9), n = list.length;
  row.style.setProperty('--n', String(long ? Math.min(2, n) : n <= 4 ? n : n <= 6 ? 3 : 4));
  for (const f of list) { const c = el('div'), dt = el('dt', '', f.short); c.dataset.fact = f.id; if (f.label !== f.short) { c.title = f.label; dt.setAttribute('aria-label', f.label); } c.append(el('dd', '', f.value), dt); row.append(c); }
  return row;
}

function hpRow(d, small) {
  const b = hpBar(d.hp), row = el('div', 'chc-hp'); row.dataset.tone = b.tone;
  const fill = el('i'); fill.style.width = b.pct + '%'; row.append(fill);
  if (!small) { const t = el('span'); t.append(el('span', '', 'HP '), el('b', '', String(d.hp.cur)), el('span', '', ' / ' + d.hp.max)); row.append(t); if (d.down) row.append(el('span', 'chc-down', d.down.toLowerCase())); }
  return row;
}

function draw(d, { size = 'full', tags = [], actions = [], open, conds, color, img, act, keep, now = [] } = {}) {
  const small = size === 'small', glance = size === 'glance', card = el('div', `chc ${small ? 'small' : glance ? 'full glance' : 'full'}${d.dead ? ' fallen' : ''}`);
  card.style.setProperty('--cc', d.dead ? '#4a4f5c' : color || d.color);
  if (open && d.known !== false) { const o = button('chc-open', null, () => open()); o.setAttribute('aria-label', `${d.name}${d.dead}: open`); card.append(o); }
  const head = el('div', 'chc-head'), pic = el('span', 'chc-pic'), who = el('div', 'chc-who'); if (img && !d.dead) { const i = el('img', 'tok'); i.src = img; i.alt = ''; pic.append(i); } else pic.innerHTML = icon(classGlyph(d.cls, !!d.dead), small ? 20 : 26);
  who.append(el('b', 'chc-name', d.name + d.dead)); if (d.sub) who.append(el('span', 'chc-sub', d.sub)); head.append(pic, who);
  if (small && d.hp && !d.dead) head.append(el('span', 'chc-hpn', d.down ? d.down.toLowerCase() : `${d.hp.cur}/${d.hp.max}`));
  card.append(head);
  const all = [...d.tags, ...tags.filter(Boolean).map(t => t.text ? t : { text: t }).filter(t => !d.tags.some(x => x.text === t.text))];
  if (all.length) { const row = el('div', 'chc-tags'); for (const t of all) row.append(t.act && act && !small ? button('chc-tag due chc-act', t.text, () => act(t.act)) : el('span', t.due ? 'chc-tag due' : 'chc-tag', t.text)); if (keep && !small && all.some(t => t.temp)) { const b = button('chc-tag due chc-act chc-keep', 'Keep in my bag', () => keep()); b.setAttribute('aria-label', `Keep ${d.name} in my bag`); row.append(b); } who.append(row); }
  if (d.hp && !d.dead) card.append(hpRow(d, small));
  const list = d.dead ? [] : conds || d.conds;
  if (d.note) card.append(el('div', 'chc-note', d.note));
  if (!small && d.stats.length) card.append(factGrid(d.stats));
  if (glance && !d.dead && (d.abilities || []).length) { const row = el('dl', 'chc-abil'); for (const a of d.abilities) { const x = el('div'); x.append(el('dt', '', a.label), el('dd', '', a.value)); row.append(x); } card.append(row); }
  if (list.length) { const row = el('div', 'chc-conds'); for (const c of list) row.append(el('span', '', c)); card.append(row); }
  if (!small) {
    if (d.pips) {
      const row = el('div', 'chc-slots'); row.append(el('span', 'chc-slotname', d.pips.label));
      row.setAttribute('role', 'img'); row.setAttribute('aria-label', d.pips.groups.map(s => `${s.name}: ${s.left} of ${s.n}`).join(', '));
      for (const s of d.pips.groups) { const g = el('span', 'chc-slot'); g.dataset.lv = s.id; g.append(el('em', '', String(s.id))); for (let i = 0; i < s.n; i++) g.append(el('i', i < s.left ? 'on' : '')); row.append(g); }
      card.append(row);
    }
    if (d.attack || d.xp) {   // the attack, and how far the next level is
      const foot = el('div', 'chc-foot');
      if (d.attack) { const row = el('div', 'chc-atk'); row.innerHTML = icon('sword', 18); row.append(el('span', '', d.attack)); foot.append(row); }
      if (d.xp) foot.append(el('div', 'chc-xp', d.xp));
      card.append(foot);
    }
  }
  if (glance) {   // MD-255: a line each, only where there is something to say
    const rows = [...now, ...(d.dead ? [] : [['Concentrating', d.conc], ['In use', (d.gear || []).join(', ')]])].filter(([, v]) => v), box = el('dl', 'chc-lines');
    for (const [k, v] of rows) { const x = el('div'); x.dataset.line = k.toLowerCase(); x.append(el('dt', '', k), el('dd', '', v)); box.append(x); } if (rows.length) card.append(box);
  }
  if (actions.length) {
    const row = el('div', 'chc-acts'), why = [];
    for (const a of actions) { const b = button(a.primary ? 'primary' : '', a.label, a.onclick); b.disabled = !!a.disabled; if (a.why) { b.title = a.why; if (a.disabled && !why.includes(a.why)) why.push(a.why); } row.append(b); }
    card.append(row, ...why.map(w => el('p', 'chc-why', w)));
  }
  return card;
}

/** `c` is a bag character. opts: {size: 'full'|'small'|'glance' (abilities, gear, concentration and `now`: [[what, words]]), packRef, tags: [string or {text, due}], actions: [{label, primary, disabled, why, onclick}], open()}; also `conds` (the table's marks) and `color` (the token's), and `act(view)`: a tag that asks for something is then a button that goes there; and `keep()`: a temporary character can be kept from its card (MD-265). */
export function charCard(c, opts = {}) {
  const card = draw(fromSheet(c, opts.packRef), opts); card.dataset.cid = c.id; card.dataset.card = c.name; return card;
}
/** The same look from a table's public card (project.js publicCard), showing only what that holds. `rules` is the table's rule set when it is not the game's. */
export function publicCard(card, opts = {}) {
  const node = draw(fromPublic(card, opts.rules), opts); node.dataset.cid = card.cid; node.dataset.card = card.name; return node;
}
