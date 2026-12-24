// The head of a character's sheet on play.html (PD-476): HP, AC and speed, the six abilities, attacks with their two buttons, what comes back with a rest. The whole sheet follows below.
import { el, button, iconed } from './icons.js';
import { SHEETS, ABILITIES, sheetRolls, speedOf, modOf } from '../characters.js';
import { acOf, speedBonusOf } from '../armor.js';
import { poolsOf } from '../resources.js';

const signed = n => (n >= 0 ? '+' : '−') + Math.abs(n);
const dice = r => r.terms.map(t => `${t.count}d${t.sides}`).join('+') + (r.bonus ? signed(r.bonus) : '');
/** Each attack with its damage row, when it has one. */
export function attacksOf(rows) {
  return rows.filter(r => r.kind === 'ATTACK').map(a => {
    const spell = a.key.startsWith('satk:'), id = a.key.slice(a.key.indexOf(':') + 1);
    return { name: a.label.replace(/ (spell )?attack( \(.*\))?$/i, ''), hit: a, dmg: rows.find(r => r.kind === 'DAMAGE' && r.key === (spell ? 'sdmg:' : 'dmg:') + id) || null };
  });
}
/** `ctx`: {ops, packRef, again(), roll(key)} */
export function sheetHead(c, { ops, packRef, again, roll }) {
  const head = el('div', 'shd'), five = !c.system || c.system === '5e';
  const tile = (glyph, value, unit, onclick) => { const n = onclick ? button('stile', null, onclick) : el('div', 'stile'), s = el('span'); s.append(el('b', '', String(value)), el('small', '', ' ' + unit)); n.append(s); return iconed(n, glyph, 22); };
  const top = el('div', 'stiles');
  if (c.hp) { const t = tile('heart', c.hp.cur ?? c.hp.max, 'of ' + c.hp.max, () => { const p = head.parentNode.querySelector('#chhppill'); if (p) { p.click(); p.scrollIntoView({ block: 'center' }); } }); t.setAttribute('aria-label', `HP ${c.hp.cur ?? c.hp.max} of ${c.hp.max}: take damage or heal`); top.append(t); }
  const ac = five ? acOf(c, packRef).ac : c.ac; if (ac != null) top.append(tile('shield', ac, 'AC'));
  if (five) top.append(tile('boot', speedOf(c) + (Number.isInteger(c.speed) ? 0 : speedBonusOf(c, packRef).bonus), 'ft'));
  const abs = el('div', 'abs'); for (const a of (SHEETS[c.system || '5e'] || {}).abilities || ABILITIES) { const d = el('div'); d.append(el('small', '', a[0].toUpperCase() + a.slice(1)), el('b', '', modOf(c, a) ? signed(modOf(c, a)) : '0')); abs.append(d); }
  head.append(top, abs);
  const attacks = attacksOf(sheetRolls(c, packRef));
  if (attacks.length) {
    head.append(el('h2', '', 'Attacks'));
    for (const a of attacks) {
      const row = el('div', 'atk'), hit = button('', `Hit ${signed(a.hit.bonus)}`, () => roll(a.hit.key)); hit.setAttribute('aria-label', `${a.name}: roll to hit, ${signed(a.hit.bonus)}`); row.append(el('span', '', a.name), hit);
      if (a.dmg) { const d = button('', dice(a.dmg), () => roll(a.dmg.key)); d.setAttribute('aria-label', `${a.name}: roll damage, ${dice(a.dmg)}`); row.append(d); }
      head.append(row);
    }
  }
  const pools = poolsOf(c).filter(p => p.max <= 12);
  if (pools.length) {
    const box = el('div', 'uses');
    for (const p of pools) { const b = button('', p.name, () => { if (ops.setPoolUsed(c.id, p.id, p.used + 1).ok) again(); }); if (p.max > 1 || !p.left) b.append(el('small', '', p.left ? `${p.left} of ${p.max} left` : 'used')); b.disabled = !p.left; b.title = p.summary; box.append(b); }
    head.append(el('h2', '', pools.every(p => p.max === 1) ? 'Once per rest' : 'Uses until a rest'), box);
  }
  return head;
}
