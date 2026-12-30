/* MD-198 (owner, 2026-12-30): what flies from the attacker to the target. Six looks: 'arrow' (bows, javelins, spines), 'bolt' (crossbows, blowguns: short, flat, quick), 'blade' (thrown knives and axes, a Spiritual Weapon: it spins),
   'stone' (slings, boulders, spit: a high arc), 'ray' (a spell that harms, in the colour of its damage) and 'hex' (a spell on the mind: a wavering ring).
   Only drawing: walk.js says when a blow lands, motion.js keeps who is at it, mappane.js calls drawShot on top of the tokens. */
export const LOOKS = ['arrow', 'bolt', 'blade', 'stone', 'ray', 'hex'];
/** A damage type's colour; what is not here flies in the look's own. */
export const TINTS = { fire: '#ff8a3c', cold: '#9fe4ff', lightning: '#fff06a', thunder: '#b9c4ff', acid: '#b6e34a', poison: '#7fd35b', necrotic: '#9a7bd0', radiant: '#ffe9a8', force: '#c79bff', psychic: '#ff7ad1' };
const OWN = { arrow: '#d9b98a', bolt: '#c9ced6', blade: '#e4e9f0', stone: '#a9a295', ray: '#bfe0ff', hex: '#ff7ad1' };
/** What an attack looks like on its way over `ft` feet, or '' for one that does not fly. `at`: {label, spell, ranged, thrown, reach, type}. */
export function lookOf(at, ft) {
  const n = String((at && at.label) || '').toLowerCase(), near = !at || (!at.ranged && ft <= 5);
  if (near) return '';
  if (at.spell) return at.type === 'psychic' ? 'hex' : !at.ranged && /weapon|blade|sword/.test(n) ? 'blade' : 'ray';
  if (!at.ranged && !(at.thrown && ft > (at.reach || 5))) return '';   // a long reach is no throw
  if (/crossbow|blowgun|needle/.test(n)) return 'bolt';
  if (/bow\b|javelin|spear|trident|spike|spine|quill|harpoon/.test(n)) return 'arrow';
  if (/sling|rock|stone|boulder|spit|web|glob|flask|bomb/.test(n)) return 'stone';
  if (/\bray\b|beam/.test(n)) return 'ray';
  return at.thrown || /dagger|knife|\baxe|handaxe|hammer|dart/.test(n) ? 'blade' : 'arrow';
}
/** Look and colour for the op that tells every device. */
export const shotOf = (at, ft) => { const look = lookOf(at, ft); return look ? { look, ...(at.spell || look === 'stone' || look === 'ray' ? tintOf(at.type) : {}) } : {}; };
/** What everybody is told of it, from an op: only known words. */
export const cleanShot = d => LOOKS.includes(d.look) ? { look: d.look, ...tintOf(d.tint) } : {};
/** What a spell to be saved against looks like: {look, tint?}; {} for one that starts at the caster (a cone) or is no flight at all. `s`: {range, type, cond, boon, leaves, dmg}. */
export function lookOfSpell(s) {
  if (!s || !(s.range > 0)) return {};
  return s.type === 'psychic' || (!s.dmg && !s.dice) ? { look: 'hex' } : { look: 'ray', ...tintOf(s.type) };
}
export const tintOf = type => Object.hasOwn(TINTS, type || '') ? { tint: type } : {};
/* ms for each square, with a floor and a ceiling so that a short shot is seen and a long one does not hold up the fight */
const PER = { arrow: 38, bolt: 24, blade: 50, stone: 58, ray: 30, hex: 55 };
export const FLASH_MS = 170;
export const flyMs = (look, squares) => Object.hasOwn(PER, look) ? Math.round(Math.max(170, Math.min(520, 90 + PER[look] * squares))) : 0;
/** Where it is `u` (0 to 1) of the way: {x, y (squares), dir (radians), up (height, squares)}. A miss goes wide and a little past. */
export function shotAt(s, u) {
  const [ax, ay] = s.from, [bx0, by0] = s.to, dx = bx0 - ax, dy = by0 - ay, d = Math.hypot(dx, dy) || 1, wide = s.miss ? .55 : 0, bx = bx0 - dy / d * wide + dx / d * wide, by = by0 + dx / d * wide + dy / d * wide;
  const arc = ({ stone: .22, blade: .08, arrow: .06 }[s.look] || 0) * Math.min(d, 8), wave = s.look === 'hex' ? Math.sin(u * Math.PI * 3) * .22 : 0, up = Math.sin(Math.PI * u) * arc, slope = Math.cos(Math.PI * u) * Math.PI * arc;
  return { x: ax + (bx - ax) * u - dy / d * wave, y: ay + (by - ay) * u + dx / d * wave - up, dir: Math.atan2(by - ay - slope, bx - ax), up };
}
/** Draws it: `s` {look, tint, from, to, miss}, `u` of the way there (over 1: the flash where it struck, up to 2), C = pixels in a square. */
export function drawShot(x, s, u, C) {
  const c = TINTS[s.tint] || OWN[s.look], line = (w, col, ...p) => { x.lineWidth = w; x.strokeStyle = col; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); }, disc = (r, col) => { x.fillStyle = col; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); };
  x.save(); x.lineCap = 'round'; x.lineJoin = 'round';
  if (u >= 1) {   // struck: a short ring, for a spell a wider one; a miss leaves nothing
    const f = Math.min(1, u - 1), p = shotAt(s, 1); if (!s.miss) { x.globalAlpha = 1 - f; x.translate(p.x * C, p.y * C); x.lineWidth = Math.max(1.5, C * .08 * (1 - f)); x.strokeStyle = c; x.beginPath(); x.arc(0, 0, C * (.12 + f * (s.look === 'ray' || s.look === 'hex' ? .5 : .25)), 0, 7); x.stroke(); }
    x.restore(); return;
  }
  const p = shotAt(s, u), e = C * .5; x.translate(p.x * C, p.y * C);
  if (s.look === 'hex') { x.globalAlpha = .9; for (const [r, a] of [[.3, 0], [.18, 2]]) { x.lineWidth = Math.max(2, C * .07); x.strokeStyle = c; x.beginPath(); x.arc(0, 0, C * r, u * 14 + a, u * 14 + a + 4.4); x.stroke(); } disc(C * .06, '#fff'); x.restore(); return; }
  x.rotate(s.look === 'blade' || s.look === 'stone' ? u * (s.look === 'blade' ? 22 : 9) : p.dir);
  if (s.look === 'arrow') { line(C * .13, '#000a', [-e, 0], [e, 0]); line(C * .07, c, [-e, 0], [e * .8, 0]); line(C * .07, '#eef1f5', [e * .6, -C * .1], [e, 0], [e * .6, C * .1]); line(C * .05, '#f3f3f3', [-e, -C * .1], [-e * .7, 0], [-e, C * .1]); }
  else if (s.look === 'bolt') { line(C * .05, '#ffffff66', [-e * 2.2, 0], [-e * .6, 0]); line(C * .2, '#000a', [-e * .5, 0], [e * .5, 0]); line(C * .12, c, [-e * .5, 0], [e * .5, 0]); }
  else if (s.look === 'blade') { line(C * .22, '#000a', [-e * .7, 0], [e * .7, 0]); line(C * .14, c, [-e * .1, 0], [e * .7, 0]); line(C * .12, s.tint ? '#fff' : '#8a5a34', [-e * .7, 0], [-e * .2, 0]); line(C * .08, '#6b7480', [-e * .15, -C * .13], [-e * .15, C * .13]); }
  else if (s.look === 'stone') { disc(C * .2, '#000a'); disc(C * .16, c); x.translate(-C * .05, -C * .05); disc(C * .06, '#ffffff88'); }
  else { x.globalAlpha = .35; line(C * .3, c, [-e * 2, 0], [0, 0]); x.globalAlpha = .8; line(C * .16, c, [-e * 1.3, 0], [0, 0]); x.globalAlpha = 1; disc(C * .2, c); disc(C * .1, '#fff'); }
  x.restore();
}
