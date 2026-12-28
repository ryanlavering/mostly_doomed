/* MD-149: oozes that split. The hit points are the DM's, so the DM's device does it, after the blow has been told and taken: one of Medium size or larger with 10 hit points or more, hit by lightning or slashing
   (harm or none: they are immune to both), becomes two of the next smaller size with half the hit points each. The new one stands beside it and joins the fight like anybody who comes late, at the same initiative (joinLate in botrun.js).
   On the tracker row: `small` = how many sizes smaller than the book's; `part` = came off another one, so it brings no XP of its own. */
import { isMonsterKey } from './encounter.js';

const SPLITS = new Set(['Ochre Jelly', 'Black Pudding']), CUTS = new Set(['slashing', 'lightning']), SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'], LEAST = 10;
const base = k => k.slice(2).replace(/\s+\d+$/, ''), wide = i => Math.max(1, i - 1);
/** Would harm of these types split this creature, as far as its kind goes? */
export const cuts = (k, types) => isMonsterKey(k) && SPLITS.has(base(k)) && types.some(x => CUTS.has(x));
/** Split it, if it can: true when there are two now. */
export function splitUp(t, k, pd) {
  const g = t.view().game, I = pd && pd.bag && pd.bag.init, row = I && (I.rows || []).find(r => r.name === k.slice(2)), p = g.pos[k] && { ...g.pos[k], big: 0 }; if (!row || !row.hp || row.dead || !p || !(row.hp.cur >= LEAST) || !g.enc || (g.enc.down || {})[k]) return false;
  const name = base(k), size = SIZES.indexOf((pd.monsterInfo(name) || {}).size) - (row.small || 0); if (size < SIZES.indexOf('Medium')) return false;
  const was = p.sz || 1, sz = wide(size - 1), taken = new Set([...I.rows.map(r => r.name), ...[...Object.keys(g.pos), ...Object.keys(g.enc.down || {})].map(x => x.slice(2))]); let n = 1; while (taken.has(`${name} ${n}`)) n++;
  const key = `m:${name} ${n}`, spots = []; for (let r = 0; r <= was; r++) for (let y = p.y - r; y < p.y + was + r; y++) for (let x = p.x - r; x < p.x + was + r; x++) if (!(x === p.x && y === p.y) && !spots.some(s => s.x === x && s.y === y)) spots.push({ x, y });   // its own ground first, then around it
  if (!t.submit('g/place', { ...p, key: k, sz })) return false;
  if (!spots.some(s => t.submit('g/place', { ...p, ...s, key, sz }))) { t.submit('g/place', { ...g.pos[k], key: k }); return false; }   // no room: it stays whole
  const half = Math.floor(row.hp.cur / 2), small = (row.small || 0) + 1; Object.assign(row, { hp: { cur: half, max: half }, small });
  I.rows = [...I.rows, { ...row, name: key.slice(2), hp: { cur: half, max: half }, part: true }]; pd.save(); try { if (typeof pd.renderLog === 'function') pd.renderLog(); } catch {}
  t.submit('g/elog', { text: `${k.slice(2)} splits in two!`, ev: { k: 'cond', t: k, w: 'splits in two' } }); return true;
}
