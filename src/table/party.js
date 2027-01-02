/* PD-451: the party for a "Just me" table (docs/design/solo-adventure.md): tick bag characters, fill up to four with temporary ones, and keep whom you like.
   A temporary character is an ordinary sheet in the bag's store with `temporary: {room, at, since}`, so it plays, saves and reloads like any other; the bag's own lists and files leave it out.
   Nothing here is shared game state: who is temporary is this device's business alone. `since` is the table's fight count when it joined or was last dealt with. */
import { SHEETS, DEFAULT_RULES, passivePerception, speedOf, initiativeBonus, deathOf, levelOf, levelUpReady, slotMax, slotsLeft } from '../characters.js';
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
export const PARTY_CSS = `#tabledrawer [data-who] label.prow{min-height:44px;cursor:pointer;flex-wrap:nowrap;margin:0}#tabledrawer [data-who] label.prow input{flex:none;width:22px;height:22px}#tabledrawer [data-joined] button{min-height:44px}`;

const chars = () => (((host() || {}).bag || {}).characters) || [];
/** True for a temporary character; takes a sheet or its id (this device's). */
export const isTemporary = x => !!(typeof x === 'string' ? chars().find(c => c.id === x) : x)?.temporary;

const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const hexOf = s => { const h = hue(s), f = n => { const k = (n + h / 30) % 12, v = 0.5 - 0.25 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };   // HSL(h, .5, .5)
/** A character's public card. AC and speed come from the sheet's own sums with the rules pack (host().defenseOf), so armor and a shield in hand count (run 10 friction 003: the table worked AC out without the pack, and every shield and armor was skipped). */
export const cardFor = ch => {
  let d = null; try { d = host() && host().defenseOf && host().defenseOf(ch.id); } catch {}
  if (!d) { let ac = ch.ac; try { const a = (!ch.system || ch.system === '5e') && acOf(ch, null); if (a && Number.isFinite(a.ac)) ac = a.ac; } catch {} d = { ac, speed: speedOf(ch) }; }
  const left = slotsLeft(ch), slots = slotMax(ch).map((n, i) => [i + 1, left[i], n]).filter(s => s[2]);   // MD-292
  return publicCard(ch, { slots, ac: d.ac, hp: ch.hp && { cur: ch.hp.cur ?? ch.hp.max, max: ch.hp.max }, conds: ch.conditions, pp: passivePerception(ch), speed: d.speed, med: d.med, init: initiativeBonus(ch), dv: rulesetOfTable({ rules: ch.system }).light.darkvision({ species: ch.species, features: (ch.features || []).map(f => String((f && f.name) || f || '')), items: (ch.items || []).filter(i => i.equipped).map(i => String(i.name || '')) }), exh: (ch.conditions || []).some(c => /^exhausted/i.test(c)) ? ch.exhaustion || 1 : 0, rope: (ch.items || []).some(i => /\brope\b/i.test(i.name) && i.uses !== 0), fly: /\bfly\b/i.test(ch.moves || '') || (ch.items || []).some(i => i.equipped && /winged boots|broom of flying|wings of flying/i.test(i.name)) });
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
  for (const c of [...chars()]) if (c.temporary && !c.temporary.stay && c.temporary.room !== room && c.temporary.at < old) pd.charOps.remove(c.id);   // strangers of a table left more than a day ago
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

/* MD-257 (owner, 2026-12-31): who joined for this game, from the menu whenever one likes (Party), and nothing that asks after a fight. Whoever is not kept goes with the game; before a new one starts they are offered once more (game/start.js). */
let kept = { room: '', names: [], ids: [] };
/** May this one be kept: made for the game, and not somebody else's that only visits. */
export const mayKeep = c => !!(c && c.temporary && !c.temporary.visit && !c.temporary.lent);
/** Was it kept in this game? */
export const wasKept = cid => kept.ids.includes(cid);
/** Keep a temporary character: it is an ordinary bag character from now on, as it stands. */
export function keepCharacter(t, cid) {
  const pd = host(), c = chars().find(x => x.id === cid); if (!c || !c.temporary || c.temporary.lent) return false;
  if (!pd.charOps.edit(cid, { temporary: undefined }).ok) return false;
  pd.save(); if (kept.room !== roomOf(t)) kept = { room: roomOf(t), names: [], ids: [] }; kept.names.push(c.name); kept.ids.push(cid); t.emit('state'); return true;
}
/** Is there anybody to look at? */
export const anyJoined = (t, g) => tempsAt(t, g).length > 0;
/** The sheet: the living first, then the fallen; a tap on a name opens the character. */
export function joinedSheet({ t, g, $ }) {
  const temps = tempsAt(t, g), names = kept.room === roomOf(t) ? kept.names : [], list = [...temps.filter(c => !isFallen(g, c)), ...temps.filter(c => isFallen(g, c))];
  return [$('p', { class: 'muted' }, list.length ? 'They were made for this game and go when it ends. Keep puts one among your own characters, as they are now; they play on here all the same.' : 'Nobody here was made for this game alone.'),
    names.length ? $('p', { role: 'status', 'data-kept': '' }, `${names.join(', ')}: among your characters.`) : null,
    ...list.map(c => { const gone = isFallen(g, c); return $('div', { class: 'prow', 'data-joined': c.name, ...(gone ? { 'data-fallen': '' } : {}) }, $('div', { class: 'nm' }, $('div', {}, sheetName($, c.id, c.name)),
      $('div', { class: 'st' }, `${kind(c)}${gone ? ' · fallen' : `${c.hp ? ` · HP ${c.hp.cur ?? c.hp.max}/${c.hp.max}` : ''} · XP ${c.xp || 0}${seatOf(g, c.id) ? '' : ' · not in the party now'}`}`)),
      $('button', { class: 'small', 'aria-label': `Keep ${c.name}`, onclick: () => keepCharacter(t, c.id) }, 'Keep')); })].filter(Boolean);
}
