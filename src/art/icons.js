/* MD-143 (owner, 2026-12-27: "Agree that buttons can get the game icons art"): the one-colour icons of game-icons.net (CC BY 3.0) for buttons, badges, the log and the party row. They take the colour of the text around them.
   USE says which drawing stands for what: '<artist>/<drawing>'. After a change run scripts/art/build-icons.mjs, which writes paths.js; every artist used is named in ARTISTS, and so on the About screen and in NOTICE.md (tests/icons.spec.mjs). */
import { PATHS } from './paths.js';

export const USE = {
  // classes
  artificer: 'lorc/gear-hammer', barbarian: 'lorc/battle-axe', bard: 'lorc/lyre', cleric: 'lorc/prayer', druid: 'delapouite/oak-leaf', fighter: 'lorc/crossed-swords', monk: 'lorc/fist', paladin: 'delapouite/templar-shield', ranger: 'lorc/pocket-bow', rogue: 'lorc/plain-dagger', sorcerer: 'sbed/fire', warlock: 'delapouite/warlock-eye', wizard: 'lorc/pointy-hat',
  // how somebody is
  skull: 'sbed/death-skull', dying: 'lorc/broken-heart', asleep: 'lorc/sleepy', ally: 'delapouite/peace-dove', beast: 'lorc/paw', bot: 'delapouite/robot-helmet',
  prone: 'sbed/falling', poisoned: 'lorc/vomiting', grappled: 'lorc/grab', stunned: 'lorc/star-swirl', raging: 'lorc/small-fire', dodging: 'lorc/dodging', restrained: 'lorc/manacles', frightened: 'lorc/terror', charmed: 'lorc/charm', blinded: 'delapouite/blindfold', paralyzed: 'delapouite/frozen-body',
  // what happened
  steps: 'lorc/boot-prints', sword: 'lorc/broadsword', shot: 'lorc/high-shot', burst: 'lorc/explosion-rays', shield: 'sbed/shield', guard: 'delapouite/vibrating-shield', magic: 'lorc/magic-swirl', power: 'lorc/power-lightning', fire: 'lorc/small-fire', effort: 'delapouite/biceps', blood: 'lorc/drop', heal: 'sbed/health-normal', heart: 'delapouite/heart-beats',
  turn: 'lorc/hourglass', person: 'delapouite/meeple', door: 'lorc/wooden-door', loot: 'lorc/cut-diamond', scales: 'lorc/scales', night: 'delapouite/night-sleep', star: 'delapouite/round-star', vote: 'delapouite/vote', talk: 'skoll/talk', eye: 'lorc/semi-closed-eye', scroll: 'lorc/scroll-unfurled', undo: 'delapouite/anticlockwise-rotation', d20: 'delapouite/dice-twenty-faces-twenty',
  // buttons
  party: 'delapouite/three-friends', brush: 'delapouite/paint-brush', back: 'delapouite/backward-time', gear: 'lorc/cog', map: 'lorc/treasure-map', compass: 'lorc/compass', dice: 'delapouite/rolling-dices', list: 'delapouite/checklist', journal: 'delapouite/notebook', sound: 'delapouite/speaker', mute: 'delapouite/speaker-off', book: 'lorc/open-book', help: 'sbed/help', bug: 'delapouite/ladybug', leave: 'delapouite/exit-door', hand: 'sbed/hand', flag: 'lorc/flying-flag', pause: 'guard13007/pause-button',
};
/** Who drew them, as they wish to be named. */
export const ARTISTS = { lorc: 'Lorc', delapouite: 'Delapouite', sbed: 'Sbed', skoll: 'Skoll', guard13007: 'Guard13007' };
export const pathOf = name => PATHS[USE[name]] || '';
/** The markup of an icon, `size` pixels or as large as the text. */
export const giSvg = (name, size = 0) => { const s = size ? `${size}px` : '1.2em'; return `<svg class="gi" data-gi="${name}" aria-hidden="true" viewBox="0 0 512 512" fill="currentColor" style="flex:none;vertical-align:-.22em;width:${s};height:${s}"><path d="${pathOf(name)}"/></svg>`; };
const made = new Map();
/** The same as a node. */
export function gi(name, size) {
  const k = `${name} ${size || ''}`; if (!made.has(k)) { const b = document.createElement('template'); b.innerHTML = giSvg(name, size); made.set(k, b.content.firstChild); }
  return made.get(k).cloneNode(true);
}
/** Icon and words, for a button: spread into its children. */
export const giLabel = (name, words) => [gi(name), ' ' + words];

const shapes = new Map();
/** Draws it on a canvas, `size` across, with its middle on (cx, cy). */
export function drawGi(x, name, cx, cy, size, color = '#f2ead6') {
  if (!shapes.has(name)) shapes.set(name, new Path2D(pathOf(name))); const k = size / 512;
  x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(k, k); x.fillStyle = color; x.fill(shapes.get(name)); x.restore();
}
