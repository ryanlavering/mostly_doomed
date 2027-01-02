/* MD-32: what traders keep, for the 5e rule set. Names of the standard price list; `shop(name)` answers {name, type, cp} for one, so a pack without it simply has none. Pure. */
const ARMS = ['Dagger', 'Handaxe', 'Javelin', 'Mace', 'Quarterstaff', 'Spear', 'Shortbow', 'Crossbow, light', 'Battleaxe', 'Greataxe', 'Greatsword', 'Longsword', 'Rapier', 'Scimitar', 'Shortsword', 'Warhammer', 'Longbow', 'Maul'];
const ARMOR = ['Leather', 'Studded leather', 'Hide', 'Chain shirt', 'Scale mail', 'Ring mail', 'Chain mail', 'Splint', 'Breastplate', 'Half plate', 'Plate'];
const GOODS = ['Rope, hempen (50 feet)', 'Rope, silk (50 feet)', 'Torch', 'Lantern, hooded', 'Oil (flask)', 'Rations (1 day)', 'Bedroll', 'Crowbar', 'Grappling hook', 'Caltrops (bag of 20)', 'Ball bearings (bag of 1,000)', 'Hunting trap', 'Manacles', 'Mirror, steel', 'Tent, two-person', 'Backpack', 'Shovel', 'Chalk (1 piece)', 'Tinderbox', 'Signal whistle'];
const INN = ['Rations (1 day)', 'Torch', 'Candle', 'Blanket', 'Clothes, traveler’s'], CURES = ['Healer’s kit', 'Antitoxin (vial)', 'Holy water (flask)', 'Soap'];
/** The dearest thing a trader keeps for a party of that level, in copper. */
export const dearest = level => 100 * ([75, 100, 200, 400, 750, 1500][Math.max(1, Math.min(6, level | 0)) - 1]);
/** What a trader of that kind has: [{name, type, cp, q}], at most ten. */
export function stockOf(kind, level, rng, shop) {
  const cap = dearest(level), left = l => [...l], some = (list, n) => { const from = left(list).map(shop).filter(w => w && w.cp <= cap), out = []; while (out.length < n && from.length) out.push(from.splice(Math.floor(rng() * from.length), 1)[0]); return out; };
  const many = (w, lo, hi) => w && { name: w.name, type: w.type, cp: w.cp, q: lo + Math.floor(rng() * (hi - lo + 1)) }, by = l => l.filter(Boolean).sort((a, b) => a.cp - b.cp || a.name.localeCompare(b.name));
  const tier = level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0, any = l => l[Math.floor(rng() * l.length)], magic = () => tier ? [shop(`+${tier} ${any(ARMS)}`), shop(any([`+${tier} Shield`, `+${Math.max(1, tier - 1)} ${any(ARMOR)}`]))].map(w => many(w, 1, 1)) : [];   // MD-288: something to spend it on
  const cures = [[5, 'greater'], [11, 'superior'], [17, 'supreme']].filter(([from]) => level >= from).map(([, n]) => many(shop(`Potion of ${n} healing`), 2, 4));
  switch (kind) {
    case 'arms': return [...by(some(ARMS, tier ? 4 : 5).map(w => many(w, 1, 2))), ...by([...some(ARMOR, 3), shop('Shield')].map(w => many(w, 1, 1))), ...by(magic())];
    case 'goods': { const l = some(GOODS, 8).map(w => many(w, 1, 5)), t = shop('Torch'), has = l.find(w => w.name === 'Torch'); if (has) has.q = Math.max(has.q, 6); else if (t) l.push({ name: t.name, type: t.type, cp: t.cp, q: 6 }); return by(l); }   // MD-108: a merchant always has torches
    case 'healer': return [many(shop('Potion of healing'), 2, 2 + Math.min(3, Math.ceil(level / 2))), ...cures, ...by(CURES.map(shop).map(w => many(w, 1, 3)))].filter(Boolean);
    case 'inn': return by(INN.map(shop).map(w => many(w, 3, 8)));
    default: return [];
  }
}
/** A night at an inn, per head, in copper (SRD: a modest inn). */
export const BED = 50;
