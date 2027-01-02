/* MD-253, steps 2 and 3: what a device does for the animals that come along and for familiars (pets.js): the DM's sees to those that are hurt or left alone; whoever holds the sheet of their hero makes the check after a long rest, and pays for one that is bought. */
import { petsOf, mayHave, mayCall, resting, spiritOf, buyWhy, fromOf, TRUST, FED } from './pets.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { listedSpells } from '../characters.js';
import { oaAttack } from './botbits.js';
import { isOut } from './encounter.js';
import { mayReact } from './offturn.js';
import { rollCheck } from './exam.js';
import { houseRule } from './allow.js';
import { isMine } from './owners.js';
import { host } from './host.js';
import { undoPoint } from './undo.js';
import { noteTrade } from './loot.js';
import { tellFeats } from '../map/mappane.js';
import { handEntry } from './hand.js';
import { coinWords } from '../map/traders.js';
import { BEASTS } from '../map/beasts.js';

const NAMES = ['Biscuit', 'Turnip', 'Button', 'Mildred', 'Soot', 'Pickle', 'Bramble', 'Gravy', 'Duchess', 'Nettle', 'Mister Feet', 'Crumbs', 'Old Tom', 'Pudding', 'Thistle', 'Lord Muck', 'Dumpling', 'Regret', 'Parsnip', 'Gerald', 'Hatpin', 'Madam', 'Two Spoons', 'Otherwise'], GONE_MS = 15000, SWATS = 1 / 3;
export function newName(g, rng = Math.random) { const had = new Set((g.pets || []).map(p => p.name)), l = NAMES.filter(n => !had.has(n)); return l[Math.floor(rng() * l.length)]; }
const entry = (g, key) => Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === key), lost = new Map(); let seen = null;
const rationsOf = ch => ((ch && ch.items) || []).find(i => /^rations\b/i.test(i.name) && i.uses !== 0);

/** Every tick, on every device. True when something was sent. */
export function tickPets(t, g, { rng = Math.random, now = Date.now() } = {}) {
  const v = t.view(), isDM = v.me === (g.dm || v.host), pd = host(); if (isDM) { const ids = (g.pets || []).map(p => p.id); if (seen) for (const p of g.pets || []) if (!seen.has(p.id) && p.from) tellFeats(t, l => l.filter(f => !(f.beast === p.beast && fromOf(g, f) === p.from))); seen = new Set(ids); } if (g.halt) return false;   // bought on another device: it leaves the DM's record too
  if (botCalls(t, g, v.me, isDM, rng)) return true;
  for (const p of petsOf(g)) {
    const c = entry(g, p.of), down = (g.dying || {})[p.of], id = p.id, r = g.rest;
    if (isDM && p.on) return !!t.submit('g/pet', { act: 'swat', id, ...swat(g, p, pd, rng) });
    if (isDM && down && !p.away && !p.spirit) return !!t.submit('g/pet', { act: 'hurt', id, ...(houseRule(g, 'pets') === 'hard' && rng() < .5 ? { dead: true } : {}) });
    if (c) lost.delete(id); else if (!lost.has(id)) lost.set(id, now);
    if (isDM && (!g.enc || g.enc.phase === 'free') && (c ? down && down.st === 'dead' : now - lost.get(id) > GONE_MS)) { const to = p.spirit ? '' : Object.values(g.cards || {}).filter(x => !x.away && x.card).map(x => 'c:' + x.card.cid).find(k => mayHave(g, k)); return !!t.submit('g/pet', { act: 'heir', id, ...(to ? { of: to } : {}) }); }
    if (!p.name && c && !down && !p.away && (isDM && c.seat || isMine(g, v.me, c))) return !!t.submit('g/pet', { act: 'name', id, name: newName(g, rng) });   // MD-298: bots and people alike; a person can change it
    if (p.spirit || !c || !r || r.kind !== 'long' || p.slept === r.id || !r.rows.some(x => 'c:' + x.cid === p.of && x.st === 'taken') || !(isDM && c.seat || isMine(g, v.me, c))) continue;
    if (p.away || p.trust >= TRUST) return !!t.submit('g/pet', { act: 'night', id });
    const ops = pd && pd.charOps, food = ops && rationsOf(ops.find(c.card.cid)), total = rollCheck(pd && pd.bag, p.of, 'animal handling', rng).total + (food ? FED : 0);
    if (!t.submit('g/pet', { act: 'night', id, total, name: newName(g, rng) })) return false;
    if (food) { ops.useItem(c.card.cid, food.id); if (pd.save) pd.save(); } return true;   // it had its share
  }
  return false;
}
/** What the foe a familiar has bothered does as it gets away: most let it go, one in three strikes, if it has a hand and a reaction free. {} or {hit}. */
function swat(g, p, pd, rng) {
  const f = rulesetOfTable(g).familiar.FORMS[p.beast]; if (!f || f.slips || p.away || !pd || !g.enc || g.enc.phase !== 'combat' || !(g.pos || {})[p.on] || isOut(g, p.on) || !mayReact(g, p.on) || rng() >= SWATS) return {};
  const n = 1 + Math.floor(rng() * 20); return { hit: n === 20 || n > 1 && n + (oaAttack(g, p.on, pd).bonus || 0) >= f.ac };
}
/** Why `key` cannot call a familiar: '' when they can, null when it is not theirs to call: no spell, one here already, a fight. */
export function callWhy(g, key) {
  const F = rulesetOfTable(g).familiar, pd = host(), ch = key && pd && pd.charOps && pd.charOps.find(key.slice(2)); if (!ch || !mayCall(g, key) || !listedSpells(ch).some(s => s.name === F.SPELL)) return null;
  const cp = pd.purseOf(ch.id).cp; return cp < F.COST ? `Short by ${coinWords(F.COST - cp)}.` : '';
}
/** `key` calls a familiar in the shape of `beast`. '' or why not. */
export function callSpirit(t, key, beast, bot = false, rng = Math.random) {
  const v = t.view(), g = v.game, pd = host(), cid = key.slice(2), cp = rulesetOfTable(g).familiar.COST, why = callWhy(g, key); if (why !== '') return why || 'Not now.';
  if (v.me === (g.dm || v.host) && !bot) undoPoint(t, 'trade', 'the familiar', key);
  if (!t.submit('g/petcall', { key, beast, name: newName(g, rng) })) return 'Not now.'; if (!pd.payCoins(cid, cp)) return 'The sheet did not take it.';
  noteTrade(t, { cid, cp: -cp }); try { pd.save(); } catch {} if (pd.refreshSheet) pd.refreshSheet(); return '';
}
/** A bot that knows the spell uses a rest for it, when it has the coins. */
function botCalls(t, g, me, isDM, rng) {
  for (const c of Object.values(g.cards || {})) { const key = c.card && 'c:' + c.card.cid; if (!c.bot || c.away || !key || !(isDM && c.seat || isMine(g, me, c)) || !resting(g, key) || callWhy(g, key) !== '') continue;
    const l = Object.keys(rulesetOfTable(g).familiar.FORMS), old = spiritOf(g, key); return callSpirit(t, key, old ? old.beast : l[Math.floor(rng() * l.length)], true, rng) === ''; }
  return false;
}
/** Those whose sheet is here and who could buy `f`. */
export const buyers = (g, f, me, isDM) => { const pd = host(), ops = pd && pd.charOps; return ops ? Object.values(g.cards || {}).filter(c => !c.away && (handEntry(g, me) === c || isDM && c.seat) && ops.find(c.card.cid)).map(c => 'c:' + c.card.cid).filter(k => buyWhy(g, f, k) === '') : []; };
export const shortOf = (f, key) => { const cp = host().purseOf(key.slice(2)).cp; return cp < f.cp ? `Short by ${coinWords(f.cp - cp)}.` : ''; };
/** `key` buys the animal `f`. '' or why not. */
export function buyPet(t, f, key, bot = false) {
  const pd = host(), cid = key.slice(2), v = t.view(), isDM = v.me === (v.game.dm || v.host), short = shortOf(f, key); if (short) return short;
  if (isDM && !bot) undoPoint(t, 'trade', BEASTS[f.beast].name, key);
  if (!t.submit('g/petbuy', { id: f.id, key, cp: f.cp, name: newName(v.game) })) return 'Not now.';
  if (isDM) tellFeats(t, l => l.filter(x => x.id !== f.id)); if (!pd.payCoins(cid, f.cp)) return 'The sheet did not take it.';
  noteTrade(t, { cid, cp: -f.cp }); try { pd.save(); } catch {} if (pd.refreshSheet) pd.refreshSheet(); return '';
}
