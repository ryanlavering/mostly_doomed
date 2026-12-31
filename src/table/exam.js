/* PD-348 F11: looking over a captive or reward. A character within reach examines it; the DM calls for a check (skill and DC); the player rolls; pass or fail is worked out
   from the DM's DC. A pass lets the DM tell what it showed (the item becomes "known"); a failure leaves its condition unknown. Ops: g/exam, g/check, g/checkres, g/know, g/exdone. */
import { keyFor } from './keys.js';
import { skillBonus, modOf } from '../characters.js';
import { CHECK_SKILLS } from './pd-game.js';
import { vitals } from './npc.js';
import { deadTag } from './dead.js';
import { host } from './host.js';
import { handCheck } from './inspire.js';
import { ownRoll, after, throwsOwn } from './ownroll.js';
import { inHand } from './hand.js';
import { logNamer } from './events.js';

const cap = s => String(s).replace(/\b\w/g, c => c.toUpperCase());
const nameOf = (g, k) => k[0] === 'c' ? (((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?') + deadTag(g, k) : k.slice(2);
const itemOf = (g, id) => (g.loot || []).find(l => l.id === id);
const mineKey = (g, me, k) => inHand(g, me, k);

/** d20 plus the character's skill bonus (0 when the sheet is not on this device). Poisoned or exhausted: disadvantage, the lower of two (SRD). */
const clumsy = ch => !!ch && (ch.conditions || []).some(c => /^(poisoned|exhausted)/i.test(String((c && c.name) || c)));
/** The dice rollCheck draws, in its order (MD-16). */
export function checkDice(bag, key) { const ch = ((bag && bag.characters) || []).find(c => c.id === key.slice(2)); return [20, ...(clumsy(ch) ? [20] : []), ...(ch && ch.active && ch.active.guidance ? [4] : [])]; }
/** MD-16: a person's own check: their dice where they throw them; `send(r)` puts the result on the table. */
export function ownCheck(t, bag, key, skill, label, send, run = rng => rollCheck(bag, key, skill, rng)) {
  const g = t.view().game, name = ((Object.values(g.cards || {}).find(c => c.card.cid === key.slice(2)) || {}).card || {}).name || '?', bonus = rollCheck(bag, key, skill, () => 0, true).bonus;
  return after(ownRoll(t, { key, title: `${name}: ${label}`, sub: `${label}, ${bonus < 0 ? '' : '+'}${bonus}`, means: n => `${logNamer(g)(key)}: ${label}, rolled ${n}`, dice: checkDice(bag, key), back: true }, run), send);
}
/** MD-88: picking a lock. The DM's device rolls it, unless this person throws their own d20: then it goes with the request. (A search stays rolled there: a high die and "finds nothing" would tell that there is no door.) */
export function pickLock(t, key, door, mod) {
  const base = { key, ...door, act: 'unlock', mod }, send = n => handCheck(t, { op: 'g/dreq', base: n ? { ...base, n } : base, key, label: 'picking the lock' }), g = t.view().game; if (keyFor(g)) return t.submit('g/dreq', base); if (!throwsOwn(t, g, key)) return send(0);
  return after(ownRoll(t, { key, title: `${nameOf(g, key)}: picking the lock`, sub: Number.isInteger(mod) ? `d20${mod < 0 ? '' : '+'}${mod}` : 'd20', add: Number.isInteger(mod) ? mod : 0, means: n => `${logNamer(g)(key)}: picking the lock, rolled ${n}`, dice: [20], back: true }, rng => 1 + Math.floor(rng() * 20)), send);
}
export function rollCheck(bag, key, skill, rng = Math.random, peek = false) {
  const ch = ((bag && bag.characters) || []).find(c => c.id === key.slice(2));
  let bonus = 0; try { bonus = !ch ? 0 : skill === 'strength' ? modOf(ch, 'str') || 0 : skillBonus(ch, skill) || 0;   // a bare Strength check (MD-187)
   } catch {}
  const one = () => 1 + Math.floor(rng() * 20), first = one(), d20 = clumsy(ch) ? Math.min(first, one()) : first;
  const guided = ch && ch.active && ch.active.guidance && !peek ? 1 + Math.floor(rng() * 4) : 0;   // MD-50: Guidance, used up by this check
  if (guided) { const pd = host(), a = { ...ch.active }; delete a.guidance; if (pd && pd.charOps) { pd.charOps.edit(ch.id, { active: a }); pd.save(); } else ch.active = a; }
  return { total: d20 + bonus + guided, d20, bonus: bonus + guided, ...(guided ? { guided } : {}) };
}

/** Breaking out of a grapple: Athletics or Acrobatics, whichever is better on the sheet. */
export const escapeSkill = (bag, key) => { const [a, b] = ['athletics', 'acrobatics'].map(s => rollCheck(bag, key, s, () => 0, true).bonus); return b > a ? 'acrobatics' : 'athletics'; };
export function rollEscape(bag, key, rng = Math.random, str = false) { const skill = str ? 'strength' : escapeSkill(bag, key), {total, d20} = rollCheck(bag, key, skill, rng); return {total, d20, skill}; }

/** The open looks that wait on this person, for the Needs band and the Now strip: the DM rules on each; a player rolls their own. */
export function examsFor(g, me, isDM) {
  return (g.exams || []).filter(x => isDM ? true : mineKey(g, me, x.key));
}

/** The Needs card (null when there is nothing to do). */
export function renderExams({ table: t, g, me, isDM, pd, $ }) {
  const rows = [], roll = x => ownCheck(t, pd && pd.bag, x.key, x.skill, cap(x.skill), r => handCheck(t, { op: 'g/checkres', base: { id: x.id }, key: x.key, r, label: `the ${cap(x.skill)} check` }));
  for (const x of g.exams || []) {
    const l = itemOf(g, x.item), who = nameOf(g, x.key), what = l ? `${l.kind === 'npc' ? 'the captive ' : l.chest ? '' : 'the reward '}${l.label}` : 'it';
    if (isDM) {
      if (x.st === 'ask') {
        const first = l && l.kind === 'npc' && vitals(l).hp.cur < 1 ? 'medicine' : CHECK_SKILLS[0];   // somebody unconscious: Medicine (run 16, 024)
        const sk = $('select', { 'aria-label': 'Check skill', 'data-keep': 'skill:' + x.id }, ...CHECK_SKILLS.map(s => $('option', Object.assign({ value: s }, s === first ? { selected: '' } : {}), cap(s)))), dc = $('select', { 'aria-label': 'Check DC', 'data-keep': 'dc:' + x.id }, ...[5, 8, 10, 12, 15, 18, 20, 25, 30].map(n => $('option', Object.assign({ value: String(n) }, n === 12 ? { selected: '' } : {}), `DC ${n}`)));
        rows.push($('div', { class: 'prow', 'data-exam': x.st, 'data-qk': 'exam:' + x.id }, $('div', { class: 'nm' }, `${who} looks over ${what}.`),
          $('div', { class: 'row' }, sk, dc, $('button', { class: 'small', onclick: () => t.submit('g/check', { id: x.id, skill: sk.value, dc: +dc.value }) }, 'Call for check'), $('button', { class: 'small', onclick: () => t.submit('g/exdone', { id: x.id }) }, 'Dismiss'))));
      } else if (x.st === 'roll') rows.push($('div', { class: 'prow', 'data-exam': x.st, 'data-qk': 'exam:' + x.id }, $('div', { class: 'nm' }, `Waiting for ${who} to roll ${cap(x.skill)} (DC ${x.dc}) on ${what}.`),
        $('button', { class: 'small', onclick: () => roll(x) }, 'Roll for them'), $('button', { class: 'small', onclick: () => t.submit('g/check', { id: x.id, back: true }) }, 'Change the check')));
      else if (x.st === 'pass') {
        const inp = $('input', { type: 'text', 'aria-label': 'What they learn', 'data-keep': 'fact:' + x.id, placeholder: 'What do they learn?', maxlength: 120 });
        rows.push($('div', { class: 'prow', 'data-exam': x.st, 'data-qk': 'exam:' + x.id }, $('div', { class: 'nm' }, `${who} passed ${cap(x.skill)}: ${x.total} against DC ${x.dc}. Tell them what ${what} shows.`),
          $('div', { class: 'row' }, inp, $('button', { class: 'small', onclick: () => { if (!inp.value.trim()) { inp.focus(); return; } t.submit('g/know', { id: x.item, text: inp.value.trim(), more: true }); t.submit('g/exdone', { id: x.id }); } }, 'Tell them'), $('button', { class: 'small', onclick: () => t.submit('g/exdone', { id: x.id }) }, 'Nothing to tell'))));
      } else rows.push($('div', { class: 'prow', 'data-exam': x.st, 'data-qk': 'exam:' + x.id }, $('div', { class: 'nm' }, `${who} failed ${cap(x.skill)}: ${x.total} against DC ${x.dc}. ${l && l.known ? 'Nothing more is learned.' : l && l.chest ? 'It looks like a chest.' : `${l ? l.label : 'It'}'s condition stays unknown.`}`),
        $('button', { class: 'small', onclick: () => t.submit('g/exdone', { id: x.id }) }, 'Dismiss')));
    } else if (mineKey(g, me, x.key)) {
      if (x.st === 'ask') rows.push($('div', { class: 'prow', 'data-exam': x.st, 'data-qk': 'exam:' + x.id }, $('div', { class: 'nm' }, `You look over ${what}. Waiting for the DM.`)));
      else if (x.st === 'roll') rows.push($('div', { class: 'prow', 'data-exam': x.st, 'data-qk': 'exam:' + x.id }, $('div', { class: 'nm' }, `The DM asks for a ${cap(x.skill)} check.`),
        $('button', { class: 'small', onclick: () => roll(x) }, `Roll ${cap(x.skill)}`)));
      else rows.push($('div', { class: 'prow', 'data-exam': x.st, 'data-qk': 'exam:' + x.id }, $('div', { class: 'nm' }, x.st === 'pass' ? `You rolled ${x.total}: you notice something. The DM will tell you.` : l && l.known ? `You rolled ${x.total}: you notice nothing more.` : l && l.chest ? `You rolled ${x.total}: it looks like a chest.` : `You rolled ${x.total}: you cannot tell its condition.`)));
    }
  }
  for (const r of rows) { const st = r.dataset.exam; if (isDM ? st === 'roll' || st === 'fail' : st !== 'roll') r.dataset.nonstop = ''; }   // PD-463: only a look to rule on, or a check to roll, holds play up
  return rows.length ? $('div', { class: 'card', 'data-pending': '', 'data-exams': '', 'data-split': '' }, $('h2', {}, 'Looking things over'), ...rows) : null;
}
