/* PD-413: the form a spell opens in the palette (whom, which slot, what it does), and the damage buttons on a spell's card. Rules: src/table/spells.js. */
import { lookOfSpell } from '../map/shots.js';
import { undoPoint } from './undo.js';
import { spellTargets, diceAt, costText, manyAt, unitOf, harmWord, auraWith } from './spells.js';
import { payActs } from './powers.js';
import { spellsOn, markMoves } from './boons.js';
import { takes, areaFor } from './burst.js';
import { applyHit, castTemplate, castOwn, castAt, throwDamage } from './castrun.js';
import { ownRoll, after } from './ownroll.js';
import { lineText, logNamer } from './events.js';
import { sidesOfRoll } from './owndice.js';
import { rollDice, healNow } from './botrun.js';
import { resultOn } from './result.js';
import { nameOf } from './now.js';
import { askFirst } from './allowpane.js';
import { aimSpell } from '../map/mappane.js';
import { putAway } from './hand.js';

/** HP a creature has lost, from what the table knows (0 = full; unknown counts as hurt). */
export const missing = (g, k) => { const hp = k[0] === 'n' ? ((g.npcs || {})[k] || {}).hp : ((Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {card: {}}).card || {}).hp; return hp && hp.max ? Math.max(0, hp.max - (hp.cur ?? hp.max)) : 999; };
/** Whom a healing spell starts on: the fallen, else whoever has lost the largest part, else the first in the list (run 15, 013: it started on a caster at full HP). */
export const healFirst = (g, list) => (list.find(x => g.dying && g.dying[x.k]) || [...list].sort((a, b) => missing(g, b.k) - missing(g, a.k))[0] || {}).k;
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
/** Spend what it costs on the sheet and at the table. Returns the level it was cast at, or null when the sheet refused (nothing is spent then). */
function spend({ t, key, s, at, pd, note, extra = {} }) {
  undoPoint(t, 'spell', s.name, key);   // PD-464
  if (s.boon === 'hunters-mark' && markMoves(t.view().game, key)) return t.submit('g/eact', { key, act: 'bonus' }) ? s.level : null;   // MD-203: it moves on without a slot
  const r = pd.castNow(key.slice(2), s.id, at || undefined); if (!r || !r.ok) { note((r && r.error) || 'That spell cannot be cast now.', true); return null; }
  t.submit('g/cast', { key, name: s.name, time: s.time, level: r.level, ...(s.innate ? { innate: true } : {}), ...extra }); return r.level || s.level;
}
/** `mem` is the strip's memory: {cast: {id, on, at}}; `done` closes the palette. */
export function castForm({ t, g, key, s, mem, pd, $, note, done, isDM }) {
  const list = spellTargets(g, key, s, pd), pick = mem.cast, on = list.some(x => x.k === pick.on) ? pick.on : s.kind === 'heal' ? healFirst(g, list) : (list[0] || {}).k, at = s.slots.includes(pick.at) ? pick.at : s.slots[0] || 0;
  const hold = { onpointerdown: ev => { ev.target.dataset.hold = Date.now(); }, onblur: ev => { delete ev.target.dataset.hold; } }, sel = (label, opts, cur, set) => $('select', { 'aria-label': label, ...hold, onchange: ev => { delete ev.target.dataset.hold; set(ev.target.value); t.emit('state'); } }, ...opts.map(([v, n]) => $('option', Object.assign({ value: String(v) }, v === cur ? { selected: '' } : {}), n)));
  const ways = (s.ways || []).filter(w => payActs(g, key, w.acts)), way = ways.find(w => w.acts === pick.acts) || ways.at(-1), acts = way ? way.acts : s.acts, unit = unitOf(s), slotName = n => s.unit ? `${unit} ${n}` : `${ordinal(n)} level`;   // MD-141
  const most = manyAt(s, at), several = most > 1, has = x => !!s.boon && !!spellsOn(g, x.k)[s.boon], ons = !several ? [on] : (pick.ons || [...list].sort((a, b) => has(a) - has(b) || (s.kind === 'heal' ? missing(g, b.k) - missing(g, a.k) : 0)).slice(0, most).map(x => x.k)).filter(k => list.some(x => x.k === k)).slice(0, most);   // MD-50: Bless and Bane reach several
  const lv = s.innate || at || s.level, dice = diceAt(way ? way.dmg : s.dice || s.dmg, s, at), aimed = s.kind === 'area', what = [s.kind === 'heal' && `heals ${dice}`, s.does, dice && s.kind !== 'heal' && `${dice} ${s.type}`, s.save && `DC ${s.dc} ${s.saveName || s.save.toUpperCase()} save${s.half ? ' for half' : ''}`, aimed && `${s.size} ft ${s.shape}`, costText(s)].filter(Boolean).join(', ');
  const go = () => {
    if (aimed) { done(); aimSpell(t, { ...s, dmg: dice, key, go: () => spend({ t, key, s, at, pd, note, extra: acts ? { acts } : {} }) !== null }); return; }
    askFirst(t, { type: s.kind === 'heal' || s.kind === 'other' || (s.kind === 'boon' && (!s.save || s.around)) ? 'aid' : 'attack', key, text: `${nameOf(g, key)}: cast ${s.name}${several ? ` on ${ons.map(k => nameOf(g, k)).join(', ')}` : on && on !== key ? ` on ${nameOf(g, on)}` : ''}` }, cast); done(); };
  const cast = g => several && s.kind === 'save' ? after(ownRoll(t, { key, title: `${nameOf(g, key)}: ${s.name}`, sub: `${dice} ${s.type} damage`, means: n => `${s.name}, ${n} ${s.type} damage`, dice: sidesOfRoll(dice), back: true }, rng => rollDice(dice, rng)), n => castNow(t.view().game, n)) : s.kind !== 'heal' ? castNow(g, 0) : after(ownRoll(t, { key, title: `${nameOf(g, key)}: ${s.name}`, sub: `${several ? ons.map(k => nameOf(g, k)).join(', ') : nameOf(g, on)} ${several && ons.length > 1 ? 'get' : 'gets'} back ${dice}`, means: n => lineText({ k: 'heal', a: key, t: on, n }, logNamer(g)), dice: sidesOfRoll(dice), back: true }, rng => rollDice(dice, rng)), n => castNow(t.view().game, n));   // MD-88: thrown before anything is spent
  const castNow = (g, n) => {   // with the table as it is when the DM has allowed it
    const got = Math.min(n, missing(g, on)); if (spend({ t, key, s, at, pd, note, extra: { ...(acts ? { acts } : {}), ...(on && !several && s.boon !== 'blessing' && !s.around ? { on } : {}), ...(s.kind === 'heal' && !several && !resultOn(g, key, isDM) ? { heal: got } : {}) } }) === null) return;
    if (s.kind === 'heal' && several) for (const k of ons) healNow(t, t.view().game, key, k, n, pd, `${nameOf(g, key)}'s ${s.name} heals ${nameOf(g, k)}`, ` for ${Math.min(n, missing(g, k))}`, () => {}, isDM);
    else if (s.kind === 'heal') healNow(t, g, key, on, n, pd, `${nameOf(g, key)}'s ${s.name} heals ${nameOf(g, on)}`, ` for ${got}`, () => {}, isDM);
    else if (s.kind === 'boon') { if (!s.save || s.around) t.submit('g/boon', { key, name: s.boon, on: ons, ...auraWith(s, at) }); else for (const k of ons) castTemplate(t, { ...areaFor(g.pos[k], { r: 0 }), by: key, spell: s.name, save: s.save, dc: s.dc, on: k, boon: s.boon, look: 'hex' }); }
    else if (several) castAt(t, { by: key, spell: s.name, save: s.save, dc: s.dc, dmg: dice, type: s.type, half: !!s.half, ...lookOfSpell(s) }, ons, n);
    else if (s.kind !== 'other') castOwn(t, { ...areaFor(g.pos[on], { r: 0 }), by: key, spell: s.name, save: s.save, dc: s.dc, on, ...(dice ? { dmg: dice, type: s.type, half: !!s.half } : {}), ...(s.leaves ? { leaves: s.leaves } : {}), ...lookOfSpell(s) }); };
  return $('div', { class: 'palgroup', 'data-group': 'cast' }, $('b', {}, s.name), $('small', { class: 'muted' }, what),
    several ? $('div', { class: 'row', role: 'group', 'aria-label': `Cast ${s.name} on` }, $('span', {}, `On up to ${most}`), ...list.map(x => { const yes = ons.includes(x.k); return $('button', { class: 'small' + (yes ? ' primary' : ''), 'aria-pressed': String(yes), onclick: () => { mem.cast = { ...pick, ons: yes ? ons.filter(k => k !== x.k) : [...ons, x.k].slice(-most) }; t.emit('state'); } }, `${x.k === key ? 'yourself' : nameOf(g, x.k)}, ${x.d} ft${has(x) ? ' (has it)' : ''}`); })) : null,
    list.length && !several && !s.around ? $('div', { class: 'arow' }, $('span', {}, 'On'), sel('Cast on', list.map(x => [x.k, x.k === key ? `yourself${s.kind === 'heal' && !missing(g, x.k) ? ', at full HP' : ''}` : `${nameOf(g, x.k)}${g.dying && g.dying[x.k] ? ' (down)' : ''}, ${x.d} ft${s.kind === 'heal' && !missing(g, x.k) ? ', at full HP' : ''}`]), on, v => { mem.cast = { ...pick, on: v }; })) : null,
    ways.length > 1 ? $('div', { class: 'arow' }, $('span', {}, 'With'), sel('Actions', ways.map(w => [w.acts, `${w.acts} action${w.acts > 1 ? 's' : ''}: ${w.dmg}`]), acts, v => { mem.cast = { ...pick, acts: +v }; })) : null,
    s.slots.length > 1 ? $('div', { class: 'arow' }, $('span', {}, 'With'), sel('Spell slot', s.slots.map(n => [n, `a ${slotName(n)} slot`]), at, v => { mem.cast = { ...pick, at: +v }; })) : null,
    s.boon === 'hunters-mark' && markMoves(g, key) ? $('small', { class: 'muted' }, 'The one you marked has fallen: the mark moves on without a slot.') : s.ends ? $('small', { class: 'warn' }, `This ends your concentration on ${s.ends}.`) : null,
    s.kind === 'other' ? $('small', { class: 'spelltext' }, s.text) : null, s.kind === 'other' ? $('small', { class: 'muted' }, 'The app spends the action and the slot; the DM says what happens.') : null,
    $('div', { class: 'row' }, $('button', { class: 'small primary', ...(several && !ons.length ? { disabled: '' } : {}), onclick: go }, aimed ? 'Aim it on the map' : `Cast${lv && s.slots.length ? ` (${slotName(lv)})` : ''}`), $('button', { class: 'small', onclick: done }, 'Cancel')));
}

/** The damage buttons on a spell's card (x = its g.tpl entry): roll it, then the DM applies it by the saves. Empty for a spell without damage. */
export function damageRow({ t, g, x, me, isDM, pd, $, self = false }) {
  if (!x.dmg || !x.hits.length) return [];
  if (self && x.n !== undefined) return [$('p', { class: 'muted' }, `${x.n} ${harmWord(x)}: each gets their share when their save is in.`)];   // PD-465
  if (x.save && !x.half && x.hits.every(k => x.saves[k] === true)) return [$('p', { class: 'muted' }, `${x.spell} has no effect: ${x.hits.length > 1 ? 'everyone' : nameOf(g, x.hits[0])} saved.`)];   // nothing to roll
  const left = x.save ? x.hits.filter(k => x.saves[k] === undefined).length : 0, mine = x.a === me && !putAway(g, me, x.by);
  const inp = isDM && x.n !== undefined ? $('input', { type: 'number', inputmode: 'numeric', min: '0', max: '999', value: String(x.n), style: 'width:5em', 'aria-label': `Damage of ${x.spell}, before the saves`, 'data-keep': 'tpln:' + x.id }) : null;   // PD-425: the DM may change it
  const typed = inp && document.querySelector(`#tabledrawer [data-keep="tpln:${x.id}"]`), label = v => { const n = /^\d{1,3}$/.test(v) ? +v : x.n; return `Apply ${x.save && x.hits.every(k => x.saves[k] === true) ? Math.max(...x.hits.map(k => takes(x, n, true, g, undefined, k))) : n} ${x.type}`; };
  if (inp) inp.addEventListener('input', () => { const b = inp.parentElement && inp.parentElement.querySelector('[data-apply]'); if (b) b.textContent = label(inp.value); });
  const apply = () => { const g1 = t.view().game, cur = (g1.tpl || []).find(y => y.id === x.id); if (!cur || cur.n === undefined) return; const all = inp && /^\d{1,3}$/.test(inp.value) ? +inp.value : cur.n; t.submit('g/tplclose', { id: x.id }); const parts = [];   // closed first: a second tap applies nothing
    for (const k of cur.hits.filter(k => g1.pos[k] && !(cur.done || []).includes(k))) parts.push(applyHit(t, g1, cur, k, all, pd));
    if (g1.enc) t.submit('g/elog', { text: `${cur.spell}: ${parts.join(', ')} damage.`.slice(0, 240), ev: false }); };
  return [$('div', { class: 'row' }, x.n === undefined ? (mine || isDM ? $('button', { class: 'small primary', onclick: () => throwDamage(t, x) }, `Roll ${x.dmg} ${x.type}`) : $('span', { class: 'muted' }, 'The caster rolls the damage.'))
    : isDM ? inp : null, x.n === undefined ? null : isDM ? $('button', Object.assign({ class: 'small primary', 'data-apply': '', onclick: apply }, left ? { disabled: '' } : {}), label(typed ? typed.value : '')) : $('span', {}, `${x.n} ${harmWord(x)}: the DM applies it.`)),
    left && x.n !== undefined && isDM ? $('small', { class: 'muted' }, `Roll the saves first: ${left} to go.`) : null].filter(Boolean);
}
