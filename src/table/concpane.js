/* MD-35: the concentration save on the device that holds the sheet: a bot's is rolled at once, a person is asked; a failure ends the spell on the sheet, and so does a condition that leaves its caster helpless. Rules: src/table/conc.js. */
import { boost } from './powers.js';
import { holderOf } from './conc.js';
import { entryOf } from './botrun.js';
import { host } from './host.js';
import { nameOf } from './now.js';
import { logNamer } from './events.js';
import { manual } from './decide.js';
import { ownRoll, sayRoll, throwsOwn } from './ownroll.js';   // MD-16
import { helpless } from './stance.js';

const busy = new Set(), failed = new Set();
const dmOf = t => { const v = t.view(); return v.game.dm || v.host; };
const cidOf = c => c.key.slice(2);
const sheetOfKey = (pd, c) => ((pd && pd.bag && pd.bag.characters) || []).find(x => x.id === cidOf(c)) || null;
/** The spell the sheet on this device concentrates on, or ''. */
export const spellOn = ch => ch ? (Object.keys(ch.active || {}).find(k => k.startsWith('conc:')) || '').slice(5) : '';
export const isHeld = (t, g, c) => holderOf(g, c.key, dmOf(t)) === t.view().me;
export const byBot = (g, c) => !!((entryOf(g, c.key) || [0, {}])[1] || {}).bot;

/** Answer a save that waits: total and ok, or ok alone (Kept, Lost). The holder's answer ends the spell on a failure; the DM's for another device is carried out there. */
export function answerConc(t, c, {ok, total}, pd = host()) {
  const g = t.view().game, mine = isHeld(t, g, c), spell = mine ? spellOn(sheetOfKey(pd, c)) : '', res = c.ok === undefined ? ok : c.ok;
  if (!t.submit('g/concres', {id: c.id, ok: res, ...(total === undefined ? {} : {total}), ...(spell ? {spell} : {})})) return false;
  if (mine && !res && pd && pd.charOps && spell) { pd.charOps.setConcentration(cidOf(c), ''); pd.save(); try { pd.refreshSheet && pd.refreshSheet(); } catch {} }
  t.emit('state'); return true;
}
/** Roll it through the sheet and answer. False when it could not be rolled here. */
export async function rollConc(t, c, pd = host()) {
  if (busy.has(c.id) || !pd || typeof pd.rollSave !== 'function') return false;
  busy.add(c.id);
  try {
    const g = t.view().game, own = pd.diceFor && throwsOwn(t, g, c.key, true) ? pd.diceFor(cidOf(c), 'save:con') : null, run = () => pd.rollSave(cidOf(c), 'con', {dc: c.dc});
    const ask = own && {key: c.key, title: `Concentration: CON save`, sub: `DC ${c.dc}`, dice: own.dice, back: false, save: true, anyTurn: true, alive: n => (n.conc || []).some(x => x.id === c.id && x.ok === undefined)}, r = own ? await ownRoll(t, ask, run) : await run();
    if (own && r === null) return false;
    const now = (t.view().game.conc || []).find(x => x.id === c.id);
    if (!now || !r || !r.ok || !Number.isInteger(r.total)) { if (now) { failed.add(c.id); t.emit('state'); } return false; }
    const total = r.total >= now.dc ? r.total : r.total + boost(t, now.key, now.dc - r.total);   // MD-28
    if (own) sayRoll(ask, total, `${logNamer(g)(now.key)} ${total >= now.dc ? 'keeps' : 'loses'} concentration, rolled ${total}`);
    return answerConc(t, now, {ok: total >= now.dc, total}, pd);
  } catch (e) { console.warn('concentration save', e); failed.add(c.id); t.emit('state'); return false; } finally { busy.delete(c.id); }
}
/** Every tick, on every device. */
export function tickConc(t, g, isDM, pd) {
  if (g.halt || !pd || !pd.charOps) return;
  for (const c of ((pd.bag && pd.bag.characters) || [])) {   // MD-121: whoever is stunned, paralysed or otherwise helpless holds no spell (SRD: Concentration)
    const key = 'c:' + c.id, spell = spellOn(c), how = spell && entryOf(g, key) && isHeld(t, g, {key}) ? helpless(g, key) : ''; if (!how) continue;
    pd.charOps.setConcentration(c.id, ''); pd.save(); try { pd.refreshSheet && pd.refreshSheet(); } catch {}
    const w = `is ${how} and loses ${spell}`; t.submit('g/elog', {key, text: `${nameOf(g, key)} ${w}.`, ev: {k: 'talk', a: key, w}});
  }
  for (const c of g.conc || []) {
    if (busy.has(c.id) || !isHeld(t, g, c)) continue;
    const ch = sheetOfKey(pd, c);
    if (!entryOf(g, c.key) && !isDM) continue;
    if (!ch || !spellOn(ch) || (ch.hp && (ch.hp.cur ?? ch.hp.max) <= 0)) { t.submit('g/concres', {id: c.id, drop: true}); continue; }
    if (c.ok !== undefined) answerConc(t, c, {ok: c.ok, total: c.total}, pd);
    else if (byBot(g, c) && !failed.has(c.id) && !(isDM && manual(t))) rollConc(t, c, pd);
  }
}
/** The question: the holder's Roll; the DM, looking at another device's, can mark it. Bots' are never asked. */
export function renderConc({table: t, g, isDM, $}) {
  const pd = host(), list = (g.conc || []).filter(c => c.ok === undefined && (!byBot(g, c) || failed.has(c.id)) && (isHeld(t, g, c) || isDM));
  return list.map(c => {
    const mine = isHeld(t, g, c), who = nameOf(g, c.key), spell = mine ? spellOn(sheetOfKey(pd, c)) : '';
    const mark = (label, ok) => $('button', {type: 'button', class: 'small', onclick: () => answerConc(t, c, {ok}, pd)}, label);
    return $('div', Object.assign({class: 'card', 'data-conc': c.id, 'data-qk': 'conc:' + c.id}, mine ? {'data-pending': ''} : {'data-status': ''}),
      $('p', {class: 'qline'}, mine ? `${who}: Constitution save, DC ${c.dc}, to keep ${spell || 'concentration'}.` : `${who}'s concentration save, DC ${c.dc}.`),
      $('div', {class: 'row'}, ...(mine && !failed.has(c.id) ? [$('button', {type: 'button', class: 'small primary', onclick: () => rollConc(t, c, pd)}, 'Roll')] : [mark('Kept', true), mark('Lost', false)])));
  });
}
