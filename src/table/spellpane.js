/* PD-413: the form a spell opens in the palette (whom, which slot, what it does), and the damage buttons on a spell's card. Rules: src/table/spells.js. */
import { undoPoint } from './undo.js';
import { spellTargets, diceAt, costText } from './spells.js';
import { takes, areaFor } from './burst.js';
import { changeHp } from './hppane.js';
import { rollDice, healNow } from './botrun.js';
import { resultOn } from './result.js';
import { nameOf } from './now.js';
import { askFirst } from './allowpane.js';
import { aimSpell } from '../map/mappane.js';

/** HP a creature has lost, from what the table knows (0 = full; unknown counts as hurt). */
export const missing = (g, k) => { const hp = k[0] === 'n' ? ((g.npcs || {})[k] || {}).hp : ((Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {card: {}}).card || {}).hp; return hp && hp.max ? Math.max(0, hp.max - (hp.cur ?? hp.max)) : 999; };
/** Whom a healing spell starts on: the fallen, else whoever has lost the largest part, else the first in the list (run 15, 013: it started on a caster at full HP). */
export const healFirst = (g, list) => (list.find(x => g.dying && g.dying[x.k]) || [...list].sort((a, b) => missing(g, b.k) - missing(g, a.k))[0] || {}).k;
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
/** Spend what it costs on the sheet and at the table. Returns the level it was cast at, or null when the sheet refused (nothing is spent then). */
function spend({ t, key, s, at, pd, note, extra = {} }) {
  undoPoint(t, 'spell', s.name, key);   // PD-464
  const r = pd.castNow(key.slice(2), s.id, at || undefined); if (!r || !r.ok) { note((r && r.error) || 'That spell cannot be cast now.', true); return null; }
  t.submit('g/cast', { key, name: s.name, time: s.time, level: r.level, ...(s.innate ? { innate: true } : {}), ...extra }); return r.level || s.level;
}
/** `mem` is the strip's memory: {cast: {id, on, at}}; `done` closes the palette. */
export function castForm({ t, g, key, s, mem, pd, $, note, done, isDM }) {
  const list = spellTargets(g, key, s), pick = mem.cast, on = list.some(x => x.k === pick.on) ? pick.on : s.kind === 'heal' ? healFirst(g, list) : (list[0] || {}).k, at = s.slots.includes(pick.at) ? pick.at : s.slots[0] || 0;
  const hold = { onpointerdown: ev => { ev.target.dataset.hold = Date.now(); }, onblur: ev => { delete ev.target.dataset.hold; } }, sel = (label, opts, cur, set) => $('select', { 'aria-label': label, ...hold, onchange: ev => { delete ev.target.dataset.hold; set(ev.target.value); t.emit('state'); } }, ...opts.map(([v, n]) => $('option', Object.assign({ value: String(v) }, v === cur ? { selected: '' } : {}), n)));
  const lv = s.innate || at || s.level, dice = diceAt(s.dice || s.dmg, s, at), aimed = s.kind === 'area', what = [s.kind === 'heal' && `heals ${dice}`, dice && s.kind !== 'heal' && `${dice} ${s.type}`, s.save && `DC ${s.dc} ${s.save.toUpperCase()} save${s.half ? ' for half' : ''}`, aimed && `${s.size} ft ${s.shape}`, costText(s)].filter(Boolean).join(', ');
  const go = () => {
    if (aimed) { done(); aimSpell(t, { ...s, dmg: dice, key, go: () => spend({ t, key, s, at, pd, note }) !== null }); return; }
    askFirst(t, { type: s.kind === 'heal' || s.kind === 'other' ? 'aid' : 'attack', key, text: `${nameOf(g, key)}: cast ${s.name}${on && on !== key ? ` on ${nameOf(g, on)}` : ''}` }, cast); done(); };
  const cast = g => {   // with the table as it is when the DM has allowed it
    const n = s.kind === 'heal' ? rollDice(dice) : 0, got = Math.min(n, missing(g, on)); if (spend({ t, key, s, at, pd, note, extra: { ...(on ? { on } : {}), ...(s.kind === 'heal' && !resultOn(g, key, isDM) ? { heal: got } : {}) } }) === null) return;
    if (s.kind === 'heal') healNow(t, g, key, on, n, pd, `${nameOf(g, key)}'s ${s.name} heals ${nameOf(g, on)}`, ` for ${got}`, () => {}, isDM);
    else if (s.kind !== 'other') t.submit('g/tpl', { ...areaFor(g.pos[on], { r: 0 }), by: key, spell: s.name, save: s.save, dc: s.dc, on, ...(dice ? { dmg: dice, type: s.type, half: !!s.half } : {}) }); };
  return $('div', { class: 'palgroup', 'data-group': 'cast' }, $('b', {}, s.name), $('small', { class: 'muted' }, what),
    list.length ? $('div', { class: 'arow' }, $('span', {}, 'On'), sel('Cast on', list.map(x => [x.k, x.k === key ? `yourself${s.kind === 'heal' && !missing(g, x.k) ? ', at full HP' : ''}` : `${nameOf(g, x.k)}${g.dying && g.dying[x.k] ? ' (down)' : ''}, ${x.d} ft${s.kind === 'heal' && !missing(g, x.k) ? ', at full HP' : ''}`]), on, v => { mem.cast = { ...pick, on: v }; })) : null,
    s.slots.length > 1 ? $('div', { class: 'arow' }, $('span', {}, 'With'), sel('Spell slot', s.slots.map(n => [n, `a ${ordinal(n)} level slot`]), at, v => { mem.cast = { ...pick, at: +v }; })) : null,
    s.ends ? $('small', { class: 'warn' }, `This ends your concentration on ${s.ends}.`) : null,
    s.kind === 'other' ? $('small', { class: 'spelltext' }, s.text) : null, s.kind === 'other' ? $('small', { class: 'muted' }, 'The app spends the action and the slot; the DM says what happens.') : null,
    $('div', { class: 'row' }, $('button', { class: 'small primary', onclick: go }, aimed ? 'Aim it on the map' : `Cast${lv && s.slots.length ? ` (${ordinal(lv)} level)` : ''}`), $('button', { class: 'small', onclick: done }, 'Cancel')));
}

/** The damage buttons on a spell's card (x = its g.tpl entry): roll it, then the DM applies it by the saves. Empty for a spell without damage. */
export function damageRow({ t, g, x, me, isDM, pd, $ }) {
  if (!x.dmg || !x.hits.length) return [];
  if (x.save && !x.half && x.hits.every(k => x.saves[k] === true)) return [$('p', { class: 'muted' }, `${x.spell} has no effect: ${x.hits.length > 1 ? 'everyone' : nameOf(g, x.hits[0])} saved.`)];   // nothing to roll
  const left = x.save ? x.hits.filter(k => x.saves[k] === undefined).length : 0, mine = x.a === me;
  const inp = isDM && x.n !== undefined ? $('input', { type: 'number', inputmode: 'numeric', min: '0', max: '999', value: String(x.n), style: 'width:5em', 'aria-label': `Damage of ${x.spell}, before the saves`, 'data-keep': 'tpln:' + x.id }) : null;   // PD-425: the DM may change it
  const typed = inp && document.querySelector(`#tabledrawer [data-keep="tpln:${x.id}"]`), label = v => { const n = /^\d{1,3}$/.test(v) ? +v : x.n; return `Apply ${x.save && x.hits.every(k => x.saves[k] === true) ? takes(x, n, true) : n} ${x.type}`; };
  if (inp) inp.addEventListener('input', () => { const b = inp.parentElement && inp.parentElement.querySelector('[data-apply]'); if (b) b.textContent = label(inp.value); });
  const apply = () => { const g1 = t.view().game, cur = (g1.tpl || []).find(y => y.id === x.id); if (!cur || cur.n === undefined) return; const all = inp && /^\d{1,3}$/.test(inp.value) ? +inp.value : cur.n; t.submit('g/tplclose', { id: x.id }); const parts = [];   // closed first: a second tap applies nothing
    for (const k of cur.hits.filter(k => g1.pos[k])) { let n = takes(cur, all, cur.saves[k] === true), why = ''; if (n && pd && pd.damageFor && k[0] !== 'n') { const r = pd.damageFor(k[0] === 'm' ? { monster: k.slice(2).replace(/\s+\d+$/, '') } : { cid: k.slice(2) }, n, cur.type, {}); if (r) { n = r.applied; why = r.why ? ` (${r.why})` : ''; } } t.submit('g/elog', { text: '', ev: { k: cur.save && cur.saves[k] === true ? 'save' : 'burn', ...(cur.by ? { a: cur.by } : {}), t: k, n, ...(cur.save && cur.saves[k] === true && n ? { w: 'half' } : {}), x: `${cur.spell}: ${all} ${cur.type}${why}` } }); if (n) changeHp(t, t.view().game, k, 'damage', n, pd, true); parts.push(`${nameOf(g1, k)}${cur.save && cur.saves[k] === true ? ' saves:' : ''} ${n}${why}`); }
    if (g1.enc) t.submit('g/elog', { text: `${cur.spell}: ${parts.join(', ')} damage.`.slice(0, 240), ev: false }); };
  return [$('div', { class: 'row' }, x.n === undefined ? (mine || isDM ? $('button', { class: 'small primary', onclick: () => t.submit('g/tpldmg', { id: x.id, n: rollDice(x.dmg) }) }, `Roll ${x.dmg} ${x.type}`) : $('span', { class: 'muted' }, 'The caster rolls the damage.'))
    : isDM ? inp : null, x.n === undefined ? null : isDM ? $('button', Object.assign({ class: 'small primary', 'data-apply': '', onclick: apply }, left ? { disabled: '' } : {}), label(typed ? typed.value : '')) : $('span', {}, `${x.n} ${x.type} damage: the DM applies it.`)),
    left && x.n !== undefined && isDM ? $('small', { class: 'muted' }, `Roll the saves first: ${left} to go.`) : null].filter(Boolean);
}
