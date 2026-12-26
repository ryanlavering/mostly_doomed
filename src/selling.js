// MD-32: what a trader gives for a thing somebody carries, and what a bought thing is on the sheet. Pure; prices in copper. `shop(name)` = the standard price list's {name, type, cp} or null.
import { sellPrice, parseCost } from './economy.js';

const POTION = 'potion of healing', plain = n => String(n || '').replace(/\s*\(\d+\)$/, '').trim();
const listName = n => /^(healing potion|potions? of healing)$/i.test(plain(n)) ? 'Potion of healing' : plain(n);
/** Half of the list price (SRD), all of what treasure is worth ("a jeweled cup worth 100 gp"); 0 = nobody pays for it. A thing with charges left counts each of them. */
export function offerFor(it, shop) {
  const name = String((it && it.name) || ''), worth = /\bworth\s+([\d,]+\s*[a-z]{2})\b/i.exec(name), n = it && it.type === 'potion' ? Math.max(0, it.uses ?? 1) : 1;
  if (worth) return parseCost(worth[1]) || 0;
  const w = shop(listName(name)), one = w ? w.cp : Number.isInteger(it.cost) ? it.cost : 0;
  return sellPrice(one) * n;
}
/** What `c` could sell now: [{id, name, cp}], what is in use left out, the dearest first. */
export const sellableOf = (c, shop) => ((c && c.items) || []).filter(i => !i.equipped).map(i => ({ id: i.id, name: i.name, cp: offerFor(i, shop) })).filter(x => x.cp > 0).sort((a, b) => b.cp - a.cp || a.name.localeCompare(b.name));
/** The thing as it goes on the sheet. */
export const boughtItem = w => w.name.toLowerCase() === POTION ? { name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' } : /^torch$/i.test(w.name) ? { name: 'Torch', type: 'tool', uses: 1, notes: 'Burns for 1 hour.' } : { name: w.name, type: w.type };
