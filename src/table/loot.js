/* Taken loot reaches the sheet (run 10 friction 024: "Thessaly took 2 potions of healing" and no sheet had a potion). The g/take op leaves a g.fx entry (kind 'item') for the taker; the device that holds that sheet
   turns the reward's words into an item or coins here, once. What was added is remembered on that device, so a rewind to before the find takes it out again (the reward is back on the map). */
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const WEAPON = /\b(sword|longsword|shortsword|greatsword|scimitar|rapier|dagger|axe|handaxe|greataxe|battleaxe|mace|club|hammer|warhammer|maul|flail|morningstar|spear|javelin|trident|halberd|glaive|pike|staff|quarterstaff|whip|sickle)s?\b/i, BOW = /\b(bow|shortbow|longbow|crossbow|sling|dart)s?\b/i;
/** "a pouch of 40 gp" -> {coin: 'gp', n: 40}; "2 potions of healing" -> {item: {name, type, uses, notes}}. Unknown words become a plain item, so nothing is ever lost. */
export function parseLoot(label) {
  const s = String(label || '').replace(/\s+/g, ' ').trim(); if (!s) return null;
  const worth = /\bworth\b/i.test(s), money = !worth && /\b(\d{1,6}) ?(cp|sp|ep|gp|pp)\b/i.exec(s); if (money) return {coin: money[2].toLowerCase(), n: +money[1]};
  const m = /^(?:(\d{1,2}) (?=[a-z])|an? |the |some )?(.+)$/i.exec(s), n = Math.max(1, +(m[1] || 1)), what = m[2];
  if (/^potions? of healing$|^healing potions?$/i.test(what)) return {item: {name: 'Healing potion', type: 'potion', uses: n, notes: 'Heals 2d4+2 HP.'}};
  if (/^potions?\b/i.test(what)) return {item: {name: cap(what.replace(/^potions/i, 'potion')), type: 'potion', uses: n}};
  if (/^scrolls? of /i.test(what)) return {item: {name: cap(what.replace(/^scrolls/i, 'scroll')), type: 'scroll', uses: n}};
  const type = /\bshield\b/i.test(what) ? 'shield' : BOW.test(what) ? 'ranged' : WEAPON.test(what) ? 'melee' : /\b(mail|armor|plate|leather)\b/i.test(what) ? 'armor' : 'generic';
  const name = type === 'generic' ? cap(what) : what.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());   // "+1 Shield", "Silvered Dagger"
  return {item: {name: (n > 1 ? `${name} (${n})` : name).slice(0, 60), type, uses: null}};
}

const key = t => 'pd.table.loot.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { const a = JSON.parse(localStorage.getItem(key(t))); return Array.isArray(a) ? a : []; } catch { return []; } };
const store = (t, a) => { try { localStorage.setItem(key(t), JSON.stringify(a.slice(-60))); } catch {} };

/** Every device's poll: loot for a character whose sheet is here goes onto the sheet. No tap: the take was the tap. */
export function tickLoot(t, g, me, isDM, pd) {
  if (!pd || !pd.charOps || typeof pd.charOps.list !== 'function') return;
  const mine = new Set(pd.charOps.list().map(c => c.id));
  for (const f of g.fx || []) {
    if (f.kind !== 'item') continue;
    const cid = String(f.key).slice(2), en = Object.values(g.cards).find(c => !c.away && c.card.cid === cid);
    if (!en || !mine.has(cid) || !((en.seat && isDM) || g.cards[me] === en)) continue;
    if (!t.submit('g/fxdone', { id: f.id })) continue;   // the op first, as for XP: a second poll adds nothing
    try {
      const l = parseLoot(f.label); if (!l) continue;
      const r = l.item ? pd.charOps.addItem(cid, l.item) : pd.charOps.coin(cid, l.coin, l.n);
      if (r && r.ok) store(t, [...load(t), { at: Date.now(), cid, ...(l.item ? { item: r.item.id } : { coin: l.coin, n: l.n }) }]);
      pd.save(); if (pd.refreshSheet) pd.refreshSheet();
    } catch (e) { console.warn('loot', e); }
  }
}
/** A rewind to `at`: what was found since is out of the pack again. */
export function undoLoot(t, at, pd) {
  const all = load(t), late = all.filter(x => x.at > at); if (!late.length) return;
  store(t, all.filter(x => x.at <= at));
  for (const x of late) { try { if (x.item) pd.charOps.removeItem(x.cid, x.item); else pd.charOps.coin(x.cid, x.coin, -x.n); } catch {} }
}
