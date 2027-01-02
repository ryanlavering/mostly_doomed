// "My characters" on play.html (PD-476): New and Random, then a card per character (charcard.js); the fallen come last.
import { el, button, iconed } from './icons.js';
import { rulesetOf } from '../rulesets/index.js';
import { isGone } from '../table/dead.js';
import { charCard } from './charcard.js';
import { found, bring } from './bring.js';
import { homecoming, stayTags } from './homecoming.js';
import { save, load, fromFile, BIGGEST } from './backup.js';

let backs = null, now = {};   // who is back from another table (MD-258): one box for as long as the page is open, so that Undo outlives the drawing anew
/** `ctx`: {root, chars, packRef, open(id), add(), random(), again() (draw the list anew), system (a select, when there are several rules), sub(text)} */
export function drawList({ root, chars, packRef, open, add, random, again, system, sub }) {
  const t = window.__pdTable, g = t && t.active && t.view().ready ? t.view().game : null;
  const gone = c => rulesetOf(c).dead(c) || (!!g && isGone(g, 'c:' + c.id));
  const seated = c => !!g && Object.values(g.cards).some(x => !x.away && x.card.cid === c.id);
  const fight = !!(g && g.enc && g.enc.phase === 'combat' && !g.enc.defeat);
  const fallen = chars.filter(gone).length, size = chars.length - fallen > 4 ? 'small' : 'full';   // a long list is one line and a bar each
  sub(fallen ? `${chars.length - fallen} living, ${fallen} fallen` : `${chars.length} living`);
  const top = el('div', 'lnew'), neu = iconed(button('gold', 'New', add), 'plus', 20), rnd = iconed(button('', 'Random', () => { rnd.disabled = true; random(); }), 'die', 20);
  top.append(neu, rnd);
  const half = new Map(window.__pd.halfMade().map(h => [h.id, h]));   // MD-45: left half typed; a tap goes on with it
  const card = c => {
    const h = half.get(c.id);
    const n = charCard(h && h.making ? { ...c, name: h.name } : c, { size, packRef, open: () => open(c.id), tags: [h ? (h.making ? 'Not finished' : 'Changes not saved') : null, !gone(c) && seated(c) ? (fight ? 'In a fight' : 'In the party') : null, ...stayTags(window.__pd.stays.of(c.id))] });
    n.classList.add('ch-card'); n.dataset.id = c.id; n.dataset.key = 'char:' + c.id;
    return n;
  };
  const S = window.__pd.stays; now = { open, again }; backs ||= homecoming({ stays: S, waiting: true, sheet: id => now.open(id), changed: () => now.again() }); backs.sync();
  const list = el('div', 'lrows'); list.append(...[...chars.filter(c => half.has(c.id)), ...chars.filter(c => !half.has(c.id) && !gone(c)), ...chars.filter(c => !half.has(c.id) && gone(c))].map(card));
  if (!chars.length) list.append(el('p', 'ch-empty', 'No characters yet. Make one, or roll a random one.'));
  if (system) { system.classList.add('lsys'); }
  const theirs = bringBox(again);
  root.replaceChildren(backs.el, top, ...(system ? [system] : []), list, ...(theirs ? [theirs] : []), backupBox(chars, again));
}

/* Characters of Pretty Dice on the same address that are not here yet: copied in on a tap (bring.js). Open when there is nothing else to see. */
let bringOpen = false;
function bringBox(again) {
  const theirs = found(); if (!theirs.length) return null;
  const box = el('details', 'lbring'); box.open = bringOpen || !window.__pd.bag.characters.length; box.ontoggle = () => { bringOpen = box.open; };
  box.append(el('summary', '', `Bring from Pretty Dice (${theirs.length})`));
  const take = ids => () => { bring(ids); again(); };
  for (const c of theirs) {
    const row = el('div', 'lbrow'), who = el('span'), b = button('', 'Bring', take([c.id])); b.setAttribute('aria-label', `Bring ${c.name}`);
    who.append(el('b', '', c.name), el('small', '', [c.species, c.cls, `level ${c.level}`, c.from].filter(Boolean).join(' · ')));
    row.append(who, b); box.append(row);
  }
  if (theirs.length > 1) box.append(button('', 'Bring all', take(theirs.map(c => c.id))));
  return box;
}

/* Save to a file, and load from one: what the file holds is listed first, then taken one by one or all together. */
let filed = null, said = '';   // the opened file's characters, while the list is drawn anew
function backupBox(chars, again) {
  const box = el('div', 'lbackup'), row = el('div', 'lfile'), pick = el('input'); pick.type = 'file'; pick.accept = '.json,application/json'; pick.hidden = true; pick.setAttribute('aria-label', 'File with characters');
  const out = button('', 'Save to a file', () => { save(chars); }); out.disabled = !chars.length;
  pick.onchange = async () => {
    const f = pick.files[0]; if (!f) return; filed = null; said = '';
    const r = f.size > BIGGEST ? { error: 'That file is too big.' } : await f.text().then(fromFile, () => ({ error: 'That file could not be read.' }));
    if (r.home) { const h = window.__pd.stays.opened(r.home); again(); if (h.error) { said = h.error; again(); } else { const top = document.querySelector('#charlist .homebox'); if (top) top.scrollIntoView({ block: 'start' }); return; } }
    else if (r.error) said = r.error; else { filed = r.list.map(c => ({ c, done: false })); said = r.dropped ? `${r.dropped} more could not be read.` : ''; }
    again(); const b = document.querySelector('.lbackup'); if (b) b.scrollIntoView({ block: 'nearest' });
  };
  row.append(out, button('', 'Load from a file', () => pick.click()), pick); box.append(row);
  const here = x => chars.some(c => c.id === x.c.id), take = l => () => { const pd = window.__pd; for (const x of l) { load(pd.bag, x.c); x.done = true; } pd.save(); again(); };
  if (filed) {
    for (const x of filed) {
      const r = el('div', 'lbrow'), who = el('span'), b = button('', x.done ? 'Loaded' : here(x) ? 'Load a copy' : 'Load', take([x])); b.disabled = x.done; b.setAttribute('aria-label', `${b.textContent}: ${x.c.name}`);
      who.append(el('b', '', x.c.name), el('small', '', [x.c.species, x.c.class, `level ${x.c.level || 1}`, !x.done && here(x) ? 'here already' : ''].filter(Boolean).join(' · '))); r.append(who, b); box.append(r);
    }
    const rest = filed.filter(x => !x.done && !here(x)), foot = el('div', 'lfile'); if (rest.length > 1) foot.append(button('', `Load all ${rest.length}`, take(rest)));
    foot.append(button('', 'Close the file', () => { filed = null; said = ''; again(); })); box.append(foot);
  }
  if (said) { const p = el('p', '', said); p.setAttribute('role', 'status'); box.append(p); }
  return box;
}
