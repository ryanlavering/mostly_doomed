/* MD-32: what a bot does at a trader, in any rule set that has traders. Pure: one thing at a time, so that every deal is seen; null when it is done there.
   `f` = the trader ({trade, wares, off}); `h` = {purse: copper, sellable: [{id, name, cp}], gain(ware): how much better armed, 0 = not at all, price(cp): what it costs there, torches: how many to have where they are counted, buys: only what it would buy (a shop it is not at, MD-110)}. */
const THROWN = /\b(javelin|handaxe|dagger|spear|dart|light hammer|trident|net)s?\b/i, SPARE = 0.6;
/** What a bot parts with: treasure, and weapons and armor of a kind it has something better in use. Never magic, potions, scrolls, tools or what is thrown. */
export function parts(c, s) {
  const it = (c.items || []).find(i => i.id === s.id); if (!it || /\+\d/.test(it.name)) return false;
  if (/\bworth\b/i.test(it.name)) return true;
  return ['melee', 'ranged', 'twohand', 'armor', 'shield'].includes(it.type) && !THROWN.test(it.name) && !/silver/i.test(it.name) && c.items.some(i => i.equipped && i.type === it.type);
}
export function shopping(c, f, h) {
  if (f.trade !== 'inn' && !h.buys) { const s = h.sellable.find(x => parts(c, x)); if (s) return { act: 'sell', item: s.id, name: s.name, cp: s.cp }; }
  const can = (w, most) => w.q > 0 && h.price(w.cp) <= most, buy = w => ({ act: 'buy', name: w.name, type: w.type, cp: h.price(w.cp) });
  const potion = f.wares.find(w => /^(potion of healing|healing potion)$/i.test(w.name)); if (potion && can(potion, h.purse) && !(c.items || []).some(i => i.type === 'potion' && /healing/i.test(i.name) && (i.uses ?? 1) > 0)) return buy(potion);
  const torch = h.torches && f.wares.find(w => /^torch$/i.test(w.name)), have = (c.items || []).filter(i => /^torch(es)?$/i.test(i.name)).reduce((n, i) => n + (Number.isInteger(i.uses) ? i.uses : 1), 0); if (torch && have < h.torches && can(torch, h.purse)) return buy(torch);   // MD-108
  const better = f.wares.filter(w => w.type !== 'generic' && can(w, h.purse * SPARE)).map(w => ({ w, n: h.gain(w) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || a.w.cp - b.w.cp)[0];
  return better ? { ...buy(better.w), wear: true } : null;
}
