// The second edition's prices, and what its traders keep (docs/design/second-edition.md, step 7b; numbers: Player Core, potions and cures GM Core, see NOTICE.md). Prices in copper. Pure, no imports.

const list = (type, prices) => Object.entries(prices).map(([name, cp]) => ({ name, type, cp })), lc = s => String(s || '').toLowerCase().trim();
const ARMS = [
  ...list('melee', { Dagger: 20, Hatchet: 40, Javelin: 10, Spear: 10, Mace: 100, Morningstar: 100, 'Battle Axe': 100, Longsword: 100, Warhammer: 100, Shortsword: 90, Rapier: 200 }),
  ...list('twohand', { Glaive: 100, Greataxe: 200, Greatsword: 200, Maul: 300 }), ...list('ranged', { Crossbow: 300, Shortbow: 300, Longbow: 600 })];
const ARMOR = list('armor', { 'Padded armor': 20, 'Leather armor': 200, 'Studded leather armor': 300, 'Chain shirt': 500, 'Hide armor': 200, 'Scale mail': 400, 'Chain mail': 600, Breastplate: 800, 'Splint mail': 1300, 'Half plate': 1800, 'Full plate': 3000 });
const SHIELDS = list('shield', { 'Wooden shield': 100, 'Steel shield': 200 });
const GOODS = list('generic', { Rope: 50, 'Lantern (hooded)': 70, Rations: 40, Bedroll: 2, Crowbar: 50, 'Grappling hook': 10, Caltrops: 30, 'Climbing kit': 50, Backpack: 10, 'Simple manacles': 300, Mirror: 100, 'Pup tent': 80, Chalk: 1, 'Flint and steel': 5, 'Signal whistle': 8, Compass: 100, Spyglass: 2000, 'Thieves’ toolkit': 300, 'Repair toolkit': 200, 'Fishing tackle': 80, Cookware: 100 });
const INN = list('generic', { Candle: 1, Waterskin: 5, 'Explorer’s clothing': 10 }), CURES = list('generic', { 'Healer’s toolkit': 500, Antidote: 300, Antiplague: 300, 'Holy water': 300, Soap: 2 });
const TORCH = { name: 'Torch', type: 'generic', cp: 1 }, POTIONS = [{ name: 'Healing potion', type: 'potion', cp: 400, notes: 'Heals 1d8 HP.' }, { name: 'Greater healing potion', type: 'potion', cp: 1200, notes: 'Heals 2d8+5 HP.' }];
export const PRICES = [...ARMS, ...ARMOR, ...SHIELDS, ...GOODS, ...INN, ...CURES, TORCH, ...POTIONS];

/** The healing potion a name stands for: "Potion of healing", "2 potions of greater healing"; the stronger kinds of other books are these rules' second. Null when it is none. */
const potionOf = name => { const n = lc(name); return !/potion/.test(n) || !/healing/.test(n) ? null : POTIONS[/greater|superior|supreme/.test(n) ? 1 : 0]; };
/** {name, type, cp} of a thing by its name, or null. */
export const priced = name => { const n = lc(name).replace(/'/g, '’'), w = PRICES.find(x => lc(x.name) === n) || potionOf(n); return w ? { name: w.name, type: w.type, cp: w.cp } : null; };
/** The price list for the sheet's store. */
export const shop = (q, max = 8) => PRICES.filter(w => lc(w.name).includes(lc(q))).sort((a, b) => a.name.localeCompare(b.name)).slice(0, max).map(({ name, type, cp }) => ({ name, type, cp }));
/** A thing as it goes on a sheet of these rules: a healing potion heals what it heals here, whoever's word for it is on the label. */
export const carried = item => { const p = item && item.type === 'potion' ? potionOf(item.name) : null; return p ? { ...item, name: p.name, uses: item.uses ?? 1, notes: p.notes } : item; };

/** The dearest thing a trader keeps for a party of that level: full plate comes with level 2. */
export const dearest = level => [2000, 3500, 6000, 10000][Math.max(1, Math.min(4, level | 0)) - 1];
/** What a trader of that kind has: [{name, type, cp, q}], at most ten. */
export function stockOf(kind, level, rng) {
  const cap = dearest(level), some = (l, n) => { const from = l.filter(w => w.cp <= cap), out = []; while (out.length < n && from.length) out.push(from.splice(Math.floor(rng() * from.length), 1)[0]); return out; };
  const many = (w, lo, hi) => ({ name: w.name, type: w.type, cp: w.cp, q: lo + Math.floor(rng() * (hi - lo + 1)) }), by = l => l.sort((a, b) => a.cp - b.cp || a.name.localeCompare(b.name));
  switch (kind) {
    case 'arms': return [...by(some(ARMS, 5).map(w => many(w, 1, 2))), ...by([...some(ARMOR, 3), ...some(SHIELDS, 1)].map(w => many(w, 1, 1)))];
    case 'goods': return by([many(TORCH, 6, 9), ...some(GOODS, 8).map(w => many(w, 1, 5))]);
    case 'healer': return [many(POTIONS[0], 2, 2 + Math.min(3, Math.ceil(level / 2))), ...(level >= 3 ? [many(POTIONS[1], 1, 2)] : []), ...by(CURES.map(w => many(w, 1, 3)))];
    case 'inn': return by([TORCH, ...INN, GOODS.find(w => w.name === 'Rations')].map(w => many(w, 3, 8)));
    default: return [];
  }
}
/** A bed for a night, per head. */
export const BED = 10;
