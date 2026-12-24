// The game's sheet (PD-476, lane C). The head stands over every tab: HP (one bar, tap for damage and heal), then the rule set's facts and its progress.
// head.body goes at the top of the Sheet tab: the attacks with their buttons and the abilities. charui.js puts conditions, tabs and the rest around them.
// What the facts, attacks and abilities are is the rule set's business (src/rulesets/): this file only draws what it is given.
import { el, button } from './icons.js';
import { rulesetOf } from '../rulesets/index.js';
import { hpBar } from '../table/hppane.js';
import { css } from './css.js';

css(new URL('./sheet.css', import.meta.url));

/* to hit is a d20 roll: hold for advantage (Shift-click on a computer), Alt-click for disadvantage, as on the rows of the sheet (PD-293) */
function d20Button(label, key, roll) {
  let held = false, t = 0; const stop = () => clearTimeout(t);
  const b = button('', label); b.title = 'Hold for advantage (Shift-click on a computer), Alt-click for disadvantage.';
  b.addEventListener('pointerdown', () => { held = false; stop(); t = setTimeout(() => { held = true; roll(key, 'adv'); }, 550); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
  b.addEventListener('contextmenu', e => { if (held) e.preventDefault(); });
  b.onclick = e => { if (held) { held = false; return; } roll(key, e.shiftKey ? 'adv' : e.altKey ? 'dis' : undefined); };
  return b;
}

/** `ctx`: {packRef, roll(key, 'adv' | 'dis'?), hp(), xp()} */
export function sheetHead(c, { packRef, roll, hp, xp }) {
  const head = el('div', 'shd'), d = rulesetOf(c).head(c, packRef);
  if (c.hp) {
    const cur = c.hp.cur ?? c.hp.max, bar = hpBar({ cur, max: c.hp.max }), b = button('shp', null, hp), fill = el('i'), t = el('span');
    b.id = 'chhppill'; b.dataset.tone = bar.tone; fill.style.width = bar.pct + '%'; b.setAttribute('aria-label', `HP ${cur} of ${c.hp.max}: take damage or heal`);
    t.append(el('small', '', 'HP '), el('b', '', String(cur)), el('small', '', ' / ' + c.hp.max));
    b.append(fill, t, el('span', 'shpnote', d.down || 'Damage / heal')); head.append(b);
  }
  const tiles = el('div', 'stiles');
  const tile = (id, value, label, title, onclick) => { const n = onclick ? button('stile', null, onclick) : el('div', 'stile'); if (id) n.id = id; n.append(el('b', '', value), el('small', '', label)); if (title) n.title = title; tiles.append(n); return n; };
  for (const f of d.facts) tile(f.dom || 'chf-' + f.id, f.value, f.short, f.why || f.label).dataset.fact = f.id;
  const p = d.progress;
  if (p) {
    const x = tile(p.dom || 'chxppill', p.value, p.label, `Tap to add ${p.name} or level up`, xp); x.classList.add('sprog');
    x.setAttribute('aria-label', `${p.name} ${p.value}${p.next ? ' of ' + p.next : ''}${p.ready ? ', ready to go up' : ''}`); if (p.ready) x.classList.add('ready');
  }
  if (tiles.childNodes.length) head.append(tiles);

  const body = el('div', 'shd shd-body');
  if (d.attacks.length) {
    body.append(el('h2', '', 'Attacks'));
    for (const a of d.attacks) {
      const row = el('div', 'atk'), hit = d20Button(`Hit ${a.hit.text}`, a.hit.key, roll); hit.setAttribute('aria-label', `${a.name}: roll to hit, ${a.hit.text}`); row.append(el('span', '', a.name), hit);
      if (a.dmg) { const n = button('', a.dmg.text, () => roll(a.dmg.key)); n.setAttribute('aria-label', `${a.name}: roll damage, ${a.dmg.text}`); row.append(n); }
      body.append(row);
    }
  }
  if (d.abilities.length) { const abs = el('div', 'abs'); for (const a of d.abilities) { const n = el('div'); n.append(el('small', '', a.label), el('b', '', a.value)); abs.append(n); } body.append(abs); }
  head.body = body; head.advice = d.advice;
  head.attackKeys = d.attacks.flatMap(a => [a.hit.key, a.dmg && a.dmg.key]).filter(Boolean);
  return head;
}
