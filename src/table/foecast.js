/* MD-167: monsters cast the spells of their stat block (threat.spells). Slots and daily spells do not come back while the game lasts: a caster rarely lives to see the next day.
   What it has used, and what it concentrates on, is the DM's to know: it is kept on the creature's row of the tracker (`cast`: {level or name: how many}, `holds`: {spell, cond, on, hp}), never in the table's state. */
import { rulesetOfTable } from '../rulesets/table.js';
import { isMonsterKey, isOut } from './encounter.js';
import { helpless, condsIn } from './stance.js';
import { rowOf } from './breath.js';

const loose = new Map();   // for a creature without a row
const keep = (key, pd) => { const r = rowOf(key, pd); if (r) return r; if (!loose.has(key)) loose.set(key, {}); return loose.get(key); };
/** `up` dice more for each level above the spell's own. */
const higher = (s, n) => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(s.dmg || ''), k = (s.up || 0) * n; if (!m || !k) return s.dmg; const plus = +(m[3] || 0) + (s.plus || 0) * k; return `${+m[1] + k}d${m[2]}${plus ? (plus > 0 ? '+' : '') + plus : ''}`; };
/** What it can cast now, each with the lowest slot there is for it (`at`) and what that costs (`pay`: '' = nothing). */
export function foeSpells(g, key, pd) {
  const S = isMonsterKey(key) && rulesetOfTable(g).threat.spells(key.slice(2).replace(/\s+\d+$/, '')); if (!S) return [];
  const row = keep(key, pd), used = row.cast || {}, out = [];
  for (const s of S.list) {
    if (s.conc && row.holds) continue;
    let at = s.level, pay = ''; if (s.day) { if ((used[s.name] | 0) >= s.day) continue; pay = s.name; }
    else if (s.level) { at = Object.keys(S.slots || {}).map(Number).sort((a, b) => a - b).find(n => n >= s.level && (used[n] | 0) < S.slots[n]); if (!at) continue; pay = String(at); }
    out.push({ ...s, at, pay, ...(s.dmg ? { dmg: higher(s, at - s.level) } : {}), ...(s.kind === 'attack' ? { bonus: S.hit } : s.save ? { dc: S.dc } : {}) });
  }
  return out;
}
/** Used up. False when it had none left. */
export function spendSpell(g, key, s, pd) {
  if (!foeSpells(g, key, pd).some(x => x.name === s.name && x.pay === s.pay)) return false;
  if (s.pay) { const row = keep(key, pd); row.cast = { ...row.cast, [s.pay]: ((row.cast || {})[s.pay] | 0) + 1 }; try { pd.save(); } catch {} }
  return true;
}
/** A spell that rolls to hit, as an attack (botrun.js): no part of a Multiattack. */
export const asAttack = s => ({ key: 'spell:' + s.name, label: s.name, spell: true, ranged: !s.touch, reach: 5, range: s.touch ? 0 : s.range, long: 0, bonus: s.bonus, dmg: s.dmg, type: s.type, cast: s });
/** It concentrates from now on. */
export function holdOn(key, s, on, pd) { const row = keep(key, pd); row.holds = { spell: s.name, cond: s.cond, on, hp: row.hp ? row.hp.cur : 0 }; try { pd.save(); } catch {} }
/** Concentration, every tick on the DM's device. Over when the caster is down or helpless, or fails a Constitution save (10, or half of what it took); the spell's condition then ends. Over too when nobody is held any more. */
export async function tickHolds(t, g, pd) {
  for (const row of ((pd && pd.bag && pd.bag.init) || {}).rows || []) {
    const h = row.holds, key = 'm:' + row.name; if (!h || row.asks) continue;
    const drop = () => { delete row.holds; try { pd.save(); } catch {} };
    if (!g.enc || g.enc.phase !== 'combat') { drop(); continue; }
    if ((g.tpl || []).some(x => x.by === key && x.spell === h.spell && x.on === h.on && x.saves[h.on] === undefined)) continue;   // still to be saved against
    if (!condsIn(g, h.on).includes(h.cond)) { drop(); continue; }
    const end = why => { drop(); t.submit('g/cond', { key: h.on, name: h.cond, on: false }); t.submit('g/elog', { text: `${row.name} ${why} ${h.spell}.`, ev: { k: 'talk', a: key, w: `${why} ${h.spell}` } }); };
    if (row.dead || !g.pos[key] || isOut(g, key) || helpless(g, key)) { end('can no longer keep up'); continue; }
    const cur = row.hp ? row.hp.cur : 0, took = h.hp - cur; if (took <= 0) { h.hp = cur; continue; }
    h.hp = cur; const dc = Math.max(10, Math.floor(took / 2)); Object.defineProperty(row, 'asks', { value: true, configurable: true, enumerable: false });
    try { let r = pd.rollSave && await pd.rollSave(row.name, 'con', { dc }); if (r && !r.ok) r = await pd.rollSave(row.name.replace(/\s+\d+$/, ''), 'con', { dc }); if (r && r.ok && r.pass === false && row.holds === h) end('is hurt and loses'); } catch (e) { console.warn('concentration', e); } finally { delete row.asks; }
  }
}
