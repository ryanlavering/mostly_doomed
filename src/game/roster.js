// New game and party (docs/design/first-settling.md, lane B): who is at the table, changed only through table ops, and the last game's party, kept on this device.
// Each op can be refused: every function here says false then, and the screen tells the person.
// The rule set (docs/design/rule-sets.md) of a game is g.rules; this file is where New game asks about it.
import { seatCharacter, isTemporary } from '../table/party.js';
import { isGone } from '../table/dead.js';
import { SHEETS, DEFAULT_RULES, rulesOf, deathOf } from '../characters.js';
import { host } from '../table/host.js';
import { clearLocal } from '../map/mappane.js';
import { clearScene } from '../table/scenepane.js';
import { clearWorld } from '../table/journey.js';
import { clearStory } from '../table/story.js';
import { clearSaga } from '../table/saga.js';
import { clearCampaign } from '../table/campaign.js';
import { clearQuests } from '../table/quests.js';
import { clearCast } from '../table/cast.js';

/** The rule sets a game can be made with. The debug toy system is not one of them, nor one still being written. */
export const ruleSets = () => Object.keys(SHEETS).filter(k => k !== 'toy' && !SHEETS[k].draft);
export const rulesName = id => (SHEETS[id] && SHEETS[id].name) || id;
/** What a set of rules still lacks, for whoever is about to choose it (MD-127); '' for a finished one. */
export const rulesTrial = id => (SHEETS[id] && SHEETS[id].trial) || '';
export const tableRules = g => (g && g.rules) || DEFAULT_RULES;
export const fits = (g, ch) => rulesOf(ch) === tableRules(g);

const LAST = 'md.party.last';
export const sheets = () => (((host() || {}).bag || {}).characters) || [];
export const sheetOf = cid => sheets().find(c => c.id === cid) || null;
export const living = (g, c) => !deathOf(c).dead && !isGone(g, 'c:' + c.id);
/** The party as the table has it: [{uid, c: the card entry}]. */
export const partyOf = g => Object.entries((g && g.cards) || {}).filter(([, c]) => !c.away).map(([uid, c]) => ({ uid, c }));
export const fighting = g => !!(g && g.enc && (g.enc.phase === 'combat' || g.enc.phase === 'rolling') && !g.enc.defeat);
export const isDM = v => !!v.ready && (v.game.dm || v.host) === v.me;
export const others = v => (v.members || []).filter(m => !m.me);

/** {rules, party: [{cid, bot}]} of the last game played here. */
export function lastGame() { try { const l = JSON.parse(localStorage.getItem(LAST)); return l && Array.isArray(l.party) ? l : { rules: DEFAULT_RULES, party: [] }; } catch { return { rules: DEFAULT_RULES, party: [] }; } }
/** Those of the last party who can come again to this table: still in the bag, not dead, of its rules. */
export const comeAgain = g => lastGame().party.map(r => ({ ...r, ch: sheetOf(r.cid) })).filter(r => r.ch && !deathOf(r.ch).dead && fits(g, r.ch));
/** Note who is playing (this device's own characters only: a friend's stays theirs). Nothing to note keeps the old note. */
export function remember(g) {
  const party = partyOf(g).map(({ c }) => ({ ch: sheetOf(c.card.cid), bot: !!c.bot || !!c.guest })).filter(x => x.ch && living(g, x.ch)).map(x => ({ cid: x.ch.id, bot: x.bot }));
  if (!party.length) return;
  const s = JSON.stringify({ rules: tableRules(g), party }); try { if (localStorage.getItem(LAST) !== s) localStorage.setItem(LAST, s); } catch {}
}

/** Death at a table is written on the sheet before that table is forgotten, so the dead are not put in a party again. */
export function markDead(g) {
  const pd = host(); let n = 0;
  for (const { c } of partyOf(g)) { const ch = sheetOf(c.card.cid); if (ch && isGone(g, 'c:' + ch.id) && !deathOf(ch).dead) { pd.charOps.edit(ch.id, { death: { s: 0, f: 3 } }); n++; } }
  if (n) pd.save();
}
/** The game is over: the dead are marked, the living have a long rest (hit points, spell slots and uses come back), so nobody starts the next one at 0 HP. */
export function settle(g) {
  markDead(g); const pd = host();
  for (const { c } of partyOf(g)) { const ch = sheetOf(c.card.cid); if (ch && living(g, ch)) freshen(ch.id); }
  pd.save();
}
/** Rested and whole: a night is not all in every rule set (MD-153), and between games there are many. */
export function freshen(cid) { const ops = host().charOps; ops.rest(cid, 'long'); const now = sheetOf(cid), miss = now.hp ? now.hp.max - (now.hp.cur ?? now.hp.max) : 0; if (miss > 0) ops.hp(cid, 'heal', miss); }

const seated = (t, cid) => partyOf(t.view().game).some(x => x.c.card.cid === cid);
/** Put a character of this bag in the party (the DM). A temporary one belongs to this table from now on. */
export function seat(t, ch, bot) {
  const g = t.view().game; if (seated(t, ch.id) || !fits(g, ch)) return false;
  if (ch.temporary) host().charOps.edit(ch.id, { temporary: { ...ch.temporary, room: (t.meta && t.meta.roomId) || 'x', at: Date.now(), since: g.combats | 0 } });
  seatCharacter(t, sheetOf(ch.id), bot);
  return seated(t, ch.id);
}
/** Take a seat out of the party. A temporary hero goes for good: it was rolled for this place. */
export function unseat(t, id) {
  const g = t.view().game, e = g.cards[id]; if (!e || !e.seat) return false;
  const cid = e.card.cid;
  if (g.pos['c:' + cid] && t.submit('g/unplace', { key: 'c:' + cid }) === false) return false;
  if (t.submit('g/unseat', { id }) === false) return false;
  if (isTemporary(cid)) { host().charOps.remove(cid); host().save(); }
  return true;
}
/** The last game's party, at this table, each played by who played them. */
export function seatLast(t) {
  let all = true;
  for (const r of comeAgain(t.view().game)) if (!seated(t, r.ch.id)) all = seat(t, r.ch, r.bot) && all;
  return all;
}
/** Friends stay at the table, the game starts over: the map and the fight go, and so does every character the DM holds. */
export function resetTable(t) {
  let ok = true; const g = t.view().game;
  if (g.halt) t.submit('g/pause', { on: false });
  if (g.enc || g.map) ok = t.submit('g/leave', {}) !== false;
  if (ok) { clearLocal(t); clearScene(t); clearWorld(t); clearStory(t); clearSaga(t); clearCampaign(t); clearQuests(t); clearCast(t); }   // this device's copy of the map would otherwise be sent to the table again
  if (ok && (t.view().game.world || t.view().game.keys)) t.submit('g/world', { clear: true });
  if (ok && t.view().game.story) t.submit('g/story', { clear: true });
  if (ok && t.view().game.saga) t.submit('g/saga', { clear: true });
  if (ok && t.view().game.quests) t.submit('g/quest', { clear: true });
  if (ok && t.view().game.folk) t.submit('g/folk', { clear: true });
  if (ok && t.view().game.taken) t.submit('g/trap', { act: 'clear' });
  if (ok && t.view().game.pets) t.submit('g/pet', { clear: true });
  if (t.view().game.rest) t.submit('g/rest', { stop: true });
  for (const { uid, c } of partyOf(t.view().game)) if (c.seat) {
    if (t.submit('g/unseat', { id: uid }) === false) { ok = false; continue; }
    const ch = sheetOf(c.card.cid); if (ch && ch.temporary) host().charOps.edit(ch.id, { temporary: { ...ch.temporary, room: 'past', at: Date.now() } });
  }
  host().save();
  return ok;
}
