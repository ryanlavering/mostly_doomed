/* PD-357: change HP from the table: tap the HP on a row, type a number, tap Damage or Heal. The DM for anyone, a player for their own character.
   A sheet on this device goes through the sheet's own rules (concentration, Relentless Endurance, killed outright); a character on another device gets the usual one-tap prompt there. */
import { undoPoint } from './undo.js';
import { hurt, entryOf } from './botrun.js';
import { tellStands, tellLops } from './hardy.js';
import { isMonsterKey } from './encounter.js';
import { isAlly } from './npc.js';
import { nameOf } from './now.js';
import { noHealing } from './stance.js';
import { healRule } from './allow.js';
import { noted } from './events.js';
import { isMine } from './owners.js';
import { inHand } from './hand.js';

const state = { open: null };
/** PD-462: the editor is open as soon as a foe's card is. */
export const openHp = k => { state.open = k; };
const sheetOf = (g, k, pd, me, isDM) => { const e = entryOf(g, k); return e && (e[1].seat ? isDM : isMine(g, me, e[1])) ? ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === k.slice(2)) || null : null; };
const rowOf = (k, pd) => ((pd && pd.bag && pd.bag.init && pd.bag.init.rows) || []).find(r => r.name === k.slice(2));
/** {cur, max} as this person may see it, or null. */
export function hpOf(g, k, pd, me, isDM) {
  if (isAlly(k)) return ((g.npcs || {})[k] || {}).hp || null;
  if (isMonsterKey(k)) { const r = isDM && rowOf(k, pd); return r && r.hp ? { cur: r.hp.cur, max: r.hp.max } : null; }
  const ch = sheetOf(g, k, pd, me, isDM), e = entryOf(g, k), hp = ch && ch.hp ? { max: ch.hp.max, cur: ch.hp.cur ?? ch.hp.max } : e && e[1].card.hp; return hp && hp.max ? hp : null;
}
/** PD-429: how full a row's background is and which colour: green above half, amber at half or less, red at a quarter or less. */
export function hpBar(hp) {
  if (!hp || !(hp.max > 0)) return null;
  const f = Math.max(0, Math.min(1, hp.cur / hp.max));
  return { pct: Math.round(f * 100), tone: f > 0.5 ? 'ok' : f > 0.25 ? 'half' : 'low' };
}
const ROUGH = { healthy: [3, 'ok'], bloodied: [2, 'half'], critical: [1, 'low'] };
/** PD-442: the small bar on a token during a fight, or null. {f: how full 0..1, tone} where this person may see the hit points; for a monster on a player's device only its public health band, as {of: 3, n: thirds filled, tone}. */
export function tokenBar(g, k, pd, me, isDM) {
  if (!g.enc || g.enc.phase !== 'combat' || (isMonsterKey(k) && g.enc.down && g.enc.down[k])) return null;
  const row = !isDM && isMonsterKey(k) ? ((g.proj && g.proj.rows) || []).find(r => r.name === k.slice(2)) : null, b = hpBar(row ? row.hp : hpOf(g, k, pd, me, isDM));
  if (b) return { f: b.pct / 100, tone: b.tone };
  const r = row && Object.hasOwn(ROUGH, row.band) ? ROUGH[row.band] : null; return r ? { of: 3, n: r[0], tone: r[1] } : null;
}
export const mayChange = (g, k, me, isDM) => isDM || inHand(g, me, k);
/** Apply `n` damage or healing. `quiet`: part of a bigger step (PD-465), which has its own Undo point.
     Returns the line for the event list, or '' when nothing was done. With `tell`, damage that fells somebody is told through it before the fall itself, and nothing is returned. */
export function changeHp(t, g, k, kind, n, pd, isDM, tell = null, quiet = false, bane = undefined) {   // bane: hardy.js, left out for a number set by hand
  const me = t.view().me; if (!Number.isInteger(n) || n < 1 || n > 999 || !['damage', 'heal'].includes(kind) || !mayChange(g, k, me, isDM)) return '';
  if (!quiet) undoPoint(t, 'hp', `${kind === 'heal' ? 'heal' : 'damage'} ${nameOf(g, k)}`, k);   // PD-464
  const who = nameOf(g, k), word = kind === 'heal' ? (isMonsterKey(k) && healRule(g) !== 'number' ? 'looks better' : `regains ${n} HP`) : `takes ${n} damage`, inOrder = g.enc && g.enc.phase === 'combat' && g.enc.order.includes(k), away = k[0] === 'c' && !sheetOf(g, k, pd, me, isDM);
  if (kind === 'heal' && ((g.dying || {})[k] || {}).st === 'dead') return `${who}: healing does nothing.`;   // only the DM brings the dead back, on purpose (run 11 friction 025)
  if (kind === 'heal' && noHealing(g, k)) return `${who} cannot regain HP yet (Chill Touch).`;
  if (away) { t.submit('g/fx', { key: k, ...(kind === 'heal' ? { heal: n } : { dmg: n }), label: `${who} ${word}` }); return `${who} ${word} (their player taps to apply it).`; }
  if (kind === 'heal') {
    if (isAlly(k)) t.submit('g/npc', { key: k, heal: n });
    else if (isMonsterKey(k)) { const r = rowOf(k, pd); if (!r || !r.hp) return ''; r.hp.cur = Math.min(r.hp.max, r.hp.cur + n); if (r.hp.cur > 0) delete r.dead; pd.save(); if (healRule(g) === 'none') return ''; }
    else { const r = pd.charOps.hp(k.slice(2), 'heal', n); if (!(r && r.ok)) return ''; pd.save(); }
    return `${who} ${word}.`;
  }
  const h = hurt(g, k, n, pd, t, isDM, false, bane); if (h.stood) tellStands(t, k); tellLops(t, k);
  const falls = h.down && isDM && (inOrder ? !g.enc.down[k] : k[0] === 'c' && !!g.pos[k] && !(g.dying && g.dying[k])), line = `${who} ${word}${h.note || (h.dead && isDM && !falls ? ', which kills outright' : '')}.`;
  if (falls && tell) tell(line);
  if (falls) t.submit('g/down', { key: k, ...(h.dead ? { dead: true } : {}) });
  return falls && tell ? '' : line;
}
/** The DM brings a dead character back to life (Revivify, a kind ruling): on their feet with 1 HP unless the sheet already has more. */
export function bringBack(t, g, k, pd) {
  const live = { ...g, dying: Object.fromEntries(Object.entries(g.dying || {}).filter(([x]) => x !== k)) }, hp = hpOf(g, k, pd, t.view().me, true);
  if (!hp || hp.cur <= 0) changeHp(t, live, k, 'heal', 1, pd, true);
  t.submit('g/revive', { key: k, life: true });
}
/** The HP button for a row, and (when tapped) the editor that goes under it: [button|null, editor|null]. */
export function hpControl({ table: t, g, me, isDM, pd, $ }, k) {
  const hp = hpOf(g, k, pd, me, isDM); if (!hp) return [null, null];
  const text = `${hp.cur}/${hp.max} HP`, who = nameOf(g, k); if (!mayChange(g, k, me, isDM)) return [$('span', { class: 'st' }, text), null];
  const open = state.open === k, set = v => { state.open = v; t.emit('state'); };
  const btn = $('button', { class: 'small', 'data-hp': k, 'aria-expanded': String(open), 'aria-label': `${who}: ${text}. Change`, onclick: () => { set(open ? null : k); const i = document.querySelector('#tabledrawer [data-hpedit] input'); if (i) i.focus({ preventScroll: true }); } }, text);
  if (!open) return [btn, null];
  const inp = $('input', { type: 'number', inputmode: 'numeric', min: '1', max: '999', placeholder: 'How much', 'aria-label': `Amount for ${who}`, 'data-keep': 'hp:' + k, style: 'width:7em' });
  const go = kind => { const n = Number(inp.value); if (!Number.isInteger(n) || n < 1 || n > 999) { inp.focus(); return; } inp.value = ''; const tell = text => { if (!(text && isDM && g.enc)) return; const ev = kind === 'damage' && / takes \d+ damage/.test(text) ? { k: 'hurt', t: k, n, x: text } : kind === 'heal' && / (regains \d+ HP|looks better)/.test(text) ? { k: 'heal', t: k, n, x: text } : undefined, was = hpOf(t.view().game, k, pd, me, isDM);   // PD-459
    noted(t, was ? `${nameOf(t.view().game, k)}: ${was.cur} HP now.` : '', () => t.submit('g/elog', { text, ...(ev ? { ev } : {}) })); }; tell(changeHp(t, t.view().game, k, kind, n, pd, isDM, tell)); set(null); };
  return [btn, $('div', { class: 'row', 'data-hpedit': k }, inp, $('button', { class: 'small', onclick: () => go('damage') }, 'Damage'), $('button', { class: 'small', onclick: () => go('heal') }, 'Heal'))];
}
