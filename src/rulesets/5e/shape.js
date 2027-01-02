// MD-52: which beasts a druid can take (SRD 5.1, Wild Shape) and what is kept of one. Pure.
// Level 2: CR 1/4 or less, no swimming or flying speed; level 4: CR 1/2, no flying; level 8: CR 1. (The SRD's Circle of the Moon is not in it.)
import { levelOf } from '../../sheetmath.js';

const crNum = v => { const [a, b] = String(v ?? '').split('/').map(Number); return b ? a / b : Number.isFinite(a) && v !== '' ? a : 99; };
const crMax = l => l >= 8 ? 1 : l >= 4 ? .5 : .25;
const mean = d => { const m = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?/.exec(String(d || '')); return m ? m[1] * (+m[2] + 1) / 2 + +(m[3] || '0').replace(/\s/g, '') : Math.max(0, +d || 0); };
/* what a form is worth to somebody who wants a fight: the damage it can be expected to deal, and what it can take */
const worth = f => Math.max(0, ...f.atk.map(a => mean(a.damage) * Math.min(.95, (a.toHit + 8) / 20))) + f.hp / 10;
/** `pool` = monster records, `info(record)` = what hooks.monsterInfo says of one. The forms open to this druid, the best for a fight first:
    [{name, hp, max, ac, speed, cr, str, dex, con, atk: [{name, toHit, damage, type, reach, plus?, rider?, save?}]}] */
export function formsFor(ch, pool, info) {
  const l = levelOf(ch); if (String(ch.class || '').trim().toLowerCase() !== 'druid' || l < 2) return [];
  return (pool || []).filter(m => /^beast\b/i.test(String(m.type || '')) && crNum(m.cr) <= crMax(l) && Number.isInteger(m.hp) && m.hp > 0).map(m => ({ m, i: info(m) }))
    .filter(({ i }) => i && (l >= 8 || !i.speeds.fly) && (l >= 4 || !i.speeds.swim) && i.pace > 0)
    .map(({ m, i }) => ({ name: m.name, hp: m.hp, max: m.hp, ac: i.ac, speed: i.pace, cr: String(m.cr), ...Object.fromEntries(['str', 'dex', 'con'].map(a => [a, (m.abilities || {})[a] ?? 10])), ...(i.multi ? { multi: i.multi } : {}),
      atk: i.attacks.filter(a => a.damage && !a.ranged).slice(0, 3).map(a => Object.fromEntries(['name', 'toHit', 'damage', 'type', 'reach', 'plus', 'rider', 'save'].filter(k => a[k] !== undefined).map(k => [k, a[k]]))) }))
    .filter(f => f.atk.length).sort((a, b) => worth(b) - worth(a) || (a.name < b.name ? -1 : 1));
}
/* MD-296 (owner, 2027-01-02): a bot always took the best one by the numbers, which is a draft horse at level 2. */
const TAME = /\b(horse|pony|mule|camel|ox|cow|goat|sheep|pig|donkey|elk|deer)\b|^warhorse$/i, MANY = 8;
/** The form a bot takes: a wild beast at home on land, one of the better ones for a fight; `seed` picks which, so it differs from druid to druid and from fight to fight. null when there is none. */
export function botForm(ch, pool, info, seed = '') {
  const all = formsFor(ch, pool, info), walks = new Map((pool || []).map(m => [m.name, m])), wild = all.filter(f => { const i = info(walks.get(f.name)) || {}; return !TAME.test(f.name) && ((i.speeds || {}).walk ?? f.speed) >= 20; });
  const best = wild.length ? worth(wild[0]) : 0, good = wild.filter(f => worth(f) >= best * .6).slice(0, MANY); if (!good.length) return all[0] || null;
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; return good[(h >>> 0) % good.length];
}
/** A form's attacks in words: 'Bite +4, 2d4+2'. */
export const attackWords = f => (f.atk || []).map(a => `${a.name} +${a.toHit}, ${a.damage}`);
