/* MD-153: wounds treated during a rest, where the rules have it (rest.treats; the second edition). The device that holds the hurt character rolls the check of the party's best healer, whose bonus is on the public card (`med`, only for somebody trained),
   puts the outcome on its own sheet and tells the table with g/resthd {cid, by, deg, n, hp}. A person is asked first, a bot decides by the rules' botTreats. */
import { rulesetOfTable } from '../rulesets/table.js';
import { hdRng } from './hdrng.js';

/** cid -> how many treatments are still open for a character of this device. */
export const care = new Map();
const partOf = g => rulesetOfTable(g).rest;
const upright = (g, c) => !c.away && c.card && c.card.cid && !(g.dying || {})['c:' + c.card.cid] && !(c.card.hp && c.card.hp.cur <= 0);
/** Whoever is best at it and on their feet: the table's card, or null. */
export const healerOf = g => Object.values((g && g.cards) || {}).filter(c => upright(g, c) && c.card.med > 0).map(c => c.card).sort((a, b) => b.med - a.med || (a.cid < b.cid ? -1 : 1))[0] || null;
const hpOf = (pd, cid) => { try { const i = pd.charOps.hitDice(cid); return i ? { name: i.name, cur: i.cur, max: i.max } : null; } catch { return null; } };
/** What can still be done for this character: {healer, left, i} or null. */
export function careFor(t, pd, cid) {
  const g = t.view().game, left = care.get(cid) || 0, i = left > 0 ? hpOf(pd, cid) : null, healer = i && i.cur < i.max ? healerOf(g) : null;
  return healer ? { healer, left, i } : null;
}
const d = n => 1 + Math.floor(hdRng.fn() * n), sum = e => { const [n, s] = e.split('d').map(Number); let v = 0; for (let k = 0; k < n; k++) v += d(s); return v; };
/** One treatment. Going wrong never puts anybody at 0 HP. */
export function treat(t, pd, cid) {
  const c = careFor(t, pd, cid); if (!c) { care.delete(cid); return null; }
  const g = t.view().game, R = partOf(g), n = d(20), o = rulesetOfTable(g).check.outcome(n + c.healer.med, R.TREAT_DC, n === 20, n === 1), deg = o.deg ?? (o.pass ? 1 : 0), x = R.treatDice(deg);
  care.set(cid, c.left - 1); let hp = 0;
  if (x) {
    hp = x.harm ? -Math.min(sum(x.dice), Math.max(0, c.i.cur - 1)) : Math.min(sum(x.dice), c.i.max - c.i.cur);
    if (hp) { const r = pd.charOps.hp(cid, hp > 0 ? 'heal' : 'damage', Math.abs(hp)); if (!r || !r.ok) return null; try { pd.save(); } catch {} }
  }
  t.submit('g/resthd', { cid, by: 'c:' + c.healer.cid, deg, n: n + c.healer.med, hp }); return hp;
}
/** A rest was taken on this device: a bot is seen to at once, a person is offered it. */
export function openCare(t, pd, cid, kind, bot) {
  const R = partOf(t.view().game), n = R.treats(kind); care.delete(cid); if (!n) return; care.set(cid, n); if (!bot) return;
  while (R.botTreats(hpOf(pd, cid)) && careFor(t, pd, cid)) if (treat(t, pd, cid) === null) break;
  care.delete(cid);
}
/** One row for each hurt character of this device: treat, or leave it. */
export const careRows = (t, pd, $) => [...care.keys()].map(cid => [cid, careFor(t, pd, cid)]).filter(([, c]) => c).map(([cid, { healer, left, i }]) => $('div', { class: 'prow', 'data-care': cid, 'data-qk': 'care:' + cid, 'data-nonstop': '' },
  $('div', { class: 'nm' }, `${i.name}: ${i.cur}/${i.max} HP`, $('small', { class: 'muted' }, ` ${healer.cid === cid ? '' : healer.name + ', '}Medicine +${healer.med} against ${partOf(t.view().game).TREAT_DC}`)),
  $('button', { class: 'small primary', onclick: () => { treat(t, pd, cid); t.emit('state'); } }, `Treat wounds${left > 1 ? ` (${left})` : ''}`),
  $('button', { class: 'small', onclick: () => { care.delete(cid); t.emit('state'); } }, 'Done')));
/** What the table reads. */
export const careWords = (healer, patient, deg, n, dc) => `${healer} treats ${healer === patient ? 'their own' : patient + '\'s'} wounds (${n} against ${dc})${deg === -1 ? ' and makes them worse' : deg < 1 ? ', to no use' : deg > 1 ? ', very well' : ''}`;
