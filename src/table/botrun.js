/* PD-342 E5: the DM device plays bot turns. Reads the table state, asks bots.js for a plan, turns steps into ops and rolls.
   pd = host() (bag, save, attacksOf, rollAttack, monsterInfo). Humans' characters are never edited here: a hit on one is a note for its player. */
import { standing } from './turns.js';
import { keyFor } from './keys.js';
import { splitUp } from './split.js';
import { layAuras } from './aura.js';   // MD-166
import { layCatches, catchesDue, fromGround } from './mire.js';   // MD-209
import { tellStands, sear, tellLops } from './hardy.js';   // MD-155
import { rulesetOfTable } from '../rulesets/table.js';
import { undoPending } from './undo.js';
import { waits, decides, askCaptive, leftCaptives } from './decide.js';   // PD-466
import { readers } from './moments.js';   // MD-224
import { rollCheck, rollEscape } from './exam.js';
import { botCheck } from './inspire.js';
import { preyOf } from './gullet.js';
import { gutHurt } from './gutrun.js';
import { gripOf } from './conds.js';
import { plan, foesOf } from './bots.js';
import { gap, clear, distOf } from './range.js';
import { readyFor, standCost, sheetProne, halfSpeed, offSheet, helpless, slowed, noHealing, savesDue, saveHow, READY_WAIT, stanceOf } from './stance.js';
import { isAlly, capSaves, roundTag, isDead } from './npc.js';
import { handsFor } from './hands.js';
import { dmCall } from './allow.js';
import { areaFor, savedAs } from './burst.js';
import { newMem, freeMove, exploreWho, bodyPlan } from './botfree.js';
import { openBodies, searchWhy } from './bodies.js';
import { newHunt, watchWalls, huntPlan, hunches, huntNoted } from './secrets.js';
import { boostSave } from './powers.js';
import { sleepersBy } from './boons.js';
import { fleeing, voteOpen, rallied, voters } from './flight.js';   // MD-53
import { unaware } from './quiet.js';   // MD-171
import { legendDue, legendChoices } from './offturn.js';   // MD-181, MD-182
import { fleePlan } from './fleebot.js';
import { planOf, lingers, heeds, pinPlan } from './orders.js';   // MD-59
import { isMend, mendTargets } from './mend.js';
import { kindOf as kindSeen } from './spells.js';
import { layLegend } from './castrun.js';
import { takeRebuke } from './rebukerun.js';
import { regain } from './breath.js';
import { tickHolds } from './foecast.js';
import { openFeats, lookWhy, lookSkill } from './feats.js';
import { shopAbout } from './shopbots.js';
import { sweepPlan, rallyPlan, walkTo, SEEN_ENOUGH, LAST_MOVES } from './sweep.js';
import { activeKey, isMonsterKey, tidOf, settled, combatants, isOut, reactionSpent, isLost } from './encounter.js';
import { motionMode, busyMs } from '../map/motion.js';
import { waitK } from '../map/walk.js';
import { guestly } from './owners.js';
import { lightUp } from './lamppane.js';
import { alOf, dares, leanOf } from '../map/patrons.js';
import { gentle } from '../map/beasts.js';
import { STEPS, STOP } from './botsteps.js';
import {
  oaAttack, held, throwing, entryOf, meOf, strikesLight, hpFractions, shrugs, kindOf, MINDLESS, d20, baseName, idleWords, stepWait, hurt, botKey,
  paceOf, fled, loose, healUses, hpNow, rollDice, BITE_WAIT, whenStill, startWait, healNow
} from './botbits.js';
export {
  rollDice, critDice, idleWords, baseName, shrugged, entryOf, covered, botKey, swarmed, shieldFor, meOf, acOfKey, coverFor, applyEffect, hurt, PACES,
  paceOf, oaAttack, BITE_WAIT, riderCard, healRoll, landHit, sendResult, tickResults, healNow, doPower, strikesLight, rampageOf
} from './botbits.js';

/** The reactor's opportunity attack, made where the mover was when it left the reach (so cover counts from there; run 13): rolled against AC, damage applied, reaction spent. False when there is nothing to roll (the reaction is spent anyway). */
export function takeOA(t, g, o, pd, opts = {}) {
  if (g.halt && t.view().me !== (g.dm || t.view().host)) { t.submit('g/react', { id: o.id, take: true }); return true; }   // paused: refused, and said so; nothing is rolled
  if (o.spell) return takeRebuke(t, o, pd, opts.rng);   // MD-293
  let done = false;
  try { const at = pd && oaAttack(g, o.reactor, pd, o.mover); if (at && g.pos[o.mover]) { const then = o.at ? { ...g, pos: { ...g.pos, [o.mover]: { ...g.pos[o.mover], ...o.at } } } : g; playTurn(t, then, o.reactor, pd, { ...opts, steps: [{ t: 'attack', target: o.mover, attack: at.key, at }], reaction: true }); done = true; } } catch (e) { console.warn('opportunity attack', e); }
  t.submit('g/react', { id: o.id, take: true });
  return done;
}

/** Runs a turn straight through; it only waits (and returns a promise) where dice are really thrown. */
export function playTurn(...args) { const it = turnSteps(...args), go = v => { const s = it.next(v); return s.done ? s.value : s.value.then(go); }; return go(); }
function* turnSteps(t, g, key, pd, { rng = Math.random, say: say0 = () => {}, steps: forced = null, reaction = false, all = null, step = 0, mat = false, own = false, before = null, onBack = null, legend = false, real = null } = {}) {   // `steps` overrides the plan (a person's one Attack from the strip); own: this person's tap, so their dice may be theirs to throw (MD-16)
  { const h = held.get(key); if (!forced && h && h.tid === tidOf(g)) return; if (!forced && throwing.has(key + '|' + tidOf(g))) return; }   // this turn is already being played, step by step (a second tap on Play)
  const acted = () => { const e = t.view().game.enc; return !!(e && e.phase === 'combat' && (e.acts[key] || {}).action); };   // asked of the table as it is now, not as it was at the tap
  if (!forced && acted()) { t.submit('g/endturn', {}); return; }   // the action is spent: there is no second turn to play (run 13 friction 006)
  const isDM = t.view().me === (g.dm || t.view().host), say = (n, ev) => { say0(n, false, ev); if (!isDM && !(t.view().game.enc && t.submit('g/elog', { key, text: n, ...(ev !== undefined ? { ev } : {}) }))) { try { t.submit('g/roll', { roll: { label: n.slice(0, 60), notation: 'bot', total: 0, faces: [], detail: n.slice(0, 120) } }); } catch {} } };   // a player's bot reports in the roll feed: the DM keeps the tracker
  { const h = !forced && helpless(g, key); if (h) { say(`${key[0] === 'c' ? ((entryOf(g, key) || [0, { card: {} }])[1].card || {}).name : key.slice(2)} is ${h} and can do nothing this turn.`, { k: 'talk', a: key, w: `is ${h} and can do nothing` }); t.submit('g/endturn', {}); return; } }   // PD-421
  if (!forced && unaware(g, key)) { if (g.flight.st === 'stand') say(`${key.slice(2)} is caught off guard.`, { k: 'talk', a: key, w: 'is caught off guard' }); t.submit('g/endturn', {}); return; }   // MD-171
  const low = !forced && slowed(g, key) < 1000 && sheetProne(g, key), up = forced ? 0 : low ? halfSpeed(g, key) : standCost(g, key); if (up || (!forced && (low || stanceOf(g, key).prone) && rulesetOfTable(g).turn.standSpends())) { t.submit('g/stance', { key, act: 'stand' }); if (low) offSheet(pd, key); g = t.view().game; }   // back from 0 HP: on its feet first, for half its speed (PD-416)
  if (!forced && isMonsterKey(key)) regain(g, key, pd, rng);   // MD-150
  let me = meOf(g, key, pd); { const u = !forced && g.use && g.use[key]; if (u && u.came && u.tid === tidOf(g)) me = { ...me, speed: Math.max(0, me.speed - u.ft) }; } if (up) me = { ...me, speed: Math.max(0, me.speed - up) };
  const flee = !forced && fleeing(g, key) && !lingers(g, key);
  if (!forced && !flee && me.potion && me.hp <= Math.ceil(me.maxHp * 0.4) && pd.drinkPotion) { const hpOf0 = () => { const c = ((pd.bag && pd.bag.characters) || []).find(y => y.id === key.slice(2)); return c && c.hp ? c.hp.cur ?? c.hp.max : 0; }, was = hpOf0(), r = pd.drinkPotion(key.slice(2)); if (r && r.ok) { t.submit('g/eact', { key, act: 'action' }); say(`${(g.cards && (entryOf(g, key) || [0, { card: {} }])[1].card.name) || key} drinks a healing potion.`, { k: 'heal', a: key, t: key, ...(hpOf0() > was ? { n: hpOf0() - was } : {}), w: 'potion' }); t.submit('g/endturn', {}); return; } }
  { const kind = forced || flee ? '' : strikesLight(g, key, pd); if (kind && lightUp(t, key, kind)) { if (acted()) { t.submit('g/endturn', {}); return; } g = t.view().game; me = { ...meOf(g, key, pd), speed: me.speed }; } }
  const prey = !forced && !me.flee && !me.routed && isMonsterKey(key) && preyOf(g, key, me.attacks);   // MD-186
  const steps = forced || (prey && [{ t: 'attack', ...prey, gulp: true }, { t: 'endturn' }]) || (flee && fleePlan(g, me, { cap: k => handsFor(g, k, pd).most })) || plan(g, me, { ...planOf(g, key), ...(flee || (rallied(g) && spentNow(g, key, pd, me)) ? { retreat: false } : {}), hp: hpFractions(g, pd), real: real && isMonsterKey(key) ? real.map() : null, tough: k => ((((pd.bag.init || {}).rows || []).find(r => 'm:' + r.name === k) || {}).hp || {}).max >= 20, immune: (k, type) => shrugs.has(kindOf(k) + '|' + type) }), name = k => k[0] === 'c' ? ((Object.values(cx.g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
  const cx = { t, key, pd, rng, say, say0, isDM, forced, reaction, all, mat, own, before, onBack, legend, real, acted, steps, name, g, me, pos: { ...g.pos[key] }, diced: false };   // what the steps share and change (botsteps.js); diced (PD-455): this turn's last attack was thrown on the mat
  const idle = !steps.some(s => ['attack', 'heal', 'word', 'give', 'cast', 'boon', 'mass', 'foecast', 'breath', 'blade'].includes(s.t));
  if (!forced && idle && !flee) { const k = (key[0] !== 'm' || !MINDLESS.test(kindSeen(pd, key) || '')) && sleepersBy(g, key)[0]; if (k && t.submit('g/stance', { key, act: 'shake', on: k })) { t.submit('g/endturn', {}); return; } }   // MD-206
  const vines = !forced && isMonsterKey(key) && idle && gripOf(g, key); if (vines && vines.spell) { const die = d20(rng), mod = ((pd.monsterInfo(baseName(key.slice(2))) || {}).mods || {}).str || 0; t.submit('g/stance', { key, act: 'escape', total: die + mod, d20: die, skill: 'strength' }); t.submit('g/endturn', {}); return; }
  const grip = !forced && key[0] === 'c' && gripOf(g, key); if (grip && ((grip.gut && (grip.dire || me.hp <= me.maxHp / 2)) || !steps.some(s => ['attack', 'heal', 'word', 'give'].includes(s.t)))) {   // held, and nothing within reach: break free
    botCheck(t, { op: 'g/stance', base: { key, act: 'escape' }, key, r: rollEscape(pd.bag, key, rng, grip.str) }, rng); t.submit('g/endturn', {}); return;
  }
  if (!forced && isMonsterKey(key) && steps.every(s => s.t === 'endturn')) { const w = idleWords(g, key); say(`${name(key)} ${w}.`, { k: 'talk', a: key, w }); }   // P17-3: the turn passed without a word
  const hold = (i, oa) => held.set(key, { bot: !!((entryOf(t.view().game, key) || [0, {}])[1] || {}).bot, tid: tidOf(cx.g), rest: steps.slice(i + 1), all: all || steps, opts: { rng, say: say0, step, mat, real }, at: Date.now(), seen: false, moved: steps[i].t === 'move', oa, due: Date.now() + (step ? stepWait(t, key, steps[i].t, step, cx.diced) : 0) });   // tickBots plays the rest
  cx.hold = hold;
  for (const [i, s] of steps.entries()) {
    if (i && isOut(t.view().game, key)) return;   // MD-155: felled by its own blow
    if (i && step && !reaction && !['dash', 'disengage'].includes(steps[i - 1].t)) { hold(i - 1, false); return; }   // one step at a time, so people can follow
    const run = STEPS[s.t], went = run && run(cx, s, i);
    if ((went && went.next ? yield* went : went) === STOP) return;
  }
  fleeCheck(t, cx.g, key, all || steps, say, isDM);
}

/** The DM's device: hits rolled on players' own devices come off the monsters. The op goes first, so nothing lands twice (P17-1). */
export function tickHits(t, g, isDM, pd) {
  if (!isDM || !pd || !pd.bag) return;
  for (const x of g.hits || []) {
    if (!t.submit('g/hitdone', { id: x.id }) || !g.enc || g.enc.down[x.target] || !(g.pos[x.target] || isLost(g.enc, x.target))) continue;
    const h = x.n > 0 ? hurt(g, x.target, x.n, pd, t, true, false, x.bane === true) : {}; if (h.down) t.submit('g/down', { key: x.target, ...(x.oa ? { by: x.key } : {}) }); else if (x.cut) splitUp(t, x.target, pd);
    if (h.stood) tellStands(t, x.target); tellLops(t, x.target); if (x.sear) sear(t, x, pd); gutHurt(g, x.key, x.target, x.n, pd);
  }
}
/** For a card laid by hand; one that resolves itself is castrun.js's. P19-2: a save on one creature that no person plays is rolled by the device that plays it, after a beat in which the DM can still mark it by hand. Without it, a bot walked off before the save that would have paralyzed it. */
function rollBotSaves(t, g, pd, state, opts) {
  if (!pd || typeof pd.rollSave !== 'function') return; const v = t.view(), isDM = v.me === (g.dm || v.host), at = state.saveAt || (state.saveAt = {});
  for (const x of g.tpl || []) {
    const k = x.on; if (!k || x.auto || !x.save || k[0] !== 'c' || x.saves[k] !== undefined || !g.pos[k] || !botKey(g, k, false, v.me, isDM) || at[x.id] === 'sent') continue;
    if (Date.now() - (at[x.id] || (at[x.id] = Date.now())) < (opts.delay ?? paceOf(g).start)) continue; at[x.id] = 'sent';
    Promise.resolve().then(() => pd.rollSave(k.slice(2), x.save, { dc: x.dc, ...saveHow(g, k, x.save) })).then(r0 => {
      const now = (t.view().game.tpl || []).find(y => y.id === x.id); if (!now || now.saves[k] !== undefined) return;
      const r = boostSave(t, k, r0, x.dc); if (r && r.ok && typeof r.pass === 'boolean') t.submit('g/tplsave', { id: x.id, key: k, ...savedAs(t.view().game, r, x.dc) });
    }).catch(e => console.warn('bot save', e));   // not rolled: the DM marks it by hand, and the turn waits as long as for a person's
  }
}
/** Called from the DM's poll: plays the active token's turn once if it is a bot's. `state` remembers the turn already played. */
/** After a monster's turn: one that has run for two turns leaves the map (fled), which can end the fight. */
function fleeCheck(t, g, key, steps, say, isDM) {
  if (!isMonsterKey(key) || !isDM) return;
  if (!steps.some(x => (x.t === 'disengage' && !x.bonus) || x.flee || x.away)) { fled[key] = 0; return; }
  fled[key] = (fled[key] || 0) + 1;
  if (fled[key] >= 2) { t.submit('g/down', { key, fled: true }); t.submit('g/unplace', { key }); say(`${key.slice(2)} flees.`, false); }
}

/** Anyone on the board who is not in the order yet rolls initiative (DM's device): a freed captive, a monster that shows up mid-fight, a character placed late. */
function joinLate(t, g, pd, state, opts) {
  const v = t.view(); if (v.me !== (g.dm || v.host)) return;
  const e = g.enc, sent = state.joined || (state.joined = {}), rng = opts.rng || Math.random;
  for (const k of combatants(g)) {
    if (e.order.includes(k) || e.down[k] || (e.join || []).some(j => j.key === k) || Date.now() - (sent[k] || 0) < 3000) continue;
    sent[k] = Date.now(); let mod = 0;
    try { mod = isAlly(k) ? (g.npcs[k] || {}).mod || 0 : isMonsterKey(k) ? ((pd.monsterInfo(baseName(k.slice(2))) || {}).mods || {}).dex || 0 : Number(((entryOf(g, k) || [0, { card: {} }])[1].card || {}).init) || 0; } catch {}
    const row = k[0] === 'm' && ((pd.bag && pd.bag.init && pd.bag.init.rows) || []).find(x => x.kind !== 'pc' && !x.cid && x.name === k.slice(2)), given = (opts.rolled && opts.rolled(k)) ?? (row ? Math.trunc(+row.total) || 0 : 0);   // the initiative the tracker already shows stands, as at the start of a fight (run 16, 035)
    t.submit('g/join', { key: k, total: given || d20(rng) + mod });
  }
}
/** An ally that runs is away once no foe is close or can see it. */
const safeNow = (g, k) => !Object.keys(g.pos).some(m => isMonsterKey(m) && !g.enc.down[m] && gap(g.pos[k], g.pos[m], distOf(g)) <= 40 && clear(g.map, g.pos[k], g.pos[m], distOf(g)));
/** One turn of one fight on one line of time: going back to a round gives its turns a new name, so what was played before the rewind does not count as played (P24-1). */
const lineOf = g => (g.combats | 0) + '|' + (g.restored ? g.restored.at : ''), turnId = g => g.enc ? `${g.enc.round}:${g.enc.turn}:${activeKey(g)}|${lineOf(g)}` : '';
/** MD-205: is this hero too hurt to fight (bots.js: it would hold back), with nobody left who can heal it? A healer whose sheet is on another device may have something left. */
export function spentNow(g, key, pd, me = meOf(g, key, pd)) {
  if (key[0] !== 'c' || me.formed || !(me.hp > 0) || me.hp > Math.ceil(me.maxHp / 4)) return false;
  const left = (m, kinds) => (m.powers || []).some(p => kinds.includes(p.kind) && (p.left === undefined || p.left > 0) && (p.pool === undefined || p.pool > 0)), local = k => ((pd.bag && pd.bag.characters) || []).some(c => c.id === k.slice(2));
  return !voters(g).some(k => { if (k !== key && !local(k)) return /cleric|druid|bard|paladin/i.test((((entryOf(g, k) || [0, {}])[1].card) || {}).cls || ''); const m = k === key ? me : meOf(g, k, pd); return !!m.potion || !!m.heal || !!m.mass || (k !== key && !!m.word) || left(m, ['touch', 'mend', 'share', ...(k === key ? ['heal'] : [])]); });
}
export function tickBots(t, g, pd, state, opts = {}) {
  if (!rulesetOfTable(g).known) return;   // rules this version does not know: nobody is played here
  { const back = g.restored ? g.restored.at : ''; if (state.back !== back) { if (state.back !== undefined) { state.done = state.crept = ''; state.laid = {}; state.reacted = {}; state.bites = {}; state.saveAt = {}; held.clear(); } state.back = back; } }   // the cards and prompts of the restored moment are open again, under their old ids
  if (throwing.size) return;   // PD-436: dice are in the air
  if (g.halt || dmCall(g, g.dm || t.view().host) || waits(t) || (g.enc && g.enc.phase === 'combat' && readers(t).has(activeKey(g)))) { state.halted = state.halted || Date.now(); return; }   // PD-348.34: paused, or (PD-447) the DM has a call to make, or (PD-466) the player a decision; what was waiting keeps the time it had left
  const vote = voteOpen(g); if (vote) state.halted = state.halted || Date.now();   // MD-53: the turns wait for the vote; who falls or is healed meanwhile is still seen to
  if (state.halted && !vote) { const gone = Date.now() - state.halted; state.halted = 0; state.quiet = Date.now(); for (const h of held.values()) { h.at += gone; h.due += gone; } }
  if (!g.enc || g.enc.phase !== 'combat') { for (const o of [loose, fled, healUses]) for (const k of Object.keys(o)) delete o[k]; held.clear(); }   // counts for one fight end with it
  { const v = t.view(), isDM0 = v.me === (g.dm || v.host), rng0 = opts.rng || Math.random, done = state.dsaved || (state.dsaved = {});   // death saves: a bot's or a DM-held seat's is rolled by the device that plays it; a healed character is brought back by the DM's device
    const fighting = !!g.enc && g.enc.phase === 'combat';
    if (isDM0 && g.enc && (g.enc.phase === 'free' || (fighting && !g.enc.defeat))) for (const k of fighting ? g.enc.order : Object.keys(g.pos)) {   // a character whose sheet reaches 0 HP is marked down by the DM's device (so a person's character becomes dying too)
      if (k[0] !== 'c' || !g.pos[k] || (fighting ? g.enc.down[k] : g.dying && g.dying[k])) continue;
      const hp0 = hpNow(g, k, pd, v.me, isDM0);
      if (hp0 && hp0.max > 0 && hp0.cur <= 0 && !(g.fx || []).some(f => f.key === k && f.kind === 'heal')) t.submit('g/down', { key: k });   // a heal on its way (a natural 20 on a death save) is not a second fall
    }
    if (isDM0) for (const f of g.fx || []) {   // a heal for a bot this device holds has nobody to tap it: applied here, once
      const e = entryOf(g, f.key); if (!['heal', 'damage'].includes(f.kind) || !e || !e[1].bot || !e[1].seat || done[f.id] || !pd || !pd.healChar || !((pd.bag && pd.bag.characters) || []).some(c => c.id === f.key.slice(2))) continue;
      done[f.id] = 1; if (f.kind === 'heal') pd.healChar(f.key.slice(2), f.n); else hurt(g, f.key, f.n, pd, t, true); t.submit('g/fxdone', { id: f.id });   // damage too: laid down while its sheet was on another device (P29-3)
    }
    for (const [k, x] of Object.entries(g.dying || {})) {
      if (x.st === 'dead') continue;   // HP on the sheet does not undo a death: the DM does, on purpose
      const hp = hpNow(g, k, pd, v.me, isDM0);
      if (isDM0 && hp && hp.cur > 0 && !(g.fx || []).some(f => f.key === k && f.kind === 'damage')) { t.submit('g/revive', { key: k }); continue; }
      const tag = k + '|' + x.s + '|' + x.f + '|' + (g.enc ? g.enc.round : 0) + '|' + (g.combats | 0) + '|' + (g.restored ? g.restored.at : '');   // a new fight or a rewind is a new save. Only the last one is remembered: under some rules the count goes up and down and comes back to where it was (MD-133)
      if (!vote && x.st === 'dying' && x.due && botKey(g, k, false, v.me, isDM0) && (state.saved || (state.saved = {}))[k] !== tag) { state.saved[k] = tag; t.submit('g/dsave', { key: k, n: d20(rng0) }); }
    } }
  if (vote) return;
  if (g.enc && g.enc.phase === 'free' && (g.enc.burst || []).length) return;   // nobody strolls off while a death effect is still to be dealt with
  if (g.enc && g.enc.phase === 'free') { tickFree(t, g, pd, state, opts); return; }
  const k = activeKey(g);
  if (undoPending()) return;   // PD-464: nothing moves while an undo is being decided
  if (((g.undone || {}).id || '') !== (state.undone || '')) { state.undone = (g.undone || {}).id || ''; state.done = ''; held.clear(); }   // PD-464: the turn that comes again is played again, once
  if (t.view().me === (g.dm || t.view().host)) tickHolds(t, g, pd);   // MD-167
  if (!k || !g.enc || g.enc.phase !== 'combat') { state.done = ''; return; }
  if (!g.enc.defeat) joinLate(t, g, pd, state, opts);
  { const v = t.view(), sent = state.capt || (state.capt = {}), rng1 = opts.rng || Math.random; if (v.me === (g.dm || v.host)) for (const x of capSaves(g)) { const tag = (x.id || x.key) + '|' + roundTag(g) + '|' + (g.restored ? g.restored.at : ''); if (sent[tag]) continue; sent[tag] = 1; t.submit(x.id ? 'g/capt' : 'g/npc', { ...x, save: d20(rng1) }); } }   // captives and allies at 0 HP: a death save each round
  { const v = t.view(), laid = state.laid || (state.laid = {}); let any = false; if (v.me === (g.dm || v.host)) for (const { key, name, mark, boon } of savesDue(g)) { const tag = [key, name, tidOf(g)].join('|'); if (laid[tag] || (g.tpl || []).some(x => x.ends && x.on === key && (boon ? x.boon : x.cond) === name && x.saves[key] === undefined)) continue; laid[tag] = any = true; t.submit('g/tpl', { ...areaFor(g.pos[key], { r: 0 }), ...(mark.by ? { by: mark.by } : {}), spell: mark.src || name, save: mark.save, dc: mark.dc, on: key, ...(boon ? { boon: name } : { cond: name, again: true }), ends: true, ...(mark.then ? { then: mark.then } : {}), auto: true }); } if (v.me === (g.dm || v.host) && !any && !g.enc.defeat) any = [layAuras(t, g), layCatches(t, g, d => rollDice(d, opts.rng))].some(Boolean); if (any) return; }   // the save at the end of its turn (PD-420)
  if (g.enc.defeat) return;   // the party is down: nobody takes a turn until the DM chooses
  if (Object.entries(g.dying || {}).some(([dk, x]) => x.st === 'dying' && x.due && !((entryOf(g, dk) || [0, {}])[1].bot))) return;   // a person's death save is waiting: the clock holds until it is rolled (run 6 friction 016)
  rollBotSaves(t, g, pd, state, opts);
  { const seen = state.bites || (state.bites = {}), wait = (g.tpl || []).filter(x => x.on && x.save && (isMonsterKey(x.by || '') || fromGround(x)) && g.pos[x.on] && !isOut(g, x.on) && x.saves[x.on] === undefined && Date.now() - (seen[x.id] || (seen[x.id] = Date.now())) < (opts.biteWait ?? BITE_WAIT)); if (wait.length || (!g.enc.defeat && catchesDue(g).length)) return; }   // the save against a bite comes before the next turn; a card nobody answers does not stop the table (run 15, 008)
  { const v = t.view(), isDM = v.me === (g.dm || v.host), tid = tidOf(g), open = (g.oa || []).filter(o => standing(g, o)), hit = state.reacted || (state.reacted = {});
    for (const o of open) if (!hit[o.id] && botKey(g, o.reactor, opts.autoMonsters, v.me, isDM)) { hit[o.id] = 1; setTimeout(() => { const g1 = t.view().game; if (waits(t)) { hit[o.id] = 0; return; } if ((g1.oa || []).some(x => x.id === o.id)) takeOA(t, g1, o, pd, opts); }, opts.delay ?? 700 * waitK(g)); }   // bots and autopilot monsters take theirs; a person is asked
    for (const [key, h] of held) {
      if (h.tid !== tid || !g.pos[key]) { held.delete(key); continue; }   // the turn moved on (the mover fell, or the DM ended it)
      if (h.bot && !((entryOf(g, key) || [0, {}])[1] || {}).bot) { held.delete(key); state.done = ''; continue; }   // PD-461: taken over between two steps: the rest of the turn is the person's
      if (open.some(o => o.mover === key)) { h.seen = true; continue; }
      if (h.oa && !h.seen && Date.now() - h.at < 3000) continue;   // the prompt has not come back from the host yet
      if (Date.now() < h.due || (motionMode() === 'full' && busyMs(t) > 0)) continue;
      const rd = h.moved && readyFor(g, key, k => reactionSpent(g, k));
      if (rd && (Date.now() - h.at < READY_WAIT || (decides(t) && !((e => e.bot || guestly(g, e))((entryOf(g, rd) || [0, { bot: true }])[1]))))) continue;   // someone readied an attack for this: a moment to use it, or to let it pass; PD-466: your own character waits for you
      held.delete(key); const now0 = turnId(g); setTimeout(() => { const g1 = t.view().game; if (waits(t)) { held.set(key, h); return; } if (turnId(g1) === now0) playTurn(t, g1, key, pd, { ...h.opts, steps: h.rest, all: h.all }); }, h.oa ? opts.delay ?? 700 * waitK(g) : 0);
    } }
  const id = turnId(g);
  if (state.legAt !== id) {   // MD-182: a turn has just ended: a legendary monster may strike before the next one begins
    const was = state.legWas, gone = (g.undone || {}).id || ''; state.legAt = id; state.legWas = { k, line: lineOf(g), gone };
    const L = was && was.line === lineOf(g) && was.gone === gone && opts.autoMonsters && t.view().me === (g.dm || t.view().host) ? legendDue(g, was.k, m => meOf(g, m, pd).attacks, foesOf, m => kindSeen(pd, m)) : null;
    if (L && t.submit('g/legend', { key: L.key, cost: L.cost, ...(L.area ? { name: L.area.name } : {}) })) { state.legHold = Date.now() + (opts.delay ?? paceOf(g).start); if (L.area) { layLegend(t, L, opts.rng); return; } playTurn(t, t.view().game, L.key, pd, { ...opts, steps: [{ t: 'attack', target: L.target, attack: L.at.key, at: L.at }], reaction: true, legend: true }); return; }
    state.legAsk = null; if (was && was.line === lineOf(g) && was.gone === gone && !opts.autoMonsters && t.view().me === (g.dm || t.view().host) && legendChoices(g, was.k, m => meOf(g, m, pd).attacks, foesOf, m => kindSeen(pd, m)).length) { state.legAsk = { id, ended: was.k }; t.emit('state'); }
  }
  if (Date.now() < (state.legHold || 0)) return;
  if (state.legAsk) {   // MD-185: the DM is asked (legendpane.js); used, or no longer possible, and the turns go on
    if (state.legAsk.id === id && !opts.autoMonsters && !(g.enc.leg && Object.values(g.enc.leg).some(x => x.tid === tidOf(g))) && legendChoices(g, state.legAsk.ended, m => meOf(g, m, pd).attacks, foesOf, m => kindSeen(pd, m)).length) return;
    state.legAsk = null; t.emit('state');
  }
  if (g.dying && g.dying[k]) return;   // a dying character's turn is its death save, rolled above
  const v = t.view(); if (state.done === id || !botKey(g, k, opts.autoMonsters, v.me, v.me === (g.dm || v.host))) return;
  if (k[0] === 'c' && state.spentAt !== id && !fleeing(g, k)) { state.spentAt = id; const s = spentNow(g, k, pd); if (s !== !!(g.enc.spent || {})[k] && t.submit('g/spent', { key: k, ...(s ? {} : { end: true }) })) return; }   // MD-205: told before its turn, which waits for the vote this may open
  state.done = id;
  if (isLost(g.enc, k)) {   // PD-348.23: out of sight: the DM's device moves it where only the DM sees; when that brings it into view, the rest of the turn is played on the board
    setTimeout(() => { const g1 = t.view().game; if (turnId(g1) !== id) return; if (waits(t)) { state.done = ''; return; } if (!isLost(g1.enc, k)) { state.done = ''; return; } if (state.crept !== id && opts.creep && opts.creep(g1, k)) { state.crept = id; state.done = ''; return; } t.submit('g/endturn', {}); }, opts.delay ?? 0); return;   // at once: a pause here would tell the players that something moves in the dark (MD-146)
  }
  const gen = state.undone; setTimeout(() => whenStill(t, () => { try { const g1 = t.view().game, spent = ((g1.enc && g1.enc.acts[k]) || {}).action; if (turnId(g1) !== id || ((g1.undone || {}).id || '') !== (gen || '') || undoPending()) return; if (waits(t)) { state.done = ''; return; } if (isAlly(k) && (g1.npcs[k] || {}).mode === 'flee' && safeNow(g1, k)) { t.submit('g/npc', { key: k, gone: true }); t.submit('g/endturn', {}); return; } const p = playTurn(t, g1, k, pd, { step: opts.delay === undefined ? paceOf(g1).step : 0, ...opts, ...(spent ? { steps: [{ t: 'endturn' }] } : {}) }); if (p) p.catch(e => { console.warn('bot turn', e); t.submit('g/endturn', {}); }); } catch (e) { console.warn('bot turn', e); t.submit('g/endturn', {}); } }), opts.delay ?? startWait(g));   // a beat, so the table can see what happened; a device that reloads mid-turn does not act twice
}

/** PD-469: a party of only bots searches the bodies it can reach, nearest first and each at most once, before it goes on. It asks nobody. True while there is one being dealt with. */
function searchBodies(t, g, pd, state, mine, opts, now, rng) {
  const room = (t.meta && t.meta.roomId) || 'x', bodies = openBodies(g); if ((state.bodies || {}).room !== room) state.bodies = { room };
  const tried = state.bodies;
  if ((g.bodies || []).some(b => b.ask)) return true;   // waiting to hear what was there
  const busy = new Set(); for (const b of bodies) for (const k of mine) if (!tried['asked:' + b.id] && !busy.has(k) && searchWhy(g, b, k) === '') { tried['asked:' + b.id] = 1; busy.add(k); t.submit('g/search', { id: b.id, key: k }); }
  if (busy.size) return true;
  if (state.exploring || g.enc.queue.length || (motionMode() === 'full' && busyMs(t) > 0) || !(now - (state.quiet || now) > (opts.exploreAfter ?? 2500))) return bodies.some(b => !tried['asked:' + b.id] && (tried[b.id] || 0) < 8) && !!bodyPlan(g, mine, k => meOf(g, k, pd));
  const skip = new Set(bodies.filter(b => tried['asked:' + b.id] || (tried[b.id] || 0) >= 8).map(b => b.id)), plans = [], ends = new Set();
  for (const free = [...mine]; free.length;) {   // MD-40: each of the fallen has its own searcher, all at once
    const p = bodyPlan(g, free, k => meOf(g, k, pd), skip); if (!p) break;
    skip.add(p.id); const e = p.path.at(-1), at = e.x + ',' + e.y; if (ends.has(at)) continue; ends.add(at); free.splice(free.indexOf(p.key), 1); tried[p.id] = (tried[p.id] || 0) + 1; plans.push(p);
  }
  if (!plans.length) return false;
  state.exploring = true;
  setTimeout(() => { state.exploring = false; state.quiet = Date.now(); try { const cur = t.view().game; if (!waits(t) && cur.enc && cur.enc.phase === 'free' && !cur.enc.queue.length) for (const p of plans) t.submit('g/queue', { key: p.key, path: p.path }); } catch (e) { console.warn('search', e); } }, (100 + Math.floor(rng() * 200)) * waitK(g));
  return true;
}
/** MD-236: a party of only bots follows a hint to a secret door until it is found, and goes in. True while there is something to do about it. */
function huntSecrets(t, g, pd, state, mine, now) {
  if (!g.map) return false; const id = ((t.meta && t.meta.roomId) || 'x') + '|' + (g.map.label || ''), s = state.hunt && state.hunt.id === id ? state.hunt : (state.hunt = newHunt(id)); watchWalls(s, g.map);
  if (!Object.keys(s.doors).length && !hunches(g).length) return false;
  if (now < s.next || state.exploring || g.enc.queue.length || (g.dreq || []).length || (motionMode() === 'full' && busyMs(t) > 0)) { const on = s.on === true; if (on) huntNoted(now); return on; }
  const p = huntPlan(g, mine, k => meOf(g, k, pd), s); s.on = !!p; if (!p) return false; huntNoted(now); s.next = now + 700 * waitK(g); state.quiet = now;
  if (p.door) t.submit('g/dreq', { key: p.door.key, act: 'open', x: p.door.x, y: p.door.y });
  for (const w of p.walks || []) t.submit('g/queue', { key: w.key, path: w.path });
  for (const key of p.search || []) t.submit('g/dreq', { key, act: 'search' });
  return true;
}
const LOOKS = 2, ASIDE = 15;
/** The same number from 0 to 1 for the same words. */
const toss = w => { let h = 2166136261; for (const c of w) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
/** MD-24: a party of only bots looks over what it passes: from next to it at once, or up to 15 ft aside; two of them at most have a look at each thing. It asks nobody. True while one is on the way or waits to hear. */
function lookAbout(t, g, pd, state, mine, opts, now) {
  const at = ((t.meta && t.meta.roomId) || 'x') + '|' + ((g.map && g.map.label) || ''), s = state.looks && state.looks.at === at ? state.looks : (state.looks = { at, sent: {}, walks: {} }), all = openFeats(g); if (all.some(f => f.ask)) return true;
  const left = all.filter(f => !f.told && Object.keys(f.by || {}).length < LOOKS);
  const chat = (f, k) => f.beast ? !f.wary && !all.some(o => o !== f && o.beast === f.beast && (o.told || o.by)) && !f.by && toss(at + f.id + k) < (gentle((Object.values(g.cards).find(c => 'c:' + c.card.cid === k) || { card: {} }).card.cls) ? .9 : f.kind ? .1 : .4) : !f.kind || !f.wary && !all.some(o => o !== f && o.kind === f.kind && (o.told || o.by)) && !f.by && dares((alOf(f, k, pd).al), leanOf(((pd && pd.monsterPool && pd.monsterPool()) || []).find(m => m.name === f.kind) || { name: f.kind }), toss(at + f.id + k));   // MD-242
  for (const f of left) for (const k of mine) { const tag = f.id + '>' + k; if (s.sent[tag] || lookWhy(g, f, k) !== '' || !chat(f, k)) continue; s.sent[tag] = 1; botCheck(t, { op: 'g/featlook', base: { id: f.id, key: k, ...alOf(f, k, pd) }, key: k, r: rollCheck(pd && pd.bag, k, lookSkill(g, f)) }); return true; }
  if (state.exploring || g.enc.queue.length || (motionMode() === 'full' && busyMs(t) > 0) || !(now - (state.quiet || now) > (opts.exploreAfter ?? 900 * waitK(g)))) return false;
  const near = left.filter(f => (s.walks[f.id] || 0) < 2 && !Object.keys(f.by || {}).length && mine.some(k => chat(f, k) && Math.max(Math.abs(g.pos[k].x - f.x), Math.abs(g.pos[k].y - f.y)) <= 4)).map(f => ({ ...f, sz: 1 })), p = near.length ? bodyPlan(g, mine, k => meOf(g, k, pd), new Set(), near, ASIDE) : null;
  if (!p) return false; s.walks[p.id] = (s.walks[p.id] || 0) + 1; state.quiet = now; t.submit('g/queue', { key: p.key, path: p.path }); return true;
}
/** MD-41 (owner, 2026-12-23): after a fight the bots see to whoever is down before anything else: Cure Wounds or a healing potion (their own, or the fallen's) from beside them, Healing Word from where they stand. True while somebody is on the way or at it. */
function tendFallen(t, g, pd, state, mine, opts, now, rng, isDM) {
  const id = ((t.meta && t.meta.roomId) || 'x') + '|' + (g.combats | 0), s = state.tend && state.tend.id === id ? state.tend : (state.tend = { id, tries: {}, walks: {}, next: 0 });
  const down = Object.entries(g.dying || {}).filter(([k, x]) => k[0] === 'c' && x.st !== 'dead' && g.pos[k] && (s.tries[k] || 0) < 3 && (s.walks[k] || 0) < 12 && !noHealing(g, k) && !(g.fx || []).some(f => f.key === k && f.kind === 'heal')).map(([k]) => k);
  if (!down.length || !mine.length || !pd) return false;
  const ways = [];
  for (const target of down) {
    const hp = hpNow(g, target, pd, t.view().me, isDM); if (hp && hp.cur > 0) return true;   // healed: on their feet in a moment
    const p = g.pos[target], theirs = !!(pd.giveAwayPotion && pd.hasPotion && pd.hasPotion(target.slice(2)));
    for (const key of mine) {
      const me = meOf(g, key, pd), kind = me.heal ? 'heal' : theirs ? 'theirs' : me.potion && pd.giveAwayPotion ? 'give' : ''; const lay = me.powers && me.powers.find(x => x.kind === 'touch' && x.left > 0); const mend = me.powers && me.powers.find(x => isMend(x) && x.left > 0); if (!kind && !me.word && !lay && !mend) continue;
      if (mend) { const far = mendTargets(g, key, mend, mend.ways[1], pd).some(x => x.k === target), mw = far ? { left: 0, path: [] } : walkTo(g, key, me, p, 1); if (mw) ways.push({ target, key, t: 'power', power: mend.id, acts: far ? 2 : 1, w: mw, cost: mw.left }); }   // MD-140
      const w = kind ? walkTo(g, key, me, p, 1) : null; if (w) ways.push({ target, key, t: kind, w, cost: w.left + (kind === 'heal' ? 0 : 12) });
      const lw = lay ? walkTo(g, key, me, p, 1) : null; if (lw) ways.push({ target, key, t: 'power', power: lay.id, w: lw, cost: lw.left });   // MD-28
      if (me.word && gap(g.pos[key], p, distOf(g)) <= 60 && clear(g.map, g.pos[key], p, distOf(g))) ways.push({ target, key, t: 'word', w: { left: 0, path: [] }, cost: 9 });
    }
  }
  const best = ways.sort((a, b) => a.cost - b.cost)[0]; if (!best) return false;
  if (now < s.next || g.enc.queue.length || (motionMode() === 'full' && busyMs(t) > 0)) return true;
  const { target, key } = best;
  if (best.w.path.length) { s.walks[target] = (s.walks[target] || 0) + 1; s.next = now + 200 * waitK(g); t.submit('g/queue', { key, path: best.w.path }); return true; }
  s.tries[target] = (s.tries[target] || 0) + 1; s.next = now + (opts.exploreAfter ?? 1200) * waitK(g);
  const nm = k => ((entryOf(g, k) || [0, { card: {} }])[1].card || {}).name || 'Someone', say = (n, ev) => (opts.say || (() => {}))(n, false, ev);
  if (best.t === 'theirs') { const gave = pd.giveAwayPotion(target.slice(2)) || {}; if (gave.ok) healNow(t, g, key, target, rollDice(gave.dice || '2d4+2', rng), pd, `${nm(key)} gives ${nm(target)} the potion from their own pack`, '', say, isDM); return true; }
  playTurn(t, g, key, pd, { rng, say: opts.say, steps: [{ t: best.t, target, ...(best.power ? { power: best.power } : {}), ...(best.acts ? { acts: best.acts } : {}) }] }); return true;
}
/** MD-40: one round of the search after a fight: all go at once. Whatever one of them finds brings the rest there, then they fan out again. */
function tickSweep(t, g, pd, state, mine, opts, now, held = false) {
  const id = [(t.meta && t.meta.roomId) || 'x', (g.map && g.map.label) || '', g.combats | 0].join('|'), s = state.sweep && state.sweep.id === id ? state.sweep : (state.sweep = { id, round: 0, seenAt: {}, been: new Set(), known: null, rally: null, last: 0, looked: 0, next: 0 });
  if (!g.map || !mine.length || g.enc.queue.length || (g.dreq || []).length || now < s.next || (motionMode() === 'full' && busyMs(t) > 0)) return;
  s.round++; g.map.cells.forEach((c, i) => { if (c !== 'u' && s.seenAt[i] === undefined) s.seenAt[i] = s.known ? s.round : -9; });
  for (const k of mine) { const p = g.pos[k]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s.been.add((p.x + x) + ',' + (p.y + y)); }
  const skip = new Set([...Object.keys(state.took || {}).map(x => x.slice(x.indexOf('>') + 1).split('>')[0]), ...leftCaptives(t)]), meFor = k => meOf(g, k, pd), prizes = (g.loot || []).filter(l => !(l.kind === 'npc' && (l.known || skip.has(l.id))));
  const fresh = s.known && prizes.find(l => !s.known.has(l.id)); s.known = new Set([...(s.known || []), ...prizes.map(l => l.id)]); if (fresh) s.rally = { x: fresh.x, y: fresh.y, n: 2 };
  const over = () => held || t.submit('g/idle', { done: true }), enough = !prizes.length && opts.share && opts.share(g) >= SEEN_ENOUGH;
  if (enough && s.last >= LAST_MOVES) return over();
  const how = { seenAt: s.seenAt, round: s.round, been: s.been, skip, shut: heldLocks(g, state) }; let plan = [];
  if (s.rally && s.rally.n-- > 0) { const all = rallyPlan(g, mine, meFor, s.rally), one = prizes.length ? sweepPlan(g, [[...mine].sort((a, b) => Math.hypot(g.pos[a].x - s.rally.x, g.pos[a].y - s.rally.y) - Math.hypot(g.pos[b].x - s.rally.x, g.pos[b].y - s.rally.y))[0]], meFor, how) : []; const e = one[0] && one[0].path.at(-1); plan = [...one, ...all.filter(p => !one.some(o => o.key === p.key) && !(e && p.path.at(-1).x === e.x && p.path.at(-1).y === e.y))]; }
  if (!plan.length) { s.rally = null; plan = sweepPlan(g, mine, meFor, how); }
  s.next = now + (opts.exploreAfter ?? 150);
  const asked = state.asked || (state.asked = {}), walks = plan.filter(p => p.path.length), doors = plan.filter(p => p.door).filter(p => { const tag = p.key + p.door.act + p.door.x + p.door.y; if (asked[tag] && now - asked[tag] < 3000) return false; asked[tag] = now; return true; });
  for (const p of doors) { if (p.door.act === 'unlock') { const at = lockAt(g, p.door.x, p.door.y); state.picks[at] = (state.picks[at] || 0) + 1; } botCheck(t, { op: 'g/dreq', base: { key: p.key, ...p.door }, key: p.key }); }
  const send = enough ? walks.slice(0, LAST_MOVES - s.last) : walks; for (const p of send) t.submit('g/queue', { key: p.key, path: p.path }); if (enough) s.last += send.length;
  if (doors.length || send.length || plan.some(p => p.door)) return;
  if (enough || s.looked >= Math.min(2, mine.length)) return over();   // nowhere left to walk to: two of them look for a hidden door, then on
  t.submit('g/dreq', { key: mine[s.looked++], act: 'search' });
}
/* A door is no decision (owner, 2026-12-23): bots open it, or try the lock. A lock gets harder with every failed try, so after this many they look for another way; a person can still try it, and "keep exploring" gives them new tries. */
const PICKS = 3;
const lockAt = (g, x, y) => `${(g.map && g.map.label) || ''}|${x},${y}`;
/** The locks that held, as "x,y": no way through for the plan. A lock that is gone starts again. */
function heldLocks(g, state) {
  const picks = state.picks || (state.picks = {}), held = new Set(); if (keyFor(g)) return held;   // MD-237: none holds against the key
  for (const at of Object.keys(picks)) { const xy = at.slice(at.lastIndexOf('|') + 1), [x, y] = xy.split(',').map(Number); if (lockAt(g, x, y) !== at || !g.map || g.map.cells[y * g.map.w + x] !== 'L') delete picks[at]; else if (picks[at] >= PICKS) held.add(xy); }
  return held;
}
/** MD-59: the pin the person dropped: who listens goes there, who does not looks about by themselves. The pin goes when somebody is there, or after as many rounds as a large map takes. True while it stands. */
function toPin(t, g, pd, state, mine, now) {
  const go = g.orders && g.orders.go; if (!go) { state.pin = null; return false; } if (go.k === 'way') return true;   // they are leaving (onward.js)
  const id = `${go.x},${go.y}|${g.orders.at}`, s = state.pin && state.pin.id === id ? state.pin : (state.pin = { id, n: 0, next: 0, asked: {} }), keys = mine.filter(k => heeds(g, k, 'go'));
  if (now < s.next || g.enc.queue.length || (g.dreq || []).length || (motionMode() === 'full' && busyMs(t) > 0)) return true;
  const shut = heldLocks(g, state), meFor = k => meOf(g, k, pd), p = keys.length && s.n++ < 25 ? pinPlan(g, keys, meFor, go, shut) : { done: true }; s.next = now + 250 * waitK(g);
  if (p.done) { state.quiet = now; state.stopped = false; t.submit('g/order', { k: 'off', what: 'go' }); return true; }
  for (const x of p.steps) { if (!x.door) { t.submit('g/queue', { key: x.key, path: x.path }); continue; }
    if (x.door.act === 'unlock') { const at = lockAt(g, x.door.x, x.door.y); state.picks[at] = (state.picks[at] || 0) + 1; } t.submit('g/dreq', { key: x.key, ...x.door }); }
  const own = mine.filter(k => !keys.includes(k)); if (own.length) for (const x of sweepPlan(g, own, meFor, { shut })) if (x.path.length) t.submit('g/queue', { key: x.key, path: x.path });
  return true;
}
/** Free movement: each bot-played character watches the party and queues a move when its private roll says it is time (see botfree.js); a party of only bots has no one to follow, so after a quiet moment one of them explores toward a reward or the unrevealed edge. A bot next to a reward takes it. */
function tickFree(t, g, pd, state, opts) {
  const v = t.view(), isDM = v.me === (g.dm || v.host), free = state.free || (state.free = {}), rng = opts.rng || Math.random, now = Date.now();
  const all = Object.keys(g.pos).filter(k => k[0] === 'c' && !(g.dying && g.dying[k]) && botKey(g, k, false, v.me, isDM)), stay = readers(t), mine = all.filter(k => !stay.has(k)), held = mine.length < all.length;   // an unconscious bot does nothing; MD-224: one who reads stays
  for (const k of mine) {   // a reward within reach is picked up (once per reward); a captive is looked over first, and freed only by the DM or a player (F11: the DM has a say)
    for (const l of g.loot || []) { const p = g.pos[k], tag = [k, l.id, l.x, l.y, l.label, (g.map && g.map.label) || ''].join('>'); if (Math.max(Math.abs(p.x - l.x), Math.abs(p.y - l.y)) <= (p.sz || 1) && !(state.took || (state.took = {}))[tag]) { if (l.kind === 'npc' && opts.solo && isDM && decides(t) && !isDead(l)) { askCaptive(t, l.id, k); continue; }   /* PD-466: the player says what becomes of a captive */ state.took[tag] = 1; if (l.kind === 'npc' && opts.solo && isDM) { t.submit('g/take', { id: l.id, key: k }); continue; }   /* PD-452: nobody to ask at a Just me table: whoever reaches a captive frees them */ t.submit(l.kind === 'npc' ? 'g/exam' : 'g/take', { id: l.id, key: k }); } }
    for (const x of g.exams || []) if (x.key === k && x.st === 'roll' && !(state.rolled || (state.rolled = {}))[x.id]) { state.rolled[x.id] = 1; botCheck(t, { op: 'g/checkres', base: { id: x.id }, key: k, r: rollCheck(pd && pd.bag, k, x.skill, rng) }, rng); }   // a bot rolls its own check
  }
  if (waits(t)) return;   // PD-466: asked just now
  if (tendFallen(t, g, pd, state, mine, opts, now, rng, isDM)) return;   // MD-41: whoever is down first
  if (toPin(t, g, pd, state, all, now)) return;   // MD-59
  const sig = JSON.stringify([g.enc.queue.map(q => q.id), Object.entries(g.pos).map(([k, p]) => k + p.x + ',' + p.y)]);
  if (sig !== state.sig) { state.sig = sig; state.quiet = now; }
  const humans = Object.values(g.cards).some(c => !c.away && !c.bot && !guestly(g, c));   // a person-played character (held by its player or by the DM's seat) is who the bots follow; bots never explore ahead of one (run 6 friction 001)
  const stop = settled(g); if (state.stopped && !stop) { state.asked = {}; state.picks = {}; state.sweep = null; }   // told to keep exploring: every spot may be searched again
  state.stopped = stop;
  const alone = !humans && isDM && !!(opts.fought && opts.fought(g)) && Object.keys(g.pos).every(k => k[0] !== 'c' || (g.dying && g.dying[k]) || all.includes(k));   // MD-40: a party of bots that has fought here
  if (!humans && searchBodies(t, g, pd, state, mine, alone ? { ...opts, exploreAfter: opts.exploreAfter ?? 300 * waitK(g) } : opts, now, rng)) return;   // PD-469: the fallen first, then on
  if (!humans && lookAbout(t, g, pd, state, mine, alone ? { ...opts, exploreAfter: opts.exploreAfter ?? 300 * waitK(g) } : opts, now)) return;   // MD-24
  if (!humans && isDM && opts.solo && shopAbout(t, g, pd, state, mine, k => meOf(g, k, pd), now)) return;   // MD-32
  if (!humans && isDM && huntSecrets(t, g, pd, state, mine, now)) return;   // MD-236
  if (stop && !humans) return;   // three quiet rounds: the bots wait for the DM (PD-364)
  if (alone) return tickSweep(t, g, pd, state, mine, opts, now, held);
  if (!humans && mine.length && !g.enc.queue.length && now - (state.quiet || now) > (opts.exploreAfter ?? (decides(t) ? 2500 : 900) * waitK(g)) && !state.exploring && !(motionMode() === 'full' && busyMs(t) > 0)) {   // in Full auto nobody is about to step in: a shorter pause
    const x0 = exploreWho(g, mine, y => meOf(g, y, pd), new Set([...Object.keys(state.took || {}).map(x => x.slice(x.indexOf('>') + 1)), ...leftCaptives(t)]), heldLocks(g, state)), k = x0.key, plan2 = x0.plan, asked = state.asked || (state.asked = {});
    if (!plan2 && isDM && !held && !(g.exams || []).some(x => x.st === 'ask' || x.st === 'roll')) t.submit('g/idle', { done: true });   // nothing left to find here
    if (plan2 && plan2.door) { const tag = k + plan2.door.act + plan2.door.x + plan2.door.y; if (!asked[tag] || now - asked[tag] > 6000) { asked[tag] = now; if (plan2.door.act === 'unlock') { const at = lockAt(g, plan2.door.x, plan2.door.y); state.picks[at] = (state.picks[at] || 0) + 1; } state.quiet = now; botCheck(t, { op: 'g/dreq', base: { key: k, ...plan2.door }, key: k }, rng); } }   // a door in the way: ask to open it or try the lock
    else if (plan2 && plan2.search) { const p = g.pos[k], tag = 'search' + p.x + ',' + p.y; if ((asked[tag] || 0) < 3 && now - (asked.last || 0) > 6000) { asked[tag] = (asked[tag] || 0) + 1; asked.last = now; state.quiet = now; t.submit('g/dreq', { key: k, act: 'search' }); } else if ((asked[tag] || 0) >= 3 && isDM && !(g.dreq || []).length) t.submit('g/idle', { done: true }); }   // nowhere left to go: look for a secret door (three tries a spot)
    else if (plan2 && plan2.path.length) { const path = plan2.path; state.exploring = true; setTimeout(() => { state.exploring = false; state.quiet = Date.now(); try { const cur = t.view().game; if (!waits(t) && cur.enc && cur.enc.phase === 'free' && !cur.enc.queue.length) t.submit('g/queue', { key: k, path, way: true }); } catch (e) { console.warn('explore', e); } }, (300 + Math.floor(rng() * 600)) * waitK(g)); }
  }
  for (const k of mine) {   // with nobody playing, the first bot explores (above) and the others follow it
    if (!humans && k === all[0]) continue;
    const mem = free[k] || (free[k] = { mem: newMem(rng), busy: false });
    if (mem.busy) continue;
    const me = meOf(g, k, pd), path = freeMove(g, k, me, mem.mem, rng);   // observes, decides, and re-rolls its private initiative when it goes
    if (!path) continue;
    mem.busy = true;
    const wait = ((opts.freeDelay ?? 400) + (20 - mem.mem.init) * 40 + Math.floor(rng() * 500)) * waitK(g);   // the (new) private roll also scatters who goes first
    setTimeout(() => { mem.busy = false; try { const cur = t.view().game; if (!waits(t) && cur.enc && cur.enc.phase === 'free' && !cur.enc.queue.some(q => q.key === k)) t.submit('g/queue', { key: k, path }); } catch (e) { console.warn('free bot', e); } }, wait);
  }
}
