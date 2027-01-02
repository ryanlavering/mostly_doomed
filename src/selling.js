// MD-32: what a trader gives for a thing somebody carries, and what a bought thing is on the sheet. Pure; prices in copper. `shop(name)` = the standard price list's {name, type, cp, sell?} or null.
import { sellPrice, parseCost } from './economy.js';

const POTION = 'potion of healing', plain = n => String(n || '').replace(/\s*\(\d+\)$/, '').trim();
/** The name of the price list for what a find or a monster's weapon is called: "Leather Armor", "Light Crossbow", "Coil of rope" (MD-288: nobody bought those). */
export function listName(name) {
  const n = plain(name).replace(/^(a |an |set of )/i, ''), x = /^(light|heavy|hand) crossbow$/i.exec(n); if (x) return 'Crossbow, ' + x[1].toLowerCase();
  if (/^(healing potion|potions? of healing)$/i.test(n)) return 'Potion of healing'; if (/^(coil of )?rope$/i.test(n)) return 'Rope, hempen (50 feet)'; if (/^thieves['’] tools$/i.test(n)) return 'Thieves’ tools';
  return n.replace(/^(padded|leather|studded leather|hide|splint|plate) armor$/i, '$1');
}
/** What is left of a monster, and oddments: a merchant gives a little for each. */
const TRINKETS = [[/ hide$/i, 200], [/ horn$/i, 100], [/ (tooth|claw|fang|scale)$/i, 20], [/ (seed pod|token)$|\b(bone dice|copper ring|tarnished locket|glass eye|old map|black stone)$/i, 10]];
export const trinket = it => !!it && it.type === 'generic' ? (TRINKETS.find(([re]) => re.test(it.name || '')) || [0, 0])[1] : 0;
/** Half of the list price (SRD), all of what treasure is worth ("a jeweled cup worth 100 gp"); `sell` where the list says what it brings; 0 = nobody pays for it. A thing with charges left counts each of them. */
export function offerFor(it, shop) {
  const name = String((it && it.name) || ''), worth = /\bworth\s+([\d,]+\s*[a-z]{2})\b/i.exec(name), n = it && (it.type === 'potion' || it.type === 'scroll') ? Math.max(0, it.uses ?? 1) : 1;
  if (worth) return parseCost(worth[1]) || 0;
  const w = shop(plain(name)) || shop(listName(name)), one = w ? w.cp : Number.isInteger(it.cost) ? it.cost : 0;
  return (w && Number.isInteger(w.sell) ? w.sell : sellPrice(one) || trinket(it)) * n;
}
/** What `c` could sell now: [{id, name, cp}], what is in use left out, the dearest first. */
export const sellableOf = (c, shop) => ((c && c.items) || []).filter(i => !i.equipped).map(i => ({ id: i.id, name: i.name, cp: offerFor(i, shop) })).filter(x => x.cp > 0).sort((a, b) => b.cp - a.cp || a.name.localeCompare(b.name));
/** The thing as it goes on the sheet. */
export const boughtItem = w => w.name.toLowerCase() === POTION ? { name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' } : w.type === 'potion' ? { name: w.name, type: 'potion', uses: 1 } : /^torch$/i.test(w.name) ? { name: 'Torch', type: 'tool', uses: 1, notes: 'Burns for 1 hour.' } : { name: w.name, type: w.type };
