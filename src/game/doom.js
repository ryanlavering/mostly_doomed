// MD-128: "Get doomed already!": one tap rolls a whole game (four heroes, the place, the danger) and shows it on a card; Play, or ten seconds, starts it.
// The card is an offer: nobody is in the bag and no table is open before Play, so Reroll and Back leave nothing behind.
// MD-135: the map, the danger and each hero open a page where they can be changed; that stops the clock, and Reroll keeps what was chosen.
import { el, button, iconed, classGlyph } from './icons.js';
import { picture } from './scenelook.js';
import { LEANINGS, quickCharacter, arrayForClass } from '../creator.js';
import { classesFor, partyLevel, PARTY_SIZE } from '../table/party.js';
import { SHEETS, levelOf } from '../characters.js';
import { mulberry32 } from '../rand.js';
import { ROWS, entryFor, opening, rollAll, rollRow, rolled, sceneLabel, sceneWords } from '../map/scenetables.js';
import { TOUGH } from '../map/scene.js';

export const WAIT = 10;
/** The danger and what to expect of it. */
export const ODDS = { easy: 'They may even live.', medium: 'Somebody will limp home.', hard: 'Say something nice about them now.', deadly: 'The gravedigger has been told.', doomed: 'Do not learn their names.' };
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

/** One rolled hero: {patch, ...} as quickCharacter makes it. `at(level)` is the same hero at another level (not part of the data: it is lost when the offer is stored). */
function rollHero({ rules, cls, avoid, rng, level = 1 }) {
  const seed = 1 + Math.floor(rng() * 2 ** 30), leaning = pick(Object.keys(LEANINGS), rng);
  const at = n => ({ ...quickCharacter(mulberry32(seed), { system: rules, leaning, class: cls, scores: arrayForClass(cls), avoid, level: n }), at });
  return at(level);
}
/** A hero of the player's own on the card (MD-135): the sheet stays in the bag, only its id goes along. */
export const ownHero = ch => ({ own: ch.id, name: ch.name, species: ch.species, class: ch.class, level: levelOf(ch) });
const look = h => h.patch || h, namesOf = heroes => heroes.filter(Boolean).map(h => look(h).name);
/** The rolled heroes at the level of the player's own ones, 1 without any. */
const levelled = heroes => { const n = partyLevel(heroes.filter(h => h.own).map(h => h.level)); return heroes.map(h => h.own || !h.at || (h.patch.level || 1) === n ? h : h.at(n)); };
/** A whole game, rolled: {rules, danger, rolls (with the seed of the map), heroes: [what quickCharacter made, or ownHero]}. Plain data.
    `was` and `keep` ({danger, rolls: [row ids], heroes: [places in the party]}): what stays as it was. */
export function rollOffer({ rules, avoid = [], rng = Math.random, was = null, keep = {} }) {
  const heroes = Array.from({ length: PARTY_SIZE }, (_, i) => was && (keep.heroes || []).includes(i) ? was.heroes[i] : null), have = heroes.filter(Boolean).map(h => look(h).class), classes = classesFor(rules, have, PARTY_SIZE - have.length, rng);
  heroes.forEach((h, i) => { if (!h) heroes[i] = rollHero({ rules, cls: classes.shift(), avoid: [...avoid, ...namesOf(heroes)], rng }); });
  const rolls = { ...rollAll(rng), seed: 1 + Math.floor(rng() * 2 ** 30) }; for (const id of (was && keep.rolls) || []) rolls[id] = was.rolls[id];
  return { rules, danger: was && keep.danger ? was.danger : pick(Object.keys(TOUGH), rng), rolls: opening(rolls, (was && keep.rolls) || [], rng),   // MD-228
     heroes: levelled(heroes) };
}
/** The offer with another hero in place `i`: rolled, of class `cls` or one the others lack, or `own`. */
export function swapHero(offer, i, { cls = '', own = null, avoid = [], rng = Math.random } = {}) {
  const rest = offer.heroes.filter((_, n) => n !== i), h = own || rollHero({ rules: offer.rules, cls: cls || classesFor(offer.rules, rest.map(x => look(x).class), 1, rng)[0], avoid: [...avoid, ...namesOf(offer.heroes)], rng });
  return { ...offer, heroes: levelled(offer.heroes.map((x, n) => n === i ? h : x)) };
}
const okHero = h => !!h && (typeof h.own === 'string' || !!h.patch && typeof h.patch.name === 'string');
/** An offer that was put by while the page started anew, or null. */
export const cleanOffer = o => o && typeof o === 'object' && typeof o.rules === 'string' && Object.hasOwn(TOUGH, o.danger) && rolled(o.rolls) && Array.isArray(o.heroes) && o.heroes.length === PARTY_SIZE && o.heroes.every(okHero) ? o : null;

const cap = s => s[0].toUpperCase() + s.slice(1), who = p => [p.species, p.class].filter(Boolean).join(' ') + ((p.level || 1) > 1 ? `, level ${p.level}` : '');
const classesOf = rules => Object.keys((SHEETS[rules] || {}).classes || {}).filter(k => !(SHEETS[rules].notRolled || []).includes(k));
/** The card in `body`. `rules`: [{id, name, trial}], the first is the usual one; `names`: taken already; `mine(rules)`: the player's own characters who can come; `play(offer)` resolves to false when it did not work; `kept`: the running game that Play puts by.
    Returns {back()}: true when it only left a page of the card. */
export function doomCard(body, { rules, names = [], mine = () => [], play, kept = '' }) {
  body.classList.add('doom'); let offer = null, left = WAIT, held = false, busy = false, was = Date.now(), leave = null;
  const fixed = { rules: false, danger: false, rolls: new Set(), heroes: new Set() }, chose = () => fixed.rules || fixed.danger || fixed.rolls.size + fixed.heroes.size > 0;   // MD-135: what the player chose, Reroll keeps it
  const art = el('div', 'dart'), title = el('h1', 'gothic'), words = el('p', 'dwords'), danger = button('ddanger', null, () => placePage('danger')), crew = el('div', 'dcrew'), tip = el('p', 'dtip'), note = el('p', 'dnote'), foot = el('div', 'dfoot');
  const count = el('span', 'dcount'), bar = el('i', 'dbar'), go = button('gold', null, start), hold = button('', 'Pause', () => { held = !held; show(); }), again = iconed(button('', 'Reroll', deal), 'die', 20);
  go.dataset.doom = 'play'; hold.dataset.doom = 'pause'; again.dataset.doom = 'reroll'; go.append(bar, el('b', '', 'Play'), count); foot.append(again, hold, go);
  const change = button('dchange', 'Change', () => placePage('place')); change.dataset.doom = 'place'; change.setAttribute('aria-label', 'Change the place'); danger.dataset.doom = 'danger';
  note.setAttribute('role', 'status'); const top = el('div', 'dtop'); top.append(art, title, change); top.onclick = e => { if (!leave && !change.contains(e.target)) placePage('place'); };
  const front = [top, danger, words, crew, tip, note, foot];
  function deal() {
    offer = rollOffer({ rules: offer ? offer.rules : rules[0].id, avoid: names, was: offer, keep: { danger: fixed.danger, rolls: [...fixed.rolls], heroes: [...fixed.heroes] } }); left = WAIT; held = chose(); was = Date.now(); note.textContent = kept ? `${kept} goes to Saved games.` : ''; note.hidden = !note.textContent; draw(); show();
  }
  function draw() {
    art.innerHTML = picture(offer.rolls); title.textContent = sceneLabel(offer.rolls); words.textContent = sceneWords(offer.rolls);
    danger.replaceChildren(el('b', '', cap(offer.danger)), el('span', '', ODDS[offer.danger])); danger.dataset.danger = offer.danger;
    crew.replaceChildren(...offer.heroes.map((h, i) => { const p = look(h), d = button('dhero', null, () => heroPage(i)), t = el('span'); d.dataset.hero = i; d.classList.toggle('kept', fixed.heroes.has(i)); t.append(el('b', '', p.name), el('small', '', who(p))); iconed(d, classGlyph(p.class), 22); d.append(t); return d; }));
    const list = [fixed.rules && rules.find(r => r.id === offer.rules).name, fixed.danger && cap(offer.danger), ...ROWS.filter(T => fixed.rolls.has(T.id)).map(T => entryFor(T.id, offer.rolls).name), ...[...fixed.heroes].sort().map(i => look(offer.heroes[i]).name)].filter(Boolean);
    tip.textContent = list.length ? `Reroll keeps: ${list.join(', ')}.` : 'Tap the map, the danger or a hero to change it.';
  }
  function show() {
    const n = Math.ceil(left); count.textContent = held ? '' : String(n); bar.style.width = `${held ? 0 : 100 * (1 - left / WAIT)}%`;
    hold.textContent = held ? 'Go on' : 'Pause'; go.setAttribute('aria-label', held ? 'Play' : `Play, starts by itself in ${n} seconds`); for (const b of [go, hold, again, change, danger, ...crew.children]) b.disabled = busy;
  }
  /* MD-135: a page of the card. The clock stands still from here on; Done, Back and Escape return to the card */
  function open(name, from, nodes, focus) {
    held = true; show(); const done = button('gold', 'Done', () => leave()), end = el('div', 'dfoot done'); done.dataset.doom = 'done'; end.append(done);
    body.classList.add('dpage'); body.setAttribute('data-page', name); body.replaceChildren(...nodes, end); body.parentNode.scrollTop = 0; (focus || done).focus({ preventScroll: true });
    leave = () => { leave = null; body.classList.remove('dpage'); body.removeAttribute('data-page'); draw(); show(); body.replaceChildren(...front); const n = body.querySelector(from); if (n) n.focus(); };
  }
  function placePage(at) {
    if (busy || leave) return; const rows = el('div', 'drows'), about = el('p', 'dnote'), fills = [];
    /* the first entry gives the row back to the dice; any other is the player's choice */
    const row = (id, label, { now, list, isFixed, set }) => {
      const s = el('select'), l = el('label', '', ''); l.append(el('span', '', label), s); s.dataset.row = id; rows.append(l);
      const fill = () => { const f = isFixed(); s.replaceChildren(new Option(f ? 'Roll it' : `${now().name}, rolled`, ''), ...list().map(([v, name]) => new Option(name, v))); s.value = f ? now().id : ''; }; fills.push(fill);
      s.onchange = () => { set(s.value); draw(); for (const f of fills) f(); };
    };
    if (rules.length > 1) {
      const s = el('select'), l = el('label'); l.append(el('span', '', 'Rules'), s); s.dataset.row = 'rules'; for (const r of rules) s.append(new Option(r.name, r.id)); s.value = offer.rules; rows.append(l);
      const tell = () => { about.textContent = (rules.find(r => r.id === offer.rules) || {}).trial || ''; about.hidden = !about.textContent; }; tell();
      s.onchange = () => { fixed.rules = s.value !== rules[0].id; fixed.heroes.clear(); offer = { ...offer, rules: s.value, heroes: rollOffer({ rules: s.value, avoid: names }).heroes }; tell(); draw(); };   // other rules, other heroes
    }
    row('danger', 'Danger', { now: () => ({ id: offer.danger, name: cap(offer.danger) }), list: () => Object.keys(TOUGH).map(k => [k, cap(k)]), isFixed: () => fixed.danger,
      set: v => { fixed.danger = !!v; offer = { ...offer, danger: v || pick(Object.keys(TOUGH), Math.random) }; } });
    for (const T of ROWS) row(T.id, T.name, { now: () => ({ id: String(offer.rolls[T.id]), name: entryFor(T.id, offer.rolls).name }), isFixed: () => fixed.rolls.has(T.id),
      list: () => T.list.map((e, i) => [String(i + 1), entryFor(T.id, { ...offer.rolls, [T.id]: i + 1 }).name]).filter(([v, name], i, all) => (fixed.rolls.has(T.id) && v === String(offer.rolls[T.id])) || all.findIndex(x => x[1] === name) === i),
      set: v => { fixed.rolls[v ? 'add' : 'delete'](T.id); offer = { ...offer, rolls: opening({ ...offer.rolls, [T.id]: v ? +v : rollRow(T.id) }, [...fixed.rolls]) }; } });
    for (const f of fills) f(); open('place', `[data-doom="${at}"]`, [top, words, rows, about], rows.querySelector(`[data-row="${at}"]`));
  }
  function heroPage(i) {
    if (busy || leave) return; let cls = '';
    const name = el('h2'), sub = el('p'), s = el('select'), l = el('label'), box = el('input'), k = el('label', 'dkeep'), others = el('div', 'dmine');
    const tell = () => { const h = offer.heroes[i], p = look(h); name.textContent = p.name; sub.textContent = who(p) + (h.own ? ', one of yours' : ''); box.checked = fixed.heroes.has(i); };
    const swap = how => { offer = swapHero(offer, i, { avoid: names, ...how }); fixed.heroes.add(i); tell(); };
    const roll = iconed(button('', 'Roll another', () => swap({ cls })), 'die', 20); roll.dataset.doom = 'another';
    s.append(new Option('Any', ''), ...classesOf(offer.rules).map(c => new Option(c, c))); s.dataset.row = 'class'; s.onchange = () => { cls = s.value; if (cls) swap({ cls }); }; l.append(el('span', '', 'Class'), s);
    box.type = 'checkbox'; box.onchange = () => { fixed.heroes[box.checked ? 'add' : 'delete'](i); }; k.append(box, el('span', '', 'Reroll keeps this hero')); const rows = el('div', 'drows'); rows.append(l);
    const taken = new Set(offer.heroes.map(h => h.own)), list = mine(offer.rules).filter(c => !taken.has(c.id));
    if (list.length) others.append(el('h2', '', 'Or one of yours'), ...list.map(c => { const o = ownHero(c), b = iconed(button('gfchoice', null, () => { swap({ own: o }); leave(); }), classGlyph(c.class), 26), t = el('span'); b.dataset.own = c.id; t.append(el('b', '', o.name), el('small', '', who(o))); b.append(t); return b; }));
    tell(); sub.setAttribute('role', 'status'); open('hero', `[data-hero="${i}"]`, [name, sub, roll, rows, k, others], roll);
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
  body.append(...front); deal(); go.focus({ preventScroll: true });
  return { back: () => { if (busy || !leave) return false; leave(); return true; } };
}
