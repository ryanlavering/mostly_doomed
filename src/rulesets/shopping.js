/* MD-32: what a bot does at a trader, in any rule set that has traders. Pure: one thing at a time, so that every deal is seen; null when it is done there.
   `f` = the trader ({trade, wares, off}); `h` = {purse: copper, sellable: [{id, name, cp}], gain(ware): how much better armed, 0 = not at all, price(cp): what it costs there, torches: how many to have where they are counted, buys: only what it would buy (a shop it is not at, MD-110)}. */
import { trinket } from '../selling.js';
const THROWN = /\b(javelin|handaxe|dagger|spear|dart|light hammer|trident|net)s?\b/i, SPARE = 0.6;
const ARMS = ['melee', 'ranged', 'twohand', 'armor', 'shield'], isCure = i => i.type === 'potion' && /healing/i.test(i.name) && (i.uses ?? 1) > 0, CURES = 3, SIP = .1;
/** What a bot parts with (MD-288: nearly all it has no use for, owner: "they're starting to horde things"): treasure, trophies and oddments; weapons and armor of a kind it has something better in use, or a second one of; a second tool. It keeps potions, three of each thrown weapon, one silvered one, two of each scroll, and what would help it (`gain`). */
export function parts(c, s, gain = () => 0) {
  const items = c.items || [], it = items.find(i => i.id === s.id); if (!it || it.equipped || it.type === 'potion') return false; const name = it.name || '';
  const nth = f => items.filter(i => !i.equipped && f(i)).indexOf(it), same = i => i.name === name;
  if (/\bworth\b/i.test(name) || trinket(it)) return true;
  if (it.type === 'scroll') return nth(same) >= 2;
  if (!ARMS.includes(it.type)) return it.uses == null && !/ key\b/i.test(name) && nth(same) >= 1;
  if (gain(it) > 0) return false;
  if (it.type === 'armor' || it.type === 'shield') return true;   // it would not wear it
  if (/silver/i.test(name)) return nth(i => /silver/i.test(i.name)) >= 1;
  if (!/\+\d/.test(name) && THROWN.test(name)) return nth(same) >= 3;
  return items.some(i => i.equipped && i.type === it.type) || nth(i => i.type === it.type) >= 1;
}
export function shopping(c, f, h) {
  if (f.trade !== 'inn' && !h.buys) {
    const l = h.sellable.filter(x => parts(c, x, h.gain)), s = l[0]; if (l.length > 2) return { act: 'sell', name: `${l.length} things`, cp: l.reduce((n, x) => n + x.cp, 0), items: l.map(x => ({ id: x.id, cp: x.cp })) };   // all in one go
    if (s) return { act: 'sell', item: s.id, name: s.name, cp: s.cp };
  }
  const can = (w, most) => w.q > 0 && h.price(w.cp) <= most, buy = w => ({ act: 'buy', name: w.name, type: w.type, cp: h.price(w.cp) });
  const cures = f.wares.filter(w => /^(potions? of (\w+ )?healing|healing potion)$/i.test(w.name)).sort((a, b) => b.cp - a.cp), have3 = (c.items || []).filter(isCure).reduce((n, i) => n + (i.uses ?? 1), 0);
  const cure = have3 < CURES && cures.find(w => can(w, h.purse * SIP)) || !have3 && [...cures].reverse().find(w => can(w, h.purse)); if (cure) return buy(cure);   // the best it can easily pay, up to three; the first at any price
  const torch = h.torches && f.wares.find(w => /^torch$/i.test(w.name)), have = (c.items || []).filter(i => /^torch(es)?$/i.test(i.name)).reduce((n, i) => n + (Number.isInteger(i.uses) ? i.uses : 1), 0); if (torch && have < h.torches && can(torch, h.purse)) return buy(torch);   // MD-108
  const better = f.wares.filter(w => !['generic', 'potion', 'scroll'].includes(w.type) && can(w, h.purse * SPARE)).map(w => ({ w, n: h.gain(w) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || a.w.cp - b.w.cp)[0];
  return better ? { ...buy(better.w), wear: true } : null;
}
