/* PD-465: one tap on Cast for a spell with an area. The caster's device rolls the damage with the template ({auto, n}); the DM's device rolls the monsters' saves and applies each creature as its save is known;
   a person rolls their own (the card asks as before) and a bot's device rolls the bot's. g.tpl[i].done (g/tplhit) says who has had it, so it lands once, also after a reload or a hand-over.
   The saves, the damage after resistance and the log lines here are the ones the card's own buttons use (tablepane.js, spellpane.js): there is no second rules path. */
import { keepsMire } from './mire.js';   // MD-209
import { allySave, isAlly } from './npc.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { saveHow, saveCover, tollOn } from './stance.js';
import { botKey, entryOf, rollDice, shrugged } from './botrun.js';
import { changeHp } from './hppane.js';
import { takes, savedAs, areaFor } from './burst.js';
import { soakOf, boostSave, payActs } from './powers.js';
import { swallowsOf } from './conds.js';
import { sweepOf } from './gullet.js';
import { spellDie, spellsOn, drowsy, BOONS } from './boons.js';
import { throwShield } from './foecast.js';
import { shove } from './shove.js';
import { crNum } from '../map/scene.js';
import { resultOn } from './result.js';
import { isMonsterKey } from './encounter.js';
import { nameOf } from './now.js';
import { undoPoint } from './undo.js';
import { cuts, splitUp } from './split.js';
import { marks } from './hardy.js';
import { gutHurt } from './gutrun.js';
import { warded, sureSave } from './wards.js';
import { manual, playsItself } from './decide.js';
import { stripNote } from './nowpane.js';
import { inHand } from './hand.js';
import { ownRoll, sayRoll, throwsOwn } from './ownroll.js';
import { harmWord } from './spells.js';
import { lineText, logNamer } from './events.js';
import { sidesOfRoll, throwable } from './owndice.js';

const busy = new Set(), failed = new Set(), noted = new Set();
const tagOf = (x, k) => `${x.id}|${k}`;
export const rollFailed = x => x.hits.some(k => x.saves[k] === undefined && failed.has(tagOf(x, k)));

/** Lay the template of a cast: the damage is rolled here, once, on the caster's device. */
export function castTemplate(t, d, rng = Math.random) { t.submit('g/tpl', { ...d, auto: true, ...(d.dmg ? { n: rollDice(d.dmg, rng) } : {}) }); }
/** One roll of damage `n` for each of `on` (MD-141: Electric Arc hits two): a card of its own for everybody, so each saves for themselves. */
export function castAt(t, d, on, n) { for (const k of on) { const p = t.view().game.pos[k]; if (p) t.submit('g/tpl', { ...areaFor(p, { r: 0 }), ...d, on: k, auto: true, n }); } }
/** MD-184: a legendary area (offturn.js legendDue) is laid on the DM's device, and resolves itself. */
export function layLegend(t, { key, area: A, on }, rng = Math.random) {
  const d = { by: key, spell: A.name, save: A.save, dc: A.dc, ...(A.dmg ? { dmg: A.dmg, type: A.type, half: !!A.half } : {}), ...(A.prone ? { prone: true } : {}), ...(A.cond ? { cond: A.cond, again: !!A.again, ...(A.lasts ? { lasts: A.lasts } : {}) } : {}) };
  if (A.picks && A.picks < 9) castAt(t, { ...d, ...(A.once ? { aura: `${A.name}|${key}`, spares: true } : {}) }, on, A.dmg ? rollDice(A.dmg, rng) : undefined); else castTemplate(t, { ...areaFor(t.view().game.pos[key], { r: A.r }), ...d, among: on }, rng);
}
/** MD-187: a cube flows over whoever is in its way: its action, and a save for each. True when it did. */
export function laySweep(t, key, rng = Math.random) {
  const g = t.view().game, W = (swallowsOf(g, key) || {}).sweep, on = W ? sweepOf(g, key) : []; if (!on.length || !payActs(g, key, 1) || !t.submit('g/cast', { key, name: 'Engulf', time: 'action', level: 0, breath: true })) return false;
  castAt(t, { by: key, spell: 'Engulf', save: W.save, dc: W.dc, dmg: W.dmg, type: 'acid', half: false, swallow: true }, on, rollDice(W.dmg, rng)); return true;
}
/** MD-88: a person's own spell: laid down first, then its damage dice are thrown. Taken back, or the mat gone, the card keeps offering the roll; the spell is never lost. Rolled for you: as castTemplate. */
export function castOwn(t, d) {
  if (!d.dmg || !throwsOwn(t, t.view().game, d.by) || !throwable(sidesOfRoll(d.dmg))) return castTemplate(t, d);
  const had = new Set((t.view().game.tpl || []).map(x => x.id)); if (!t.submit('g/tpl', { ...d, auto: true })) return; const x = (t.view().game.tpl || []).find(y => !had.has(y.id) && y.spell === d.spell); if (x) throwDamage(t, x);
}
export const throwDamage = (t, x) => ownRoll(t, { key: x.by || '', title: `${x.by ? nameOf(t.view().game, x.by) + ': ' : ''}${x.spell}`, sub: `${x.dmg} ${harmWord(x)}`, means: n => `${x.spell}, ${n} ${harmWord(x)}`, dice: sidesOfRoll(x.dmg), back: true, anyTurn: true,
  alive: now => (now.tpl || []).some(y => y.id === x.id && y.n === undefined) }, rng => { const n = rollDice(x.dmg, rng); t.submit('g/tpldmg', { id: x.id, n }); return n; });
/** The DM's own area with a name (a monster's or a bot's spell, set up by hand): the same path, and its own Undo point. */
export function dmCast(t, d) { undoPoint(t, 'spell', d.spell, d.by || null); castTemplate(t, d); }

/** One target's save against the template: an ally's from its own numbers, else the app's. */
export async function rollSaveFor(g, pd, x, k, t = null) {   // t: this person's tap, so the die may be theirs to throw (MD-16); {cancelled} = not rolled
  const r = await plainSave(g, pd, x, k, t), n = r && r.ok && Number.isInteger(r.total) ? spellDie(g, k) + saveCover(g, x, k) - tollOn(g, k, 'save', x.save) : 0;   // MD-50: Bless and Bane on whoever has no sheet; MD-113
  return sureSave(g, k, x, n ? { ...r, total: r.total + n, pass: x.dc ? rulesetOfTable(g).check.meets(r.total + n, x.dc) : r.pass } : r, pd, d => rollDice(d, () => .5));
}
/** The save is settled (inspiration and all): said under the mat when its die was thrown (`r0.ask`). */
export const saySave = (g, k, r0, r, x) => { if (r0 && r0.ask && r && Number.isInteger(r.total)) sayRoll(r0.ask, r.total, typeof r.pass !== 'boolean' ? '' : `${lineText({ k: r.pass ? 'save' : 'burn', t: k, w: r.pass ? '' : 'failed', x: x.spell ? `${x.spell}:` : '' }, logNamer(g))}, rolled ${r.total}`); };
/** What the mat says of a save. A player is told a character's DC, never a monster's (as on the save card). */
export const saveWords = (x, isDM) => `${x.spell || 'Area'}${x.dc && (isDM || (x.by && x.by[0] === 'c')) ? `, DC ${x.dc}` : ''}`;
/** ", +2 for cover", or ''. */
export const coverWords = (g, x, k) => { const n = x.save ? saveCover(g, x, k) : 0; return n ? `, +${n} for cover` : ''; };
async function plainSave(g, pd, x, k, t) {
  const nm = k.slice(2), how = { ...saveHow(g, k, x.save), ...(warded(g, k, x) || x.adv ? { adv: true } : {}) };
  if (isAlly(k) && x.dc) return allySave((g.npcs || {})[k], x.dc, !!how.adv, Math.random, g);
  const own = t && pd.diceFor && throwsOwn(t, g, k, true) ? pd.diceFor(nm, 'save:' + String(x.save).toLowerCase(), how) : null;
  if (own) { const ask = { key: k, title: `${nameOf(g, k)}: ${String(x.save).toUpperCase()} save`, sub: saveWords(x, (g.dm || t.view().host) === t.view().me) + coverWords(g, x, k), dice: own.dice, back: false, save: true, anyTurn: true,
    alive: now => (now.tpl || []).some(y => y.id === x.id && y.saves[k] === undefined) }, r = await ownRoll(t, ask, () => pd.rollSave(nm, x.save, { dc: x.dc, ...how })); return r ? { ...r, ask } : { ok: false, cancelled: true }; }
  let r = await pd.rollSave(nm, x.save, { dc: x.dc, ...how });
  if (r && !r.ok && k[0] === 'm' && /\s+\d+$/.test(nm)) r = await pd.rollSave(nm.replace(/\s+\d+$/, ''), x.save, { dc: x.dc, ...how });   // pack copies are "Goblin 1", "Goblin 2": roll as the base monster (run 6 P2)
  return r;
}
/** MD-206: whom Sleep puts to sleep, worked out once for each cast on the DM's device: not the undead, whoever cannot be charmed or put to sleep, an elf, or somebody asleep already. */
const slept = new Map();
function sleepers(g, x, all, pd) {
  if (slept.has(x.id)) return slept.get(x.id);
  const list = x.hits.map(k => {
    const id = k.slice(2), info = k[0] === 'm' ? (pd.monsterInfo && pd.monsterInfo(id.replace(/\s+\d+$/, ''))) || {} : {}, ch = k[0] === 'c' && (pd.bag.characters || []).find(c => c.id === id), card = k[0] === 'c' ? ((entryOf(g, k) || [0, {}])[1] || {}).card || {} : {};
    if (spellsOn(g, k).sleep || (g.dying || {})[k] || /undead/.test(info.kind || '') || (info.ignores || []).some(c => ['charmed', 'unconscious'].includes(c)) || /elf/i.test(String((ch && ch.species) || card.species || (k[0] === 'm' ? id : '')))) return null;
    const hp = k[0] === 'm' ? (((pd.bag.init || {}).rows || []).find(r => r.name === id) || {}).hp : k[0] === 'n' ? ((g.npcs || {})[k] || {}).hp : (ch && ch.hp) || card.hp; return hp ? { k, hp: hp.cur ?? hp.max } : null;
  }).filter(y => y && y.hp > 0), on = drowsy(list, all); slept.set(x.id, on); return on;
}
/** What one creature takes from template `x` with `all` damage: told in the log, then applied. Returns the words for the event list. DM's device. */
export function applyHit(t, g, x, k, all, pd) {
  if (x.mend) { if (all) changeHp(t, g, k, 'heal', all, pd, true, null, true); t.submit('g/elog', { text: `${x.spell} reaches ${nameOf(g, k)} too.`, ev: false }); return `${nameOf(g, k)} is healed`; }   // MD-140: how much is not said (healRule)
  if (x.boon === 'sleep') { const yes = sleepers(g, x, all, pd).includes(k); if (yes) t.submit('g/boon', { by: x.by || '', name: 'sleep', on: [k] }); else t.submit('g/elog', { text: `${nameOf(g, k)} stays awake.`, ev: { k: 'save', t: k, w: 'stays awake', x: x.spell } }); return `${nameOf(g, k)} ${yes ? 'falls asleep' : 'stays awake'}`; }
  if (x.spell === BOONS.shield.stops && k[0] === 'm' && (spellsOn(g, k).shield || throwShield(t, k, pd))) { t.submit('g/elog', { text: `${nameOf(g, k)}'s Shield stops ${x.spell}.`, ev: { k: 'save', t: k, w: 'is behind a Shield: nothing gets through', x: x.spell } }); return `${nameOf(g, k)} takes nothing: Shield`; }   // MD-233
  const saved = !!x.save && x.saves[k] === true; let n = x.dmg ? takes(x, all, saved, g, (x.degs || {})[k], k) : undefined, why = '';
  const slips = n !== undefined && n !== takes(x, all, saved, g, (x.degs || {})[k]) ? ' (Evasion)' : '';   // MD-191
  if (n && pd && pd.damageFor && k[0] !== 'n') { const r = pd.damageFor(k[0] === 'm' ? { monster: k.slice(2).replace(/\s+\d+$/, '') } : soakOf(g, k), n, x.type, {}); if (r) { if (r.why === 'immune') shrugged(k, x.type); n = r.applied; why = r.why ? ` (${r.why})` : ''; } }
  why = slips + why;
  const words = `${nameOf(g, k)}${saved ? ' saves' : x.save && x.auto ? ' fails' : ''}${(x.degs || {})[k] ? ((x.degs || {})[k] > 0 ? ' with ease' : ' badly') : ''}${n === undefined ? '' : `${x.auto ? ', ' : ' '}${n}`}${why}`;
  t.submit('g/elog', { text: x.auto ? `${x.spell}: ${words}.`.slice(0, 240) : '', ev: { k: saved ? 'save' : 'burn', ...(x.by ? { a: x.by } : {}), t: k, ...(n === undefined ? {} : { n }), d: (x.rolls || {})[k], ...(saved && n ? { w: 'half' } : !saved && x.save ? { w: 'failed' } : {}), x: x.dmg ? `${x.spell}: ${all} ${x.type}${why}` : x.spell } });   // told before it falls (PD-459)
  gutHurt(g, x.by, k, n, pd); if (n) changeHp(t, t.view().game, k, 'damage', n, pd, true, null, !!x.auto, !!marks(g, k, [x.type]).bane);
  if (x.push && !saved && x.by) shove(t, x.by, k, x.push);   // MD-207
  if (all && x.dmg && !(saved && !x.half) && cuts(k, [x.type])) splitUp(t, k, pd);   // MD-149
  if (x.destroy && !saved && x.save && k[0] === 'm' && crNum(((pd && pd.monsterInfo && pd.monsterInfo(k.slice(2).replace(/\s+\d+$/, ''))) || {}).cr) <= x.destroy) { const r = ((pd.bag.init || {}).rows || []).find(y => y.name === k.slice(2)); changeHp(t, t.view().game, k, 'damage', Math.max(1, (r && r.hp && r.hp.cur) || 1), pd, true, null, true); t.submit('g/elog', { text: `${nameOf(g, k)} is destroyed.`, ev: false }); }   // Destroy Undead (MD-50)
  return words;
}

/** Does a person roll this save? (A character played by nobody, or away, is the DM's to mark.) */
const byPerson = (g, k) => k[0] === 'c' && !((entryOf(g, k) || [0, {}])[1] || {}).bot;
/** Does the result wait for the DM before it counts (PD-425)? Then the card's Apply does it. */
export const castHeld = (g, x, dm) => !!x.dmg && x.hits.length > 0 && resultOn(g, x.by || '', x.a === dm);
/** Is there anything on this card for this person to do or to wait for? An area that resolves itself shows no card otherwise. */
export function castCard(g, x, me, isDM, dm) {
  const open = x.save ? x.hits.filter(k => x.saves[k] === undefined && byPerson(g, k)) : [];
  if (x.auto && x.dmg && x.n === undefined && (x.a === me || isDM)) return true;   // MD-88: its damage is still to be thrown
  if (!isDM) return open.some(k => inHand(g, me, k));
  return castHeld(g, x, dm) || rollFailed(x) || open.length > 0;
}

/** Every tick, on every device: roll what this device rolls, and on the DM's device give each creature its share. `hidden(x)`: names of monsters in the area that the players cannot see. */
export function tickCast(t, g, me, isDM, pd, hidden = () => []) {
  if (g.halt || !pd) return;
  const cur = id => (t.view().game.tpl || []).find(y => y.id === id);
  const byHand = isDM && manual(t);   // MD-35: the DM rolls and applies, line by line
  for (const x of g.tpl || []) {
    if (!x.auto || !x.save) continue;
    for (const k of x.hits) {
      const tag = tagOf(x, k), mine = isMonsterKey(k) || isAlly(k) ? isDM : botKey(g, k, false, me, isDM);
      if (byHand) continue;
      if (x.saves[k] !== undefined || !mine || busy.has(tag) || failed.has(tag) || (!pd.rollSave && !isAlly(k))) continue;
      busy.add(tag);
      const no = e => { if (e) console.warn('area save', e); if (playsItself(t)) { const now = cur(x.id), n = rollDice('1d20'); if (now && now.saves[k] === undefined) t.submit('g/tplsave', { id: x.id, key: k, ...savedAs(g, { total: n, die: n }, x.dc) }); return; } failed.add(tag); t.emit('state'); };   // Full auto asks nobody: a plain d20   // the card stays: Saved or Failed by hand
      Promise.resolve().then(() => rollSaveFor(t.view().game, pd, x, k)).then(r0 => {
        const now = cur(x.id); if (!now || now.saves[k] !== undefined) return;
        const r = boostSave(t, k, r0, x.dc);
        if (r && r.ok && typeof r.pass === 'boolean') { const s = savedAs(t.view().game, r, x.dc, x); if (s.spared && (!s.ok || x.leaves)) shrugged(k, x.leaves || x.cond || 'prone'); t.submit('g/tplsave', { id: x.id, key: k, ...s }); } else no();
      }).catch(no).finally(() => busy.delete(tag));
    }
  }
  if (!isDM) return;
  const dm = g.dm || t.view().host;
  for (const x of g.tpl || []) {
    if (!x.auto) continue;
    if (!noted.has(x.id)) { noted.add(x.id); const h = hidden(x); if (h.length) stripNote(t, `Also in the area, hidden from players and not tracked: ${h.join(', ')}. Roll ${h.length > 1 ? 'their' : 'its'} save yourself.`); }
    if (!x.hits.length) { t.submit('g/tplclose', { id: x.id }); continue; }
    if (byHand || castHeld(g, x, dm) || (x.dmg && x.n === undefined && !(x.save && !x.half && x.hits.every(k => x.saves[k] === true)))) continue;   // everybody saved and there is no half: nothing to throw for
    for (const k of x.hits) {
      if ((x.done || []).includes(k) || (x.save && x.saves[k] === undefined)) continue;
      if (t.submit('g/tplhit', { id: x.id, key: k }) && t.view().game.pos[k]) applyHit(t, t.view().game, x, k, x.n ?? 0, pd);
    }
    if (x.save && BOONS[x.boon] && BOONS[x.boon].table && !BOONS[x.boon].free && x.hits.every(k => x.saves[k] === true) && pd.charOps && x.by && !keepsMire(t.view().game, x.by, x.boon) && !(t.view().game.tpl || []).some(y => y.id !== x.id && y.boon === x.boon && y.by === x.by) && !Object.keys(t.view().game.boons || {}).some(k => (spellsOn(t.view().game, k)[x.boon] || {}).by === x.by)) {   // MD-206: everybody got out of the way: nothing left to concentrate on
      const ch = ((pd.bag || {}).characters || []).find(c => c.id === x.by.slice(2)); if (ch && Object.keys(ch.active || {}).some(a => a.toLowerCase() === 'conc:' + BOONS[x.boon].name.toLowerCase())) { pd.charOps.setConcentration(ch.id, ''); pd.save(); }
    }
  }
}
