/* PD-347: what the table drawer says about the present moment. Pure (no DOM): built from the flow graph (flow.js) and the game state, so a spec can check every stage and role,
   and the UI only has to draw the result. See docs/design/encounter-ui-design.md section 3.
   nowState(g, me, opts) -> {stage, chip, text, actions: [{id, label, disabled, reason}], waiting: {you: [{kind, n, label}], table: [string]}} */
import { standing } from './turns.js';
import { triesFor } from './tries.js';
import { STEPS, stageNow, openSteps, STAGES } from './flow.js';
import { activeKey, tidOf, settled, quietNeed, isLost, quietFight } from './encounter.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { slowed, helpless } from './stance.js';
import { deadTag } from './dead.js';
import { dmCall, callText } from './allow.js';
import { gotAway, voteOpen, fleeing, wayWords } from './flight.js';
import { openBodies, searchWhy } from './bodies.js';
import { openFeats, lookWhy, lookWords } from './feats.js';
import { uidOf } from './owners.js';
import { inHand, putAway, handKey, handEntry } from './hand.js';

const isMonster = k => typeof k === 'string' && k[0] === 'm';
const cardEntry = (g, key) => Object.entries(g.cards || {}).find(([, c]) => c.card.cid === String(key).slice(2));
/** The last lines of the event list for the strip. What decides over a life (a natural 20 on a death save, a death) keeps its place while it is still in the list (run 11). */
const NEWS = /death save 20\b|killed outright|: dead\.$/;
export function lastLines(log, n = 3) { const last = (log || []).slice(-n), old = (log || []).slice(0, -n).filter(l => NEWS.test(l)).at(-1); return old ? [old, ...last.slice(1)] : last; }
export const nameOf = (g, k) => k[0] === 'c' ? ((cardEntry(g, k) || [])[1] || {card: {}}).card.name ? (cardEntry(g, k))[1].card.name + deadTag(g, k) : '?' : String(k).slice(2);
const ownKey = (g, me, k) => inHand(g, me, k);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 < 4 ? n % 10 : 0]);

/** Who plays a token for this device: 'me' (I act for it), 'bot' (a bot or monster autopilot does), 'other' (another member's character). */
export function plays(g, key, me, {isDM = false, autoMon = true} = {}) {
  if (isMonster(key)) return isDM ? (autoMon ? 'bot' : 'me') : 'other';
  if (key && key[0] === 'n') return isDM ? 'bot' : 'other';   // a rescued ally, played by the DM's device
  const e = cardEntry(g, key); if (!e) return 'other';
  const [uid, c] = e;
  if (c.bot) return 'bot';
  if ((uidOf(uid, c) === me && !putAway(g, me, key)) || (isDM && c.seat)) return 'me';
  return 'other';
}

/** Whose move a tap on a square is about when no token is chosen: a player's own character; for the DM, whoever's turn it is, when this device plays it (a monster, or a character held here: P27-1 a). */
export function tokenMeant(g, me, isDM) {
  if (!isDM) return handKey(g, me);
  const a = activeKey(g); return a && plays(g, a, me, {isDM, autoMon: false}) === 'me' ? a : null;
}

/** Turns until this key is up in combat: 0 when it is the active token, counting only tokens still on the map and not down; null outside combat or not in the order. */
export function turnsUntil(g, key) {
  const e = g.enc; if (!e || e.phase !== 'combat') return null;
  const i = e.order.indexOf(key); if (i < 0) return null;
  const n = e.order.length; let count = 0;
  for (let step = 0; step < n; step++) {
    const k = e.order[(e.turn + step) % n];
    if (k === key) return count;
    if ((g.pos[k] || isLost(e, k)) && !e.down[k]) count++;
  }
  return null;
}

/** What is waiting on this person (`you`: each with a count and a label), and what the table is waiting on (`table`: plain strings). */
export function waitingFor(g, me, {isDM = false, offer = false} = {}) {
  const you = [], table = [], add = (kind, n, label, text) => { if (n) you.push({kind, n, label, text: text || `${n} ${label}${n > 1 ? 's' : ''}`}); };
  const mine = k => isDM || ownKey(g, me, k);
  { const oa = (g.oa || []).filter(o => standing(g, o)), away = isDM ? oa.filter(o => elsewhere(g, me, o.reactor)) : [];
    add('react', oa.filter(o => mine(o.reactor) && !away.includes(o)).length, 'reaction'); if (away.length) table.push(`${away.map(o => nameOf(g, o.reactor)).join(' and ')} to use or pass a reaction`); }
  let saves = 0;
  for (const t of g.tpl || []) if (t.save) saves += t.hits.filter(k => t.saves[k] === undefined && !(t.auto && k[0] !== 'c') && (isDM ? true : ownKey(g, me, k))).length;   // PD-465: a monster's save in an area that resolves itself is not waiting on anyone
  add('save', saves, 'save');
  { const away = f => isDM && plays(g, f.key, me, {isDM}) === 'other', fx = (g.fx || []).filter(f => f.kind !== 'item'), n = fx.filter(f => mine(f.key) && !away(f)).length, who = [...new Set(fx.filter(away).map(f => nameOf(g, f.key)))]; if (who.length) table.push(`${who.join(' and ')}'s player to apply damage or healing`); add('fx', n, 'hit', `${n} damage or healing to apply`); }
  { const n = Object.entries(g.dying || {}).filter(([k, x]) => x.st === 'dying' && x.due && mine(k)).length; add('death', n, 'death save'); }
  if (offer) add('offer', 1, 'hand-over', 'a DM hand-over');
  { const ex = (g.exams || []).filter(x => isDM ? true : ownKey(g, me, x.key)); const n = ex.filter(x => isDM ? x.st !== 'roll' : x.st === 'roll').length; add('look', n, isDM ? 'look to rule on' : 'check to roll', isDM ? `${n} look${n > 1 ? 's' : ''} at a captive or reward to rule on` : `${n} check${n > 1 ? 's' : ''} to roll`);
    if (!isDM && ex.some(x => x.st === 'ask')) table.push('the DM to call for a check'); }
  { const n = triesFor(g, k => ownKey(g, me, k), isDM).filter(x => !isDM || x.st !== 'roll' || ownKey(g, me, x.key)).length; add('try', n, 'idea', isDM ? `${n} idea${n > 1 ? 's' : ''} to rule on` : 'a check to roll for your idea');   // PD-413
    if (!isDM && (g.tries || []).some(x => ownKey(g, me, x.key) && ['ask', 'pass', 'fail'].includes(x.st))) table.push('the DM to answer your idea'); }
  if (isDM) add('request', (g.reqs || []).length + (g.claims || []).length, 'player request');
  const q = g.enc && g.enc.queue || [], myQ = q.filter(x => x.a === me && !putAway(g, me, x.key));
  if (!isDM && myQ.length) table.push(`the DM to release your move (${ordinal(q.findIndex(x => x.a === me) + 1)} in line)`);
  const myDoors = (g.dreq || []).filter(r => mine(r.key)).length;
  if (myDoors && !isDM) table.push(`the DM device: ${plural(myDoors, 'door request')}`);
  if (isDM && (g.dreq || []).length) table.push(`the DM device: ${plural(g.dreq.length, 'door request')}`);
  if (!isDM && g.claims && g.claims.some(c => c.a === me)) table.push('the DM to confirm your claim');
  return {you, table};
}

const feet = (g, key) => {
  const u = g.use && g.use[key], c = key[0] === 'c' && (cardEntry(g, key) || [])[1], sp = c && c.card.speed && Math.max(0, c.card.speed - slowed(g, key));
  return u && u.tid === tidOf(g) && sp ? ` · ${u.ft || 0}/${rulesetOfTable(g).turn.reach(sp, u)} ft` : '';
};

/** The Now strip: stage chip, one line of text, up to three buttons for the next step. `opts`: {isDM, autoMon, offer, rollingMs, memberName(uid)}. */
export function nowState(g, me, opts = {}) {
  const isDM = !!opts.isDM, role = isDM ? 'dm' : 'player', stage = stageNow(g), e = g.enc, open = new Set(openSteps(g, role).map(s => s.id));
  const chars = Object.values(g.cards || {}).filter(c => !c.away), bots = chars.filter(c => c.bot).length, mineCard = handEntry(g, me);
  const waiting = waitingFor(g, me, {isDM, offer: opts.offer});
  const out = {stage, chip: STAGES.find(s => s.id === stage).title, text: '', actions: [], waiting};
  const act = (id, label, extra = {}) => out.actions.push({id, label, ...extra});
  if (g.halt) { out.chip = 'Paused'; out.text = isDM ? 'You paused the game' : 'Paused by the DM'; if (isDM) act('resume', 'Resume'); return out; }   // PD-348.34
  if (gotAway(g)) { out.chip = g.flight.quiet ? 'Crept by' : 'Fled'; out.text = g.flight.quiet ? 'Nobody noticed the party.' : 'The party got away.'; return out; }   // MD-53
  const q = e && e.queue || [], myQ = q.filter(x => x.a === me && !putAway(g, me, x.key));
  // A fight run from the Log tab: no table encounter, and either no map or rows with initiative rolled. Rows Populate adds (total 0) are scenery, not a fight: they must never take Start encounter away (playtest run 1, F1).
  const rows = g.proj && g.proj.rows || [], legacy = !e && rows.length && (!g.map || rows.some(r => r.total > 0)) ? (rows.find(r => r.active) || {name: ''}) : null;
  if (legacy) {   // a DM running a fight from the Log tab: no table encounter
    out.chip = 'Tracker';
    out.text = `Round ${g.proj.round}${legacy.name ? ` · ${isDM ? legacy.name : legacy.name + '\'s turn'}` : ' · not started'}`;
    if (isDM) act('tracker-next', 'Next turn');
    return out;
  }
  if (stage === 'party') {
    if (isDM) out.text = chars.length ? `${plural(chars.length, 'character')}${bots ? ` (${bots} bot${bots === 1 ? '' : 's'})` : ''}. Then choose a map.` : 'No characters yet. Add some, then choose a map.';
    else out.text = mineCard ? `You play ${mineCard.card.name || 'your character'}` : 'Pick the character you play';
  } else if (stage === 'scene') {
    const party = Object.keys(g.pos).filter(k => k[0] === 'c').length;
    if (isDM) { out.text = `${g.map.label || 'Map'} · ${party} of ${chars.length} placed`; act('open-enc', 'Start encounter', party ? {} : {disabled: true, reason: chars.length ? 'Place a character on the map first.' : 'Add a character first, then place them on the map.'}); if (!party) out.text = `${g.map.label || 'Map'} · ${chars.length ? `0 of ${chars.length} placed: place a character to start` : 'add a character to start'}`; }   // PD-348.33: the reason stands in the line itself: a title is not seen on a phone
    else out.text = 'The DM is setting the scene.';
  } else if (stage === 'explore' || stage === 'after') {
    const lead = stage === 'after' ? `Fight over${e.report ? ` · ${plural(e.report.rounds, 'round')}` : ''}` : '';
    if (settled(g) && !q.length) {   // PD-364: enough rounds with nothing new
      out.text = isDM ? `Nothing new for ${quietNeed(g)} rounds. Where next?` : 'Nothing new here. The DM chooses where to go.';
      if (isDM) { act('next-map', 'Next map'); act('offer-rest', 'Offer a rest'); act('keep-exploring', 'Keep exploring'); }
    } else if (isDM) {
      const n = q.length;
      out.text = stage === 'after' ? `${lead} · explore on, or wrap up` : n ? `${plural(n, 'move')} queued` : chars.some(c => c.seat && !c.bot) || (mineCard && !mineCard.away && !mineCard.bot) ? 'Explore: tap a token, then where it goes' : chars.length && bots === chars.length ? 'The bots explore by themselves' : 'Explore: waiting for the players to move';   // PD-348.18: say that moving is what happens now
      if (open.has('release-move') && (n || stage === 'explore')) act('release-move', `Next move${n ? ` (${n})` : ''}`, n ? {} : {disabled: true, reason: 'No moves are waiting'});
    } else {
      out.text = myQ.length ? `${stage === 'after' ? lead + ' · ' : ''}Your move is queued (${ordinal(q.findIndex(x => x.a === me) + 1)})` : stage === 'after' ? lead : 'Tap your token, then a cell';
      if (myQ.length) act('unqueue', 'Retract', {qid: myQ[myQ.length - 1].id});
    }
    // PD-469: a character of mine on or next to a body (a bot searches by itself)
    found: for (const b of openBodies(g)) for (const k of Object.keys(g.pos)) if (k[0] === 'c' && plays(g, k, me, {isDM}) === 'me' && searchWhy(g, b, k) === '') { act('search', 'Search the body', {bid: b.id, key: k}); break found; }
    look: for (const f of openFeats(g)) for (const k of Object.keys(g.pos)) if (k[0] === 'c' && plays(g, k, me, {isDM}) === 'me' && lookWhy(g, f, k) === '') { act('lookover', lookWords(f), {fid: f.id, key: k}); break look; }   // MD-24
  } else if (stage === 'initiative') {
    out.text = isDM ? 'Rolling initiative…' : 'A monster is in view: rolling initiative.';
    if (isDM && (opts.rollingMs || 0) >= 2000 && open.has('auto-init')) act('auto-init', 'Roll initiative');
  } else if (stage === 'combat') {
    const key = activeKey(g), who = key ? plays(g, key, me, opts) : 'other', nm = key ? nameOf(g, key) : '?', u = key && e.acts[key] || {}, rnd = `Round ${e.round}`;
    out.chip = rnd;
    if (e.defeat) {   // run-1 F3: the party is down
      out.text = isDM ? 'The party is down. Choose what happens.' : 'The party is down. Waiting for the DM.';
      if (isDM) { act('rewind-round', `Rewind to round ${e.round}`, {reason: 'Back to the start of this round, HP and spell slots too'}); act('monsters-leave', 'Monsters leave'); act('end-enc', 'End encounter'); }
      return out;
    }
    const dy = key && g.dying && g.dying[key];
    if (dy && dy.st === 'dying') {   // a dying character's turn is its death save
      const bot = who === 'bot', roll = !bot && (isDM || ownKey(g, me, key));
      out.text = `${nm} is dying: ${bot ? 'rolling a death save…' : roll ? 'roll a death save' : 'waiting for a death save'}`;
      if (roll) act('death-save', 'Roll death save');
      return out;
    }
    if (key && isLost(e, key)) {   // PD-348.23
      out.text = who === 'me' ? `${nm} is out of sight${isDM ? '. Move it, then end its turn' : ''}` : 'The fight goes on';   // whose turn it is would tell that something moves in the dark (MD-146)
      if (isDM && who === 'me') act('end-turn', 'End turn');
    } else if (who === 'me' && helpless(g, key)) {   // P19-1: the turn is lost, but not skipped: the save against it comes when it ends
      out.text = `${nm} is ${helpless(g, key)}: no actions and no movement this turn`; act('end-turn', 'End turn');
    } else if (who === 'me') {
      out.text = `${isMonster(key) ? `${nm}: you play it` : `Your turn: ${nm}`}${feet(g, key)}`;
      if (isMonster(key)) { if (isDM && (!u.action || u.more > 0)) act('attack', u.more > 0 ? 'Attack again' : 'Attack'); if (!u.action) act('play-turn', 'Play its turn')   /* the top line says whose; a longer name was cut off */; }
      else {
        const undoable = a => (u.byHand || []).includes(a);
        if (opts.palette) { for (const a of opts.palette) act(a.id, a.label, {pal: a, reason: a.why || a.hint || ''}); act('more', 'More…', {reason: 'Everything you can do now, and what it costs'}); }   // PD-413: the likeliest few; the rest, and the marks by hand, are behind More
        else {
        if (!u.action || u.more > 0) act('attack', u.more > 0 ? 'Attack again' : 'Attack');
        if (opts.offhand) act('offhand', opts.offhand === 'Unarmed strike' ? opts.offhand : `Off-hand: ${opts.offhand}`, {reason: 'A bonus action: the weapon in your other hand'});   // PD-370; takes the place of the spent Action button
        else act('use-action', undoable('action') ? 'Undo: action used' : u.action ? 'Action used' : 'Use action', undoable('action') ? {undo: true, reason: 'You marked it as used: take that back'} : u.action ? {disabled: true, reason: 'Already used this turn'} : {});
        act('use-bonus', undoable('bonus') ? 'Undo: bonus used' : u.bonus ? 'Bonus used' : 'Use bonus action', undoable('bonus') ? {undo: true, reason: 'You marked it as used: take that back'} : u.bonus ? {disabled: true, reason: 'Already used this turn'} : {});
        }
      }
      { const wait = (g.oa || []).some(o => standing(g, o)); act('end-turn', 'End turn', wait ? {disabled: true, reason: (g.oa || []).some(o => standing(g, o) && o.spell) ? 'A reaction is waiting for its answer' : 'An opportunity attack is waiting for its answer'} : {}); }   // the prompt lives only as long as the turn
    } else if (who === 'bot') out.text = `${nm}${isMonster(key) ? ' is taking its' : ' (bot) is taking their'} turn…`;
    else { const held = cardEntry(g, key), uid = held && uidOf(...held), who2 = uid && opts.memberName ? opts.memberName(uid) : ''; out.text = `Waiting for ${nm}${who2 ? ` (${who2})` : ''}`; }
    if (who === 'me' && fleeing(g, key)) out.text += ` · way out: ${wayWords(g.flight.at)}`;
    if (voteOpen(g)) { out.text = 'Stand or flee? The party votes'; out.actions = []; return out; }   // MD-53
    { const call = dmCall(g, opts.dm || (isDM ? me : g.dm), k => nameOf(g, k)); if (call) out.actions = out.actions.map(a => a.pal || ['attack', 'offhand', 'play-turn', 'end-turn', 'use-action', 'use-bonus'].includes(a.id) ? {...a, disabled: true, reason: isDM ? `Your ruling comes first: ${call.text}` : callText(call)} : a); }   // PD-447; it may fell somebody, whoever's turn it is (P34-1)
    if (isDM && quietFight(g)) act('call-off', 'End the fight', {reason: 'Nobody has seen an enemy for a round. The party moves freely again; a monster that shows itself starts a new fight.'});
    if (!isDM && who !== 'me') {
      const myKeys = e.order.filter(k => ownKey(g, me, k)), n = myKeys.length ? Math.min(...myKeys.map(k => turnsUntil(g, k)).filter(v => v != null)) : null;
      out.text = `${nm}'s turn${n === 1 ? ' · you are next' : n > 1 ? ` · ${n} turns until you` : ''}`;
    }
  }
  return out;
}

/** A character whose sheet is on another person's device: what it does is theirs to choose, and only their device can roll it (P34-3). */
export const elsewhere = (g, me, k) => { const e = cardEntry(g, k); return k[0] === 'c' && !!e && !e[1].seat && uidOf(...e) !== me; };
/** The registry that ties each graph step to a control home. A spec asserts every step a person can take has one, so a new step cannot ship without a place on screen.
    Homes: strip | card (the stage card) | board | needs (the Needs you band) | more:<section> | menu (the library's start menu). */
export const STEP_UI = {
  'enter': 'menu', 'bring-char': 'card', 'share-char': 'card', 'seat-char': 'card', 'claim-char': 'card',
  'pick-map': 'card', 'place-party': 'card', 'populate': 'card', 'rules': 'more:tools', 'move-free': 'board', 'open-enc': 'strip', 'rewind': 'board', 'defeat-choice': 'strip',
  'declare': 'strip', 'send-result': 'strip', 'answer-decl': 'strip', 'allow-rules': 'more:tools', 'queue-move': 'board', 'release-move': 'strip', 'reveal-manual': 'board', 'door': 'card', 'take-loot': 'card', 'search-body': 'card', 'look-feat': 'card', 'provoke': 'board', 'trade': 'card', 'buy-animal': 'board', 'death-saves': 'needs', 'stabilize': 'needs', 'revive': 'needs', 'examine': 'card', 'request-check': 'needs', 'answer-check': 'card', 'reveal-fact': 'needs', 'end-enc': 'card',
  'roll-init': 'strip', 'auto-init': 'strip',
  'lamp': 'strip', 'call-familiar': 'strip', 'turn-move': 'board', 'turn-action': 'strip', 'turn-hands': 'strip', 'turn-bonus': 'strip', 'other': 'strip', 'other-rule': 'needs', 'other-roll': 'needs', 'ready-go': 'strip', 'opp-attack': 'needs', 'apply-effect': 'needs', 'conc-save': 'needs', 'area': 'needs',
  'hp-badge': 'board', 'condition': 'card', 'down': 'card', 'bot-turn': 'strip', 'turn-end': 'strip', 'end-fight': 'card', 'unstep': 'strip',
  'flight-vote': 'needs', 'flight-out': 'strip', 'order': 'board', 'deus': 'card', 'rescue': 'card', 'report': 'card', 'award-xp': 'needs', 'vote': 'needs', 'saga-pick': 'needs', 'pause': 'strip', 'raise-hand': 'strip', 'rest': 'card', 'next-map': 'card', 'clock': 'card',
  'bot-toggle': 'card', 'guest-sit': 'needs', 'guest-stand': 'card', 'dm-role': 'more:device', 'ask-dm': 'card', 'check-roll': 'more:rolls', 'secret-roll': 'more:rolls', 'tracker': 'more:tracker', 'dm-fix': 'card',
};
/** Steps a person can take that have no home yet (the spec expects none). */
export const homeless = () => STEPS.filter(s => s.status !== 'missing' && (s.actor !== 'system' || s.fallback) && !STEP_UI[s.id]).map(s => s.id);

/** The More sections shown for this stage and role, in order, each with its default open state. Party is the stage card itself while the party is being assembled (never twice). */
export function moreSections(g, role, stage = stageNow(g)) {
  const rows = g.proj && g.proj.rows || [], n = Object.values(g.cards || {}).filter(c => !c.away).length, out = [];
  const unplaced = Object.values(g.cards || {}).some(c => !c.away && !(g.pos || {})['c:' + c.card.cid]);
  if (stage !== 'party') out.push({id: 'party', open: stage === 'scene' && (n === 0 || unplaced)});   // open while the party is still being set up: seating a second character must not fold it away
  if (g.map) out.push({id: 'tools', open: role === 'dm' && stage === 'scene'});   // PD-458: settings and zoom; the map itself is changed in edit mode
  if (role === 'dm' && g.map) out.push({id: 'shown', open: false});
  if (rows.length && !g.enc) out.push({id: 'tracker', open: rows.some(r => r.active)});
  if (role === 'dm' && g.map) out.push({id: 'snaps', open: false});
  out.push({id: 'rolls', open: false}, {id: 'device', open: false});
  return out;
}
/** The person's own choice holds until the stage changes; then the stage's default applies again. `saved` is {id: {stage, open}} from session storage. */
export const moreOpen = (id, stage, dflt, saved = {}) => saved[id] && saved[id].stage === stage ? !!saved[id].open : dflt;

/** The Set the scene checklist, in graph order. `local` is the DM-local record {staged, loot} and `sight` whether reveal-by-sight is on. */
export function sceneChecklist(g, local = {}, sight = false) {
  const chars = Object.values(g.cards || {}).filter(c => !c.away).length, placed = Object.keys(g.pos).filter(k => k[0] === 'c').length;
  const count = v => Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0;   // staged tokens are an object keyed by token key; loot is a list
  const hidden = count(local.staged), shown = Object.keys(g.pos).filter(k => k[0] === 'm').length, loot = count(local.loot) + count(g.loot);
  return [
    {id: 'map', ok: !!g.map, text: g.map ? `Map: ${g.map.label || 'Map'} (${g.map.w}×${g.map.h})` : 'No map yet'},
    {id: 'party', ok: chars > 0 && placed >= chars, text: `Party on the map: ${placed} of ${chars}`},
    {id: 'populate', ok: hidden + shown + loot > 0, text: `Monsters and rewards: ${hidden + shown ? plural(hidden + shown, 'monster') : 'no monsters'}${hidden ? ` (${hidden} hidden)` : ''}, ${loot ? plural(loot, 'reward') : 'no rewards'}`},
    {id: 'sight', ok: true, text: `Players see: ${sight ? 'by line of sight' : 'what you reveal'}`},
    {id: 'rules', ok: true, text: `Movement: ${{turn: 'players move on their turn', any: 'players move any time', dm: 'only the DM moves tokens'}[g.mode && g.mode.move] || 'players move on their turn'}`},
  ];
}
