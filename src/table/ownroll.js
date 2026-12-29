/* MD-16: throwing your own dice (docs/design/dice-mat.md). Which rolls go to the mat, the check that an action is still allowed when its dice land,
   and the Dice choice in the menu. With "Rolled for you" (the default) every roll is made at once, in the same task, and nothing is loaded. */
import { openMat, dropMat, matThere, showTotal } from './dicemat.js';
import { nextFace, withFaces, throwable, sumWords } from './owndice.js';
import { plays } from './now.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { lineText, logNamer } from './events.js';
import { tidOf } from './encounter.js';
import { playsItself, setDecide } from './decide.js';

const KEY = 'md.table.dice';
export const diceMode = () => { try { return localStorage.getItem(KEY) === 'throw' ? 'throw' : 'code'; } catch { return 'code'; } };
export function setDiceMode(v) { try { if (v === 'throw') localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* private mode */ } if (v !== 'throw') dropMat(); }
const dmOf = (t, g) => g.dm || t.view().host;

/** Is this roll one this person throws by hand? Their own character; never a bot's or a monster's. In Full auto what they choose to do with it is still theirs (MD-151), but `save`, a roll the game asks for (a save, a death save, concentration), is made for them. */
export function throwsOwn(t, g, key, save = false) {
  if (diceMode() !== 'throw' || !key || key[0] !== 'c' || (save && playsItself(t))) return false;
  const me = t.view().me;
  return plays(g, key, me, { isDM: me === dmOf(t, g) }) === 'me';
}
/** Run a roll. `ask`: {key, title, sub, line, dice: [sides], back, save, add: what the table adds to the roll's own total, means(total): what it came to, worded as the log does, alive(game)}; `run(rng)` makes the roll and applies it, drawing its dice in the order of `dice`.
    Rolled for you: run() now, its value returned. Thrown: a promise of run()'s value, or of null when it was taken back or is no longer allowed. */
export function ownRoll(t, ask, run) {
  const rng = () => nextFace(Math.random), g = t.view().game;
  if (!throwsOwn(t, g, ask.key, !!ask.save) || !throwable(ask.dice)) return run(rng);
  const tid = tidOf(g), placed = !!(g.pos || {})[ask.key];
  const alive = () => { const now = t.view().game; return t.active !== false && !!now && !(now.halt && t.view().me !== dmOf(t, now)) && (ask.anyTurn || tidOf(now) === tid) && (!placed || !!now.pos[ask.key]) && (!ask.alive || !!ask.alive(now)); };
  return openMat({ ...ask, alive }).then(r => r.back || !alive() ? null : r.faces ? tell(ask, r, withFaces(ask.dice, r.faces, () => run(rng))) : run(rng));
}
/** MD-158: the total goes on the mat: the roll's own number or its `total`, with what the table adds to it (`ask.add`). */
function tell(ask, r, v) {
  ask.thrown = r; const say = x => { const n = Number.isFinite(x) ? x : x && Number.isFinite(x.total) ? x.total : null; if (n !== null) { const all = n + (ask.add || 0); sayRoll(ask, all, ask.means ? ask.means(all) : ''); } };
  if (v && typeof v.then === 'function') v.then(say, () => {}); else say(v); return v;
}
/** What a thrown roll came to, once the rules have settled it, as a line of the log. Nothing for a roll made in code, or one no longer on the mat. */
export function sayRoll(ask, total, words = '') { if (ask && ask.thrown) showTotal(ask.thrown.id, total, sumWords(ask.dice, ask.thrown.faces, total), words); }
/** What a death save comes to, as the log says it, before it is counted. */
export const deathMeans = (g, key) => n => { const D = rulesetOfTable(g).down, x = (g.dying || {})[key], y = x && !D.getsUp(n) ? D.deathSave(x, n) : null; return lineText({ k: 'dsave', a: key, n, w: !y ? D.getsUp(n) ? 'back up with 1 HP' : '' : y.st === 'dying' ? D.saveMark(y, n) : y.st }, logNamer(g)); };
/** `fn` with what ownRoll answered, now or when it has; nothing for a roll taken back. */
export const after = (v, fn) => v && typeof v.then === 'function' ? v.then(x => x === null ? null : fn(x)) : fn(v);
export { dropMat };

let there = null, asked = false;
/** The Dice sheet: two ways, one chosen. */
export function diceBox({ t, $ }) {
  if (!asked) { asked = true; matThere().then(ok => { there = ok; if (!ok && diceMode() === 'throw') setDiceMode('code'); t.emit('state'); }, () => {}); }
  const mode = diceMode(), card = (v, name, words, off) => $('button', Object.assign({ type: 'button', class: 'dicecard', role: 'radio', 'data-dice': v, 'aria-checked': String(mode === v), onclick: () => { setDiceMode(v); t.emit('state'); } }, off ? { disabled: '' } : {}), $('b', {}, name), $('span', {}, words));
  return $('div', { class: 'dicebox', 'data-dicebox': '', role: 'radiogroup', 'aria-label': 'How your rolls are made' },
    card('code', 'Rolled for you', 'At once. The number shows on the map and in the log. Nothing else to load.'),
    card('throw', 'I throw mine', 'Your own rolls go on the Pretty Dice mat, over the lower half of the table. Bots still roll at once.', there === false),
    there === false ? $('p', { class: 'muted', 'data-nomat': '' }, 'Pretty Dice is not at this web address, so your dice are rolled for you.') : null,
    mode === 'throw' && playsItself(t) ? $('div', { 'data-fullauto': '' }, $('p', { class: 'muted' }, 'This table is on Full auto. Take over a hero and you throw for what they do on their turn. Saving throws, and what the bots do, are rolled for you.'),
      $('button', { type: 'button', class: 'small', onclick: () => { setDecide(t, 'big'); t.emit('state'); } }, 'Ask me at big moments')) : null);
}
/* the menu keeps the sheet's cards together */
export const DICE_CSS = `#tabledrawer .dicebox{display:grid;gap:10px}#tabledrawer .dicecard{display:grid;gap:4px;text-align:left;min-height:64px;padding:12px 14px;border-radius:12px;font-size:14px}
#tabledrawer .dicecard b{font-size:17px}#tabledrawer .dicecard span{color:var(--dim);font-size:14px;line-height:1.35}#tabledrawer .dicecard[aria-checked=true]{border-color:var(--accent);background:#2a2619}`;
