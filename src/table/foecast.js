/* MD-167: monsters cast the spells of their stat block (threat.spells). Slots and daily spells do not come back while the game lasts: a caster rarely lives to see the next day.
   What it has used, and what it concentrates on, is the DM's to know: it is kept on the creature's row of the tracker (`cast`: {level or name: how many}, `holds`: {spell, cond, on, hp}), never in the table's state. */
import { kindName } from './kinds.js';   // MD-285
import { rulesetOfTable } from '../rulesets/table.js';
import { isMonsterKey, isOut } from './encounter.js';
import { helpless, condsIn } from './stance.js';
import { rowOf } from './breath.js';
import { mayReact } from './offturn.js';
import { distOf, gap, clear } from './range.js';
import { changeHp } from './hppane.js';
import { healRule } from './allow.js';
import { spellsOn, spellDie } from './boons.js';
import { mires } from './mire.js';

const loose = new Map();   // for a creature without a row
const keep = (key, pd) => { const r = rowOf(key, pd); if (r) return r; if (!loose.has(key)) loose.set(key, {}); return loose.get(key); };
/** `up` dice more for each level above the spell's own. */
const higher = (s, n) => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(s.dmg || ''), k = Math.floor((s.up || 0) * n); if (!m || !k) return s.dmg; const plus = +(m[3] || 0) + (s.plus || 0) * k; return `${+m[1] + k}d${m[2]}${plus ? (plus > 0 ? '+' : '') + plus : ''}`; };
/** What it can cast now, each with the lowest slot there is for it (`at`) and what that costs (`pay`: '' = nothing). */
export function foeSpells(g, key, pd) {
  const S = isMonsterKey(key) && rulesetOfTable(g).threat.spells(kindName(g, key)); if (!S) return [];
  const row = keep(key, pd), used = row.cast || {}, out = [];
  for (const s of S.list) {
    if (s.conc && row.holds && (s.boon || !row.holds.boon)) continue;   // MD-231: it lets go of a shield of faith to hold somebody
    let at = s.level, pay = ''; if (s.day) { if ((used[s.name] | 0) >= s.day) continue; pay = s.name; }
    else if (s.level) { at = Object.keys(S.slots || {}).map(Number).sort((a, b) => a - b).find(n => n >= s.level && (used[n] | 0) < S.slots[n]); if (!at) continue; pay = String(at); }
    out.push({ ...s, at, pay, ...(s.dmg ? { dmg: higher(s, at - s.level) } : {}), ...(['attack', 'blade'].includes(s.kind) ? { bonus: S.hit } : s.save ? { dc: S.dc } : {}) });
  }
  return out;
}
/** Used up. False when it had none left. */
export function spendSpell(g, key, s, pd) {
  if (!foeSpells(g, key, pd).some(x => x.name === s.name && x.pay === s.pay)) return false;
  if (s.pay) { const row = keep(key, pd); row.cast = { ...row.cast, [s.pay]: ((row.cast || {})[s.pay] | 0) + 1 }; try { pd.save(); } catch {} }
  return true;
}
/** MD-217: the Shield spell, thrown up with the reaction against a hit that it turns into a miss: +5 AC until its next turn. True when it is up. */
export function throwShield(t, key, pd) {
  const g = t.view().game, S = isMonsterKey(key) && rulesetOfTable(g).threat.spells(kindName(g, key)); if (!S || !S.shield || !mayReact(g, key)) return false;
  const row = keep(key, pd), used = row.cast || {}, pay = typeof S.shield === 'number' ? (used.Shield | 0) < S.shield && 'Shield' : Object.keys(S.slots).map(Number).sort((a, b) => a - b).find(n => (used[n] | 0) < S.slots[n]);
  if (!pay || !t.submit('g/boon', { key, name: 'shield', on: [key] })) return false; row.cast = { ...used, [pay]: (used[pay] | 0) + 1 }; try { pd.save(); } catch {} return true;
}
/** A spell that rolls to hit, as an attack (botrun.js): no part of a Multiattack. */
export const asAttack = s => ({ key: 'spell:' + s.name, label: s.name, spell: true, ranged: !s.touch, reach: 5, range: s.touch ? 0 : s.range, long: 0, bonus: s.bonus, dmg: s.dmg, type: s.type, cast: s });
/** MD-196: Cure Wounds does nothing for undead and constructs. The friends of `key` it helps, itself among them. */
export const mendable = (g, key, pd) => Object.keys(g.pos).filter(k => isMonsterKey(k) && !isOut(g, k) && !['undead', 'construct'].includes((pd.monsterInfo(k.slice(2).replace(/\s+\d+$/, '')) || {}).kind));
/** The healing lands: on the DM's device, and told as the house rule on a monster's healing says. */
export function mendFoe(t, key, on, n, pd) {
  const line = changeHp(t, t.view().game, on, 'heal', n, pd, true, null, true), number = healRule(t.view().game) === 'number';
  if (line) t.submit('g/elog', { text: line, ev: { k: 'heal', a: key, t: on, ...(number ? { n } : {}), x: line } });
}
/** MD-196: the weapon of force it has in the air (a hero's is only remembered while the page is open; {name, x, y, dmg, type, bonus, fly}), or null. `end` = the last round it strikes in. */
export function bladeOf(g, key, pd) { const b = keep(key, pd).blade; return b && g.enc && b.fight === (g.combats | 0) && g.enc.round <= b.end && (!b.own || (pd.attacksOf(key.slice(2)) || []).some(a => a.key === b.own.key)) ? b : null; }
const bladeAttack = b => b.own ? { ...b.own, slot: undefined, paid: true, ranged: false, reach: 999 } : ({ key: 'spell:' + b.name, label: b.name, spell: true, ranged: false, reach: 999, range: 0, long: 0, bonus: b.bonus, dmg: b.dmg, type: b.type });
const bladeAims = (g, key, foes, focus) => foes.map(k => ({ k, d: gap(g.pos[key], g.pos[k], distOf(g)) })).filter(x => !isOut(g, x.k) && clear(g.map, g.pos[key], g.pos[x.k], distOf(g))).sort((a, b) => (b.k === focus) - (a.k === focus) || a.d - b.d || (a.k < b.k ? -1 : 1));
/** MD-197: a hero's Spiritual Weapon, from the sheet: struck with by the sheet's own attack row, and one slot is left for healing. */
function ownBlade(key, pd) {
  const s = key[0] === 'c' && pd.spellsOf ? (pd.spellsOf(key.slice(2)) || []).find(s => s.blade && !s.innate && s.slots.length) : null, a = s && (pd.attacksOf(key.slice(2)) || []).find(a => a.key === s.blade.key), hf = s && pd.healFor ? pd.healFor(key.slice(2)) : null;
  return a && !(hf && hf.kind === 'slot' && hf.left < 2) ? { name: s.name, id: s.id, at: s.slots[0], range: s.range, own: a, type: a.type, bonus: a.bonus, ...s.blade } : null;
}
/** Whom the weapon strikes this turn: {target, spell?: cast it for this}, or null. */
export function bladeAim(g, key, foes, pd, focus = '') {
  const b = bladeOf(g, key, pd), aims = g.map && g.pos[key] ? bladeAims(g, key, foes, focus) : [];
  if (b) { const x = aims.find(x => gap({ x: b.x, y: b.y }, g.pos[x.k], distOf(g)) <= b.fly + 5); return x ? { target: x.k } : null; }
  const spell = foeSpells(g, key, pd).find(s => s.kind === 'blade') || ownBlade(key, pd), x = spell && aims.find(x => x.d <= spell.range + 5); return x ? { target: x.k, spell } : null;
}
/* MD-213: a hero has no row in the tracker, so their weapon is kept on this device: a reloaded page finds it where it was. Of this fight only (bladeOf). */
const BLADES = 'md.table.blade.'; let bladesOf = null;
const roomOf = t => (t.meta && t.meta.roomId) || '';
function keepBlades(t) { try { const l = [...loose].filter(([k, x]) => k[0] === 'c' && x.blade).map(([k, x]) => [k, x.blade]); if (l.length) localStorage.setItem(BLADES + roomOf(t), JSON.stringify(l)); else localStorage.removeItem(BLADES + roomOf(t)); } catch { /* private mode */ } }
function readBlades(t) {
  if (bladesOf === roomOf(t)) return; bladesOf = roomOf(t);
  try { for (const [k, b] of JSON.parse(localStorage.getItem(BLADES + bladesOf) || '[]')) if (typeof k === 'string' && k[0] === 'c' && b && b.own && ['x', 'y', 'fly', 'fight', 'end'].every(n => Number.isInteger(b[n])) && !(loose.get(k) || {}).blade) loose.set(k, { ...loose.get(k), blade: b }); } catch { /* nothing kept */ }
}
/** Its bonus action: cast it where there is none yet, then strike with it. The attack for botrun.js, or null. */
export function swingBlade(t, key, aim, pd) {
  const g = t.view().game, row = keep(key, pd), at = g.pos[aim.target], s = aim.spell; if (!at || isOut(g, aim.target)) return null;
  if (s) {
    const paid = s.own ? pd.castNow(key.slice(2), s.id, s.at) : { ok: spendSpell(g, key, s, pd), level: s.at };
    if (!paid || !paid.ok || !t.submit('g/cast', { key, name: s.name, time: 'bonus', level: paid.level, ...(s.own ? {} : { innate: true }) })) return null;
    row.blade = { name: s.name, ...(s.own ? { own: { ...s.own, ...(s.per && paid.level >= 2 + s.per ? { plus: [...(s.own.plus || []), { damage: s.more.replace(/^\d+/, n => n * Math.floor((paid.level - 2) / s.per)), type: s.type, why: `level ${paid.level} slot` }] } : {}) } } : { dmg: s.dmg }), type: s.type, bonus: s.bonus, fly: s.fly, fight: g.combats | 0, end: g.enc.round + s.lasts - 1 };
  } else if (!bladeOf(g, key, pd)) return null;
  Object.assign(row.blade, { x: at.x, y: at.y }); try { pd.save(); } catch {} if (row.blade.own) keepBlades(t); return bladeAttack(row.blade);
}
/** It concentrates from now on. */
export function holdOn(key, s, on, pd) { const row = keep(key, pd); row.holds = { spell: s.name, cond: s.cond || '', ...(s.boon ? { boon: s.boon } : {}), on, hp: row.hp ? row.hp.cur : 0 }; try { pd.save(); } catch {} }
/** MD-231: whom its spell is on: a Bless, vines. */
const blessedBy = (g, key, boon) => Object.keys(g.boons || {}).filter(k => (spellsOn(g, k)[boon] || {}).by === key);
/** MD-231: a spell on its friends, with its slot: Bless for the action, Shield of Faith for the bonus action. False when it cannot. */
export function favour(t, key, s, on, pd) {
  const g = t.view().game, to = on.filter(k => g.pos[k] && !isOut(g, k)); if (!to.length || !spendSpell(g, key, s, pd) || !t.submit('g/cast', { key, name: s.name, time: s.time || 'action', level: s.at, innate: true })) return false;
  if (t.submit('g/boon', { key, name: s.boon, on: to, ...(s.dmg ? { dc: s.dc, dmg: s.dmg, type: s.type } : {}) })) holdOn(key, s, to[0], pd); return true;
}
/** It gives up the one it concentrates on for another. */
export function letGo(t, key, pd) { const row = keep(key, pd), h = row.holds; if (!h || !h.boon) return; delete row.holds; endBoon(t, key, h.boon); }
/** The spell is over for everybody it is on, and so is the ground it left (MD-232). */
function endBoon(t, key, boon) {
  const g = t.view().game, on = blessedBy(g, key, boon); if (on.length) t.submit('g/boon', { name: boon, on, end: true });
  for (const a of mires(g)) if (a.by === key && a.boon === boon) t.submit('g/boon', { name: boon, area: a.id, end: true });
}
/** Concentration, every tick on the DM's device. Over when the caster is down or helpless, or fails a Constitution save (10, or half of what it took); the spell's condition then ends. Over too when nobody is held any more. */
export async function tickHolds(t, g, pd) {
  readBlades(t); if (!g.enc || g.enc.phase !== 'combat') { let had = false; for (const x of loose.values()) { had = had || !!x.blade; delete x.blade; } if (had) keepBlades(t); }   // MD-197: the fight is over: nothing of it goes into another game
  for (const row of ((pd && pd.bag && pd.bag.init) || {}).rows || []) {
    const h = row.holds, key = 'm:' + row.name; if (!h || row.asks) continue;
    const drop = () => { delete row.holds; try { pd.save(); } catch {} };
    if (!g.enc || g.enc.phase !== 'combat') { drop(); continue; }
    if ((g.tpl || []).some(x => x.by === key && x.spell === h.spell && (h.boon ? x.boon === h.boon : x.on === h.on && x.saves[h.on] === undefined))) continue;   // still to be saved against
    const on = h.boon ? blessedBy(g, key, h.boon) : null; if (on ? !on.length : !condsIn(g, h.on).includes(h.cond)) { drop(); if (on) endBoon(t, key, h.boon); continue; }
    const end = why => { drop(); if (on) endBoon(t, key, h.boon); else t.submit('g/cond', { key: h.on, name: h.cond, on: false }); t.submit('g/elog', { text: `${row.name} ${why} ${h.spell}.`, ev: { k: 'talk', a: key, w: `${why} ${h.spell}` } }); };
    if (row.dead || !g.pos[key] || isOut(g, key) || helpless(g, key)) { end('can no longer keep up'); continue; }
    const cur = row.hp ? row.hp.cur : 0, took = h.hp - cur; if (took <= 0) { h.hp = cur; continue; }
    h.hp = cur; const dc = Math.max(10, Math.floor(took / 2)); Object.defineProperty(row, 'asks', { value: true, configurable: true, enumerable: false });
    try { let r = pd.rollSave && await pd.rollSave(row.name, 'con', { dc }); if (r && !r.ok) r = await pd.rollSave(row.name.replace(/\s+\d+$/, ''), 'con', { dc }); if (r && r.ok && r.pass === false && !(Number.isInteger(r.total) && r.total + spellDie(t.view().game, key) >= dc) && row.holds === h) end('is hurt and loses'); } catch (e) { console.warn('concentration', e); } finally { delete row.asks; }
  }
}
