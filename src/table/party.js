/* PD-451: the party for a "Just me" table (docs/design/solo-adventure.md): tick bag characters, fill up to four with temporary ones, and keep the survivors.
   A temporary character is an ordinary sheet in the bag's store with `temporary: {room, at, since}`, so it plays, saves and reloads like any other; the bag's own lists and files leave it out.
   Nothing here is shared game state: who is temporary is this device's business alone. `since` is the table's fight count when it joined or was last dealt with: a later fight that is over offers the survivors card. */
import { SHEETS, DEFAULT_RULES, passivePerception, speedOf, initiativeBonus, deathOf, levelOf, levelUpReady } from '../characters.js';
import { acOf } from '../armor.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { publicCard } from './project.js';
import { initials } from './initials.js';
import { isGone, deadTag } from './dead.js';
import { sheetName } from './sheetlink.js';
import { host } from './host.js';
import { isGuests } from './owners.js';
import { hiddenLeft } from '../map/mappane.js';

export const PARTY_SIZE = 4;
export const PARTY_CSS = `#tabledrawer [data-who] label.prow{min-height:44px;cursor:pointer;flex-wrap:nowrap;margin:0}#tabledrawer [data-who] label.prow input{flex:none;width:22px;height:22px}#tabledrawer [data-survivors] button{min-height:44px}`;

const chars = () => (((host() || {}).bag || {}).characters) || [];
/** True for a temporary character; takes a sheet or its id (this device's). */
export const isTemporary = x => !!(typeof x === 'string' ? chars().find(c => c.id === x) : x)?.temporary;

const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const hexOf = s => { const h = hue(s), f = n => { const k = (n + h / 30) % 12, v = 0.5 - 0.25 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };   // HSL(h, .5, .5)
/** A character's public card. AC and speed come from the sheet's own sums with the rules pack (host().defenseOf), so armor and a shield in hand count (run 10 friction 003: the table worked AC out without the pack, and every shield and armor was skipped). */
export const cardFor = ch => {
  let d = null; try { d = host() && host().defenseOf && host().defenseOf(ch.id); } catch {}
  if (!d) { let ac = ch.ac; try { const a = (!ch.system || ch.system === '5e') && acOf(ch, null); if (a && Number.isFinite(a.ac)) ac = a.ac; } catch {} d = { ac, speed: speedOf(ch) }; }
  return publicCard(ch, { ac: d.ac, hp: ch.hp && { cur: ch.hp.cur ?? ch.hp.max, max: ch.hp.max }, conds: ch.conditions, pp: passivePerception(ch), speed: d.speed, med: d.med, init: initiativeBonus(ch), dv: rulesetOfTable({ rules: ch.system }).light.darkvision({ species: ch.species, features: (ch.features || []).map(f => String((f && f.name) || f || '')), items: (ch.items || []).filter(i => i.equipped).map(i => String(i.name || '')) }), exh: (ch.conditions || []).some(c => /^exhausted/i.test(c)) ? ch.exhaustion || 1 : 0 });
};

/* ---- pure ---- */
/** The four jobs of a party and the classes that do each; a class's first listing is the job it covers. */
export const ROLES = { front: ['Fighter', 'Barbarian', 'Paladin'], healer: ['Cleric', 'Druid', 'Bard'], arcane: ['Wizard', 'Sorcerer', 'Warlock'], skill: ['Rogue', 'Ranger', 'Monk'] };
const roleOf = cls => Object.keys(ROLES).find(r => ROLES[r].some(c => c.toLowerCase() === String(cls || '').toLowerCase()));
/** n classes to add to a party that has `have`: the missing jobs first (front, healer, arcane, skill), and no class twice while another will do. */
export function pickClasses(have, n, rng = Math.random) {
  const all = [...have], out = [], one = l => l[Math.floor(rng() * l.length)];
  for (let i = 0; i < n; i++) {
    const count = r => all.filter(c => roleOf(c) === r).length, names = Object.keys(ROLES), least = Math.min(...names.map(count)), role = names.find(r => count(r) === least);
    const has = new Set(all.map(c => String(c).toLowerCase())), fresh = ROLES[role].filter(c => !has.has(c.toLowerCase())), cls = one(fresh.length ? fresh : ROLES[role]);
    out.push(cls); all.push(cls);
  }
  return out;
}
/** The same for the rules `system`: a class they do not have, or that is not rolled there, becomes one they have. */
export function classesFor(system, have, n, rng = Math.random) {
  const S = SHEETS[system] || {}, known = Object.keys(S.classes || {}).filter(k => !(S.notRolled || []).includes(k));
  return pickClasses(have, n, rng).map(want => {
    if (!known.length || known.includes(want)) return want; const same = (Object.values(ROLES).find(l => l.includes(want)) || []).filter(c => known.includes(c)), from = same.length ? same : known; return from[Math.floor(rng() * from.length)];   // one that does the same in a party, where there is one
  });
}
/** The level a newcomer joins at: the middle of the party's (the lower of two middles), 1 with nobody there. */
export const partyLevel = levels => levels.length ? [...levels].sort((a, b) => a - b)[(levels.length - 1) >> 1] : 1;
const fighting = g => !!(g.enc && (g.enc.phase === 'combat' || g.enc.phase === 'rolling') && !g.enc.defeat);
/** Should the survivors card be up for this temporary character: a fight begun after it joined is over (or lost). */
export const overFor = (g, ch) => !!(ch && ch.temporary) && (g.combats | 0) > ch.temporary.since && !fighting(g);
export const isFallen = (g, ch) => isGone(g, 'c:' + ch.id) || deathOf(ch).dead;

/* ---- table ---- */
const roomOf = t => (t.meta && t.meta.roomId) || 'x';
const seatOf = (g, cid) => Object.entries(g.cards).find(([, c]) => !c.away && c.card.cid === cid);
/** Temporary characters of this table: made for it, or sitting at it. */
const tempsAt = (t, g) => chars().filter(c => c.temporary && !c.temporary.visit && !isGuests(g, 'c:' + c.id) && (c.temporary.room === roomOf(t) || seatOf(g, c.id)));   // MD-129: not one a guest plays, nor one that only visits
/** Put a character of this device's bag at the table (the DM's device). */
export function seatCharacter(t, ch, bot = true) {
  const card = cardFor(ch); t.submit('g/seat', { bot, card, token: { kind: 'disc', color: hexOf(card.name), initial: initials(card.name) } });
}
export function unseat(t, cid) {
  const g = t.view().game, e = seatOf(g, cid); if (!e || !e[1].seat) return;
  if (g.pos['c:' + cid]) t.submit('g/unplace', { key: 'c:' + cid });
  t.submit('g/unseat', { id: e[0] });
}

const FILLED = t => 'md.party.filled.' + roomOf(t);
/** How many were added while some of the party lay dead (MD-51): they are the replacements, nobody else comes for those. Asked once: it is forgotten then. */
export function takeFilled(t) { try { const n = localStorage.getItem(FILLED(t)) | 0; localStorage.removeItem(FILLED(t)); return n; } catch { return 0; } }
let filling = null;
/** Make temporary characters until `size` living ones are at the table; resolves with their ids. Their level matches the party's and their classes fill its gaps. */
export function fillParty(t, { size = PARTY_SIZE, rng = Math.random } = {}) {
  if (!filling) filling = (async () => { try { return await fill(t, size, rng); } finally { filling = null; } })();
  return filling;
}
async function fill(t, size, rng) {
  const pd = host(); if (!pd || !pd.randomCharacter || !pd.charOps) return [];
  const room = roomOf(t), old = Date.now() - 864e5;
  for (const c of [...chars()]) if (c.temporary && c.temporary.room !== room && c.temporary.at < old) pd.charOps.remove(c.id);   // strangers of a table left more than a day ago
  const g = t.view().game, here = Object.values(g.cards).filter(c => !c.away && !isGone(g, 'c:' + c.card.cid));
  const sheets = here.map(c => chars().find(x => x.id === c.card.cid)).filter(x => !x || !deathOf(x).dead);
  const level = partyLevel(here.map(c => (chars().find(x => x.id === c.card.cid) ? levelOf(chars().find(x => x.id === c.card.cid)) : c.card.level) || 1));
  const made = [], system = g.rules || DEFAULT_RULES;
  for (const cls of classesFor(system, here.map(c => c.card.cls), size - sheets.length, rng)) {
    const id = await pd.randomCharacter({ system, class: cls, level, temporary: { room, at: Date.now(), since: g.combats | 0 } });
    seatCharacter(t, chars().find(c => c.id === id)); made.push(id);
  }
  if (made.length && Object.values(g.cards).some(c => !c.away && isGone(g, 'c:' + c.card.cid))) try { localStorage.setItem(FILLED(t), String((localStorage.getItem(FILLED(t)) | 0) + made.length)); } catch {}
  pd.save(); t.emit('state'); return made;
}

const SOLO = t => 'md.party.solo.' + roomOf(t);
/** A "Just me" table (MD-129): this device started the game from that button (remembered across reloads) and still runs it. It keeps running itself whoever else is here: guests watch, join in and leave.
    False on a guest's device (it has no such mark) and while somebody else has the DM role. */
export function isSolo(t, view, started) {
  const host = view && view.host, dm = (view && view.game && view.game.dm) || host, other = !!(view && view.me && dm && dm !== view.me);
  try { if (started && (!host || host === view.me)) localStorage.setItem(SOLO(t), '1'); return !other && localStorage.getItem(SOLO(t)) === '1'; } catch { return !other && !!started; }
}

const kind = c => [c.species, c.class, levelOf(c)].filter(Boolean).join(' ');
/** "Who is going?": a tick seats a character (a bot plays it), and one button fills the party with temporary ones. */
export function renderWho({ table: t, g, $ }) {
  if (fighting(g) || !host() || !host().randomCharacter) return null;
  const temps = tempsAt(t, g), list = [...chars().filter(c => !c.temporary && (!isFallen(g, c) || seatOf(g, c.id))), ...temps];
  const n = Object.values(g.cards).filter(c => !c.away && !isGone(g, 'c:' + c.card.cid)).length;
  return $('div', { class: 'card', 'data-who': '' }, $('h2', {}, 'Who is going?'),
    list.map(c => { const e = seatOf(g, c.id), fixed = (e && !e[1].seat) || (!e && isFallen(g, c));
      return $('label', { class: 'prow', 'data-going': c.name }, $('input', Object.assign({ type: 'checkbox', 'aria-label': `${c.name} is going`, onchange: ev => { if (ev.target.checked) seatCharacter(t, c); else unseat(t, c.id); } }, e ? { checked: '' } : {}, fixed ? { disabled: '' } : {})),
        $('div', { class: 'nm' }, $('div', {}, c.name + deadTag(g, 'c:' + c.id, deathOf(c).dead)), $('div', { class: 'st' }, `${kind(c)}${c.temporary ? ' · temporary' : ''}`))); }),
    $('div', { class: 'row' }, $('button', Object.assign({ 'data-fill': '', onclick: ev => { ev.target.disabled = true; fillParty(t).catch(e => console.warn('fill party', e)); } }, n >= PARTY_SIZE ? { disabled: '' } : {}), `Fill the party to ${PARTY_SIZE}`)));
}

/* The card after a fight. Letting go can be undone until Done, so what left is kept on this device. */
const GONE = t => 'md.party.gone.' + roomOf(t);
const goneOf = t => { try { return JSON.parse(localStorage.getItem(GONE(t))) || []; } catch { return []; } };
const setGone = (t, l) => { try { l.length ? localStorage.setItem(GONE(t), JSON.stringify(l)) : localStorage.removeItem(GONE(t)); } catch {} };
let kept = { room: '', names: [] };
const stamp = (t, g, since) => { for (const c of tempsAt(t, g)) host().charOps.edit(c.id, { temporary: { ...c.temporary, since } }); host().save(); };
/** Put the survivors card up now, whether or not a fight has just ended. */
export function showSurvivors(t) { stamp(t, t.view().game, -1); t.emit('state'); }
/** Keep a temporary character: it is an ordinary bag character from now on, as it stands. */
export function keepCharacter(t, cid) {
  const pd = host(), c = chars().find(x => x.id === cid); if (!c || !c.temporary) return false;
  if (!pd.charOps.edit(cid, { temporary: undefined }).ok) return false;
  pd.save(); if (kept.room !== roomOf(t)) kept = { room: roomOf(t), names: [] }; kept.names.push(c.name); t.emit('state'); return true;
}
function letGo(t) {
  const pd = host(), g = t.view().game, list = tempsAt(t, g);
  setGone(t, [...goneOf(t), ...list.map(c => ({ snap: pd.charOps.snapshot(c.id), seated: !!seatOf(g, c.id) }))]);
  for (const c of list) { unseat(t, c.id); pd.charOps.remove(c.id); }
  pd.save(); t.emit('state');
}
function undoGo(t) {
  const pd = host(), since = t.view().game.combats | 0;
  for (const { snap, seated } of goneOf(t)) { pd.charOps.restore(snap); if (seated) seatCharacter(t, snap.c); pd.charOps.edit(snap.c.id, { temporary: { ...snap.c.temporary, since: since - 1 } }); }
  setGone(t, []); pd.save(); t.emit('state');
}
/** The survivors card, or null when there is nothing to say (the DM's device). */
export function renderSurvivors({ table: t, g, $ }) {
  const pd = host(); if (!pd || !pd.charOps) return null;
  const temps = tempsAt(t, g), up = temps.some(c => overFor(g, c)) && !!(!g.enc || g.enc.defeat || !hiddenLeft(t) || temps.some(c => c.temporary.since < 0)), gone = goneOf(t), names = kept.room === roomOf(t) ? kept.names : [];
  if (!up && !gone.length && !names.length) return null;
  const living = up ? temps.filter(c => !isFallen(g, c)) : [], fallen = up ? temps.filter(c => isFallen(g, c)) : [];
  const done = () => { kept.names = []; setGone(t, []); if (up) stamp(t, g, g.combats | 0); t.emit('state'); };
  return $('div', { class: 'card', 'data-pending': '', 'data-survivors': '', 'data-key': 'survivors' }, $('h2', {}, 'Survivors'),
    living.length ? $('p', { class: 'muted' }, 'Keep puts a temporary character in your bag.') : null,
    living.map(c => $('div', { class: 'prow', 'data-survivor': c.name }, $('div', { class: 'nm' }, $('div', {}, sheetName($, c.id, c.name)),
      $('div', { class: 'st' }, `${kind(c)}${c.hp ? ` · HP ${c.hp.cur ?? c.hp.max}/${c.hp.max}` : ''} · XP ${c.xp || 0}${levelUpReady(c) ? ' · can level up' : ''}`)),
      $('button', { class: 'small', 'aria-label': `Keep ${c.name}`, onclick: () => keepCharacter(t, c.id) }, 'Keep'))),
    fallen.map(c => $('div', { class: 'prow', 'data-fallen': c.name }, $('div', { class: 'nm' }, $('div', {}, c.name), $('div', { class: 'st' }, `${kind(c)} · fallen`)))),
    names.length ? $('p', { role: 'status', 'data-kept': '' }, `${names.join(', ')}: in your bag.`) : null,
    gone.length ? $('p', { class: 'muted', role: 'status', 'data-let-go': '' }, `Let go: ${gone.map(x => x.snap.c.name).join(', ')}.`) : null,
    $('div', { class: 'row' },
      living.length || fallen.length ? $('button', { class: 'small', onclick: () => letGo(t) }, living.length ? (living.length < temps.length || names.length ? 'Let the others go' : 'Let them go') : 'Clear the fallen') : null,
      gone.length ? $('button', { class: 'small', onclick: () => undoGo(t) }, 'Undo') : null,
      $('button', { class: 'small', onclick: done }, living.length || fallen.length ? 'Decide later' : 'Done')));
}
