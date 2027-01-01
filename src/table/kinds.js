/* MD-285: what kind of creature a monster's name stands for. Most are named after their kind ("Goblin 2"); a story map gives its own people names, and `g.saga.as` = {name: kind} says whose stat block they have. Every look-up of a monster by its name goes through here or through the host's monsterInfo. */
const own = (o, k) => o && Object.hasOwn(o, k) ? o[k] : '';
/** A name without its number. */
export const plainName = n => String(n).replace(/\s+\d+$/, '');
/** The kind behind a name or a name with a number. */
export const kindOfName = (g, n) => { const b = plainName(n); return own(((g || {}).saga || {}).as, b) || b; };
/** The same for the key of a monster on the map. */
export const kindName = (g, k) => kindOfName(g, k.slice(2));
