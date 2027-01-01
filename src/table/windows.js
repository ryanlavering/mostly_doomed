/* MD-275 (owner, 2027-01-01): "Windows: players that can fly or with rope may exit via upstairs windows; else no exit that way." A window is a way (`win`) on a side upstairs that looks out over a place they know (houseWays in map/world.js). It leads down there, and nobody comes back up by it. Pure. */
const up = g => Object.values(g.cards || {}).filter(c => !c.away && c.card && !(g.dying || {})['c:' + c.card.cid]);
/** Somebody on their feet has a rope, which does for all of them; or everybody there can fly. */
export const canClimb = g => { const l = up(g), all = Object.values(g.cards || {}).filter(c => !c.away && c.card && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead'); return l.some(c => c.card.rope) || l.length > 0 && all.every(c => c.card.fly); };
/** Those of the ways the party can take. */
export const usable = (g, ways) => canClimb(g) ? ways || [] : (ways || []).filter(e => !e.win);
export const climbWords = g => up(g).some(c => c.card.rope) ? 'The party climbs out of the window and down a rope.' : 'The party flies out of the window.';
