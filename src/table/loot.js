/* Taken loot reaches the sheet (run 10 friction 024: "Thessaly took 2 potions of healing" and no sheet had a potion). The g/take op leaves a g.fx entry (kind 'item') for the taker; the device that holds that sheet
   turns the reward's words into an item or coins here, once. What was added is remembered on that device, so a rewind to before the find takes it out again (the reward is back on the map). */
import { isMine } from './owners.js';
import { houseRule } from './allow.js';
import { later } from './later.js';
import { keyLevel, keyNote } from './keys.js';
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
  if (keyLevel(s)) return {item: {name: cap(what), type: 'generic', uses: null, notes: keyNote(keyLevel(s))}};
  const type = /\bshield\b/i.test(what) ? 'shield' : BOW.test(what) ? 'ranged' : WEAPON.test(what) ? 'melee' : /\b(mail|armor|plate|leather|breastplate|splint|chain shirt)\b/i.test(what) ? 'armor' : 'generic';
  const name = type === 'generic' ? cap(what) : what.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());   // "+1 Shield", "Silvered Dagger"
  return {item: {name: (n > 1 ? `${name} (${n})` : name).slice(0, 60), type, uses: null}};
}

const key = t => 'md.table.loot.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { const a = JSON.parse(localStorage.getItem(key(t))); return Array.isArray(a) ? a : []; } catch { return []; } };
const store = (t, a) => { try { localStorage.setItem(key(t), JSON.stringify(a.slice(-60))); } catch {} };

const GEAR = ['melee', 'ranged', 'armor', 'shield'], cardOf = (g, cid) => Object.values(g.cards).find(c => !c.away && c.card.cid === cid);
/** A weapon or armor a bot finds goes to the bot of this device it helps most; to the finder when it helps nobody more. */
function whoFor(g, cid, item, mine, isDM, pd) {
  if (typeof pd.gearGain !== 'function') return cid; let best = cid, n = pd.gearGain(cid, item);
  for (const c of Object.values(g.cards)) { const id = c.card.cid; if (c.away || !c.bot || !c.seat || !isDM || id === cid || !mine.has(id) || (g.dying || {})['c:' + id]) continue; const k = pd.gearGain(id, item); if (k > n) { n = k; best = id; } }
  return best;
}
/** Outside a fight a bot takes what it found into use when it is better than what it has. Once per find; a character somebody plays is left alone. */
function tickGear(t, g, mine, me, isDM, pd) {
  if (typeof pd.gearUp !== 'function' || g.halt || (g.enc && g.enc.phase !== 'free')) return;
  const all = load(t); if (!all.some(x => x.gear)) return;
  for (const x of all) { if (!x.gear || !mine.has(x.cid)) continue; const c = cardOf(g, x.cid); delete x.gear; store(t, all); if (!c || !c.bot || !((c.seat && isDM) || isMine(g, me, c))) continue;
    const w = pd.gearUp(x.cid, x.item); if (w) { const text = `${c.card.name} ${w}.`; t.submit('g/elog', { text, ...(isDM ? {} : { key: 'c:' + x.cid }) }); if (pd.refreshSheet) pd.refreshSheet(); } }
}
/** MD-288: what is used up goes, and a bot leaves behind what it cannot carry; asked once for each pack on a page, and after each find. */
const tidied = new Set();
function tidy(t, g, c, pd) {
  if (typeof pd.tidyPack !== 'function') return; const l = pd.tidyPack(c.card.cid, !!c.bot && houseRule(g, 'load') === 'str'); if (!l.length) return;
  const n = [...new Set(l)], some = n.slice(0, 3), more = l.length - l.filter(x => some.includes(x)).length, names = some.map(x => { const k = l.filter(y => y === x).length; return k > 1 ? `${x} (${k})` : x; });
  t.submit('g/elog', { text: `${c.card.name} cannot carry it all and leaves ${more ? `${names.join(', ')} and ${more} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} behind.`, ...(c.seat ? {} : { key: 'c:' + c.card.cid }) });
}
/** Every device's poll: loot for a character whose sheet is here goes onto the sheet. No tap: the take was the tap. */
export function tickLoot(t, g, me, isDM, pd) {
  if (!pd || !pd.charOps || typeof pd.charOps.list !== 'function') return;
  const mine = new Set(pd.charOps.list().map(c => c.id));
  tickGear(t, g, mine, me, isDM, pd);
  if (!g.enc || g.enc.phase === 'free') for (const c of Object.values(g.cards)) { const id = ((t.meta && t.meta.roomId) || 'x') + '|' + c.card.cid; if (c.away || tidied.has(id) || !mine.has(c.card.cid) || !((c.seat && isDM) || isMine(g, me, c))) continue; tidied.add(id); tidy(t, g, c, pd); }
  for (const f of g.fx || []) {
    if (f.kind !== 'item') continue;
    const cid = String(f.key).slice(2), en = Object.values(g.cards).find(c => !c.away && c.card.cid === cid);
    if (!en || !mine.has(cid) || !((en.seat && isDM) || isMine(g, me, en))) continue;
    if (!t.submit('g/fxdone', { id: f.id })) continue;   // the op first, as for XP: a second poll adds nothing
    try {
      const l = parseLoot(f.label); if (!l) continue;
      if (f.gone) { const ch = pd.charOps.list().find(c => c.id === cid), it = ((ch && ch.items) || []).find(i => i.name === l.item.name); if (it && pd.charOps.removeItem(cid, it.id).ok) { store(t, [...load(t), { at: later(), cid, back: it }]); pd.save(); if (pd.refreshSheet) pd.refreshSheet(); } continue; }   // MD-301: a key that has opened its door
      if (l.item && pd.asCarried) l.item = pd.asCarried(cid, l.item);   // MD-154
      const gear = !!l.item && GEAR.includes(l.item.type) && en.bot, to = gear ? whoFor(g, cid, l.item, mine, isDM, pd) : cid;
      const r = l.item ? pd.charOps.addItem(to, l.item) : pd.charOps.coin(cid, l.coin, l.n);
      if (r && r.ok && to !== cid) t.submit('g/elog', { text: `${en.card.name} hands ${l.item.name} to ${cardOf(g, to).card.name}.` });
      if (r && r.ok) store(t, [...load(t), { at: later(), cid: to, ...(gear ? { gear: 1 } : {}), ...(l.item ? { item: r.item.id } : { coin: l.coin, n: l.n }) }]);
      if (r && r.ok && l.item) { const c = cardOf(g, to); if (c && c.bot) tidy(t, g, c, pd); }
      pd.save(); if (pd.refreshSheet) pd.refreshSheet();
    } catch (e) { console.warn('loot', e); }
  }
}
/** MD-32: a deal on this device's sheet, for a rewind: {cid, cp: what it brought (below 0: cost), item?: what was bought}. What was sold comes back with the snapshot. */
export const noteTrade = (t, x) => store(t, [...load(t), { at: later(), ...x }]);
/** A rewind to `at`: what was found since is out of the pack again. */
export function undoLoot(t, at, pd) {
  const all = load(t), late = all.filter(x => x.at > at); if (!late.length) return;
  store(t, all.filter(x => x.at <= at));
  for (const x of late) { try { if (x.cp) pd.payCoins(x.cid, x.cp); if (x.back) { if (!late.some(y => y.item === x.back.id)) pd.charOps.addItem(x.cid, x.back); } else if (x.item) pd.charOps.removeItem(x.cid, x.item); else if (x.coin) pd.charOps.coin(x.cid, x.coin, -x.n); } catch {} }
}
