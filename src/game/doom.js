// MD-128: "Get doomed already!": one tap rolls a whole game (four heroes, the place, the danger) and shows it on a card; Play, or ten seconds, starts it.
// The card is an offer: nobody is in the bag and no table is open before Play, so Reroll and Back leave nothing behind.
import { el, button, iconed, classGlyph } from './icons.js';
import { picture } from './scenelook.js';
import { LEANINGS, quickCharacter, arrayForClass } from '../creator.js';
import { classesFor, PARTY_SIZE } from '../table/party.js';
import { rollAll, rolled, sceneLabel, sceneWords } from '../map/scenetables.js';
import { TOUGH } from '../map/scene.js';

export const WAIT = 10;
/** The danger and what to expect of it. */
export const ODDS = { easy: 'They may even live.', medium: 'Somebody will limp home.', hard: 'Say something nice about them now.', deadly: 'The gravedigger has been told.', doomed: 'Do not learn their names.' };
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

/** A whole game, rolled: {rules, danger, rolls (with the seed of the map), heroes: [what quickCharacter made]}. Plain data. */
export function rollOffer({ rules, avoid = [], rng = Math.random }) {
  const heroes = [];
  for (const cls of classesFor(rules, [], PARTY_SIZE, rng)) heroes.push(quickCharacter(rng, { system: rules, leaning: pick(Object.keys(LEANINGS), rng), class: cls, scores: arrayForClass(cls), avoid: [...avoid, ...heroes.map(h => h.patch.name)] }));
  return { rules, danger: pick(Object.keys(TOUGH), rng), rolls: { ...rollAll(rng), seed: 1 + Math.floor(rng() * 2 ** 30) }, heroes };
}
/** An offer that was put by while the page started anew, or null. */
export const cleanOffer = o => o && typeof o === 'object' && typeof o.rules === 'string' && Object.hasOwn(TOUGH, o.danger) && rolled(o.rolls) && Array.isArray(o.heroes) && o.heroes.length === PARTY_SIZE && o.heroes.every(h => h && h.patch && typeof h.patch.name === 'string') ? o : null;

/** The card in `body`. `roll()` gives an offer, `play(offer)` resolves to false when it did not work; `kept`: the running game that Play puts by, `rulesName`: the rules when they are not the usual ones. */
export function doomCard(body, { roll, play, kept = '', rulesName = '' }) {
  body.classList.add('doom'); let offer, left = WAIT, held = false, busy = false, was = Date.now();
  const art = el('div', 'dart'), title = el('h1', 'gothic'), words = el('p'), danger = el('p', 'ddanger'), crew = el('div', 'dcrew'), note = el('p', 'dnote'), foot = el('div', 'dfoot');
  const count = el('span', 'dcount'), bar = el('i', 'dbar'), go = button('gold', null, start), hold = button('', 'Pause', () => { held = !held; show(); }), again = iconed(button('', 'Reroll', deal), 'die', 20);
  go.dataset.doom = 'play'; hold.dataset.doom = 'pause'; again.dataset.doom = 'reroll'; go.append(bar, el('b', '', 'Play'), count); foot.append(again, hold, go);
  note.setAttribute('role', 'status'); const top = el('div', 'dtop'); top.append(art, title);
  body.append(top, danger, words, crew, note, foot);
  function deal() {
    offer = roll(); left = WAIT; held = false; was = Date.now(); art.innerHTML = picture(offer.rolls); title.textContent = sceneLabel(offer.rolls); words.textContent = sceneWords(offer.rolls);
    danger.replaceChildren(el('b', '', offer.danger[0].toUpperCase() + offer.danger.slice(1)), ` ${ODDS[offer.danger]}`); danger.dataset.danger = offer.danger;
    crew.replaceChildren(...offer.heroes.map(({ patch: p }) => { const d = el('div', 'dhero'), t = el('span'); t.append(el('b', '', p.name), el('small', '', [p.species, p.class].filter(Boolean).join(' '))); iconed(d, classGlyph(p.class), 22); d.append(t); return d; }));
    note.textContent = [rulesName, kept && `${kept} goes to Saved games.`].filter(Boolean).join(' '); note.hidden = !note.textContent; show();
  }
  function show() {
    const n = Math.ceil(left); count.textContent = held ? '' : String(n); bar.style.width = `${held ? 0 : 100 * (1 - left / WAIT)}%`;
    hold.textContent = held ? 'Go on' : 'Pause'; go.setAttribute('aria-label', held ? 'Play' : `Play, starts by itself in ${n} seconds`); for (const b of [go, hold, again]) b.disabled = busy;
  }
  async function start() {
    if (busy) return; busy = true; show(); if (await play(offer) !== false) return;
    busy = false; held = true; note.textContent = 'That did not work. Try again.'; note.hidden = false; show();
  }
  const timer = setInterval(() => {
    if (!body.isConnected) return clearInterval(timer);   // Back, or the game is on
    const now = Date.now(), gone = Math.min(1, (now - was) / 1000); was = now; if (held || busy || document.hidden) return;   // nobody is looking: it does not begin without them
    left = Math.max(0, left - gone); show(); if (!left) start();
  }, 200);
  deal(); go.focus({ preventScroll: true });
}
