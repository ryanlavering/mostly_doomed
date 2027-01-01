/* PD-360: the Award XP card (DM) and the device-side tick that applies XP to characters held by this device. Design: src/table/xp.js. */
import { kindOfName, plainName } from './kinds.js';   // MD-285
import { undoPoint } from './undo.js';
import { host } from './host.js';
import { share, sharers, XP_MAX } from './xp.js';
import { xpGain } from './trail.js';
import { levelUpReady, levelOf, scoreOf, SHEETS, DEFAULT_RULES } from '../characters.js';
import { isMine, guestly } from './owners.js';
import { rulesetOfTable } from '../rulesets/table.js';

const levelsOf = g => Object.values((g && g.cards) || {}).filter(c => !c.away && (!g.award || g.award.cids.includes(c.card.cid))).map(c => Number(c.card.level) || 1);
/** The XP of the fight's foes: {total, unknown}. How it is counted is the rules' (MD-15). */
export const foeXp = (foes, pool, g = null) => { const parts = new Set((((host() || {}).bag || {}).init || { rows: [] }).rows.filter(r => r.part).map(r => r.name)); return rulesetOfTable(g).reward.foeXp(foes.filter(f => !parts.has(f)).map(f => { const k = kindOfName(g, f); return k === plainName(f) ? f : k; }), pool, levelsOf(g)); };   // MD-149: what came off a split ooze brings nothing more

let sure = '';   // the offer the DM tapped Dismiss on once: the second tap gives nobody XP
/** The DM's card while an offer is open: foes, an editable total, the split, one tap to award. */
export function renderXp({ table: t, g, isDM, $ }) {
  const w = g.award; if (!isDM || !w) return null;
  const pd = host() || {}, pool = typeof pd.monsterPool === 'function' ? (() => { try { return pd.monsterPool(); } catch { return []; } })() : [];
  const {total, unknown} = foeXp(w.foes, pool, g), n = sharers(g, w).length;
  const inp = $('input', { type: 'number', inputmode: 'numeric', min: '0', max: String(XP_MAX), step: '1', 'aria-label': 'XP for the fight', 'data-keep': 'xp:' + w.id, value: String(total) });
  const out = $('div', { class: 'st', role: 'status', 'data-xp-split': '' });
  const upd = () => { const v = Number(inp.value); out.textContent = inp.value !== '' && Number.isInteger(v) && v >= 0 && v <= XP_MAX ? `${v} XP, ${share(v, n, g)} each (${n} character${n === 1 ? '' : 's'})` : `Type a whole number from 0 to ${XP_MAX}.`; };
  inp.addEventListener('input', upd); upd(); setTimeout(upd, 0);   // after the drawer put a half-typed value back
  const award = () => { const v = Number(inp.value); if (inp.value === '' || !Number.isInteger(v) || v < 0 || v > XP_MAX) { upd(); return; } inp.value = ''; undoPoint(t, 'xp', 'XP'); t.submit('g/award', { id: w.id, total: v }); };
  return $('div', { class: 'card', 'data-pending': '', 'data-key': 'xp', 'data-qk': 'xp:' + w.id, 'data-nonstop': '' }, $('h2', {}, 'Award XP'),
    $('p', { class: 'muted' }, `${w.foes.length > 4 ? w.foes.slice(0, 4).join(', ') + ` and ${w.foes.length - 4} more` : w.foes.join(', ')} down or fled.`),
    unknown.length ? $('p', { class: 'muted' }, `No XP known for ${unknown.slice(0, 3).join(', ')}${unknown.length > 3 ? '…' : ''}: counted as 0. Type the total if you know it.`) : null,
    $('div', { class: 'row' }, inp, $('span', { class: 'st' }, 'XP')), out,
    $('div', { class: 'row' }, $('button', { class: 'primary', onclick: award }, 'Award XP'), $('button', { class: 'small', onclick: () => { if (sure !== w.id) { sure = w.id; t.emit('state'); return; } sure = ''; t.submit('g/award', { id: w.id, dismiss: true }); } }, sure === w.id ? 'Give no XP?' : 'Dismiss')));
}

/** An XP entry onto the sheet on this device, and saved. */
export function takeXp(pd, f) { const cid = String(f.key).slice(2); try { const n = xpGain(f, pd.charOps.find(cid)); if (n > 0) pd.charOps.addXp(cid, n); pd.save(); } catch {} }
/** In "Full auto" the bots take their levels themselves, between fights: average HP, and an increase goes to the best score that is below 20. The spells a new level has room for are chosen by pd.settle (MD-203). */
export function tickLevels(t, g, pd) {
  if (!pd || !pd.charOps || !g.map || !g.enc || g.enc.phase !== 'free') return;
  for (const c of Object.values(g.cards || {})) {
    const ch = !c.away && c.seat && c.bot && !(g.dying || {})['c:' + c.card.cid] && pd.charOps.find(c.card.cid); if (!ch) continue;
    { const w = pd.settle ? pd.settle(ch.id) : ''; if (w) t.submit('g/elog', { text: `${ch.name} chooses: ${w}.`, ev: { k: 'talk', a: 'c:' + ch.id, w: `chooses ${w}` } }); }   // a bot leaves no choice of its class open
    if (!levelUpReady(ch)) continue;
    const sh = SHEETS[ch.system || DEFAULT_RULES], best = [...sh.abilities].sort((a, b) => scoreOf(ch, b) - scoreOf(ch, a)), a = best.find(k => scoreOf(ch, k) <= 18), asi = sh.asiLevels.includes(levelOf(ch) + 1) && a ? { [a]: 2 } : null;
    const r = pd.charOps.levelUp(ch.id, null, asi); if (r.ok) { pd.save(); t.submit('g/elog', { text: `${ch.name} reaches level ${r.level}.`, ev: { k: 'up', t: 'c:' + ch.id, w: `reaches level ${r.level}` } }); }
  }
}

/** Characters this device holds without a person tapping (seats on the DM device, a bot-played character on its own device) take their prompts at once. The op goes first: only an accepted op applies, so nothing lands twice. */
export function tickFx(t, g, me, isDM, pd) {
  if (!pd || !pd.charOps || typeof pd.charOps.list !== 'function') return;
  const mine = new Set(pd.charOps.list().map(c => c.id));
  for (const f of g.fx || []) {
    if (f.kind !== 'xp') continue;
    const cid = String(f.key).slice(2), en = Object.values(g.cards).find(c => !c.away && c.card.cid === cid);
    if (!en || !mine.has(cid) || !((en.seat && isDM) || (en.bot && isMine(g, me, en)))) continue;
    if (t.submit('g/fxdone', { id: f.id })) { takeXp(pd, f); t.emit('state'); }   // PD-465: drawn again with the XP on the sheet: Wrap up offers the level
  }
}

/** PD-452: at a Just me table where bots play everyone, the XP of a fight is given by itself after a moment, so that watching goes on; the card can still be used first. A foe with no known XP waits for the person. */
let offer = { id: '', at: 0 };
export function tickAward(t, g, solo, wait = 5000, alone = false) {   // alone: Full auto, nobody to fill in the XP of a foe that has none known: what is known is given (MD-285)
  const w = g.award, out = !!(((g.orders || {}).go || {}).dir || (g.orders || {}).place); if (!w || !solo || (!out && Object.values(g.cards).some(c => !c.away && !c.bot && !guestly(g, c)))) return;   // MD-156: told to leave, they take it with them
  if (offer.id !== w.id) { offer = { id: w.id, at: Date.now() }; return; } if (Date.now() - offer.at < (out ? Math.min(wait, 600) : wait)) return;
  const el = typeof document !== 'undefined' && document.activeElement; if (el && el.closest && el.closest('[data-key="xp"]')) return;
  let pool = []; try { pool = host().monsterPool(); } catch {} const { total, unknown } = foeXp(w.foes, pool, g); if (!unknown.length || alone) t.submit('g/award', unknown.length && !total ? { id: w.id, dismiss: true } : { id: w.id, total });
}
