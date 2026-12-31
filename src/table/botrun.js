/* PD-342 E5: the DM device plays bot turns. Reads the table state, asks bots.js for a plan, turns steps into ops and rolls.
   pd = host() (bag, save, attacksOf, rollAttack, monsterInfo). Humans' characters are never edited here: a hit on one is a note for its player. */
import { keyFor } from './keys.js';
import { cuts, splitUp } from './split.js';
import { layAuras } from './aura.js';   // MD-166
import { layCatches, catchesDue, fromGround } from './mire.js';   // MD-209
import { marks, stands, tellStands, sear, lops, tellLops, headsOf } from './hardy.js';   // MD-155
import { concHit } from './conc.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { undoPending } from './undo.js';
import { waits, decides, askCaptive, leftCaptives } from './decide.js';   // PD-466
import { readers } from './moments.js';   // MD-224
import { rollCheck, rollEscape } from './exam.js';
import { ownRoll, sayRoll, throwsOwn } from './ownroll.js';   // MD-16
import { botCheck } from './inspire.js';
import { canSwallow, isBite, preyOf, sweepOf } from './gullet.js';
import { gutHurt } from './gutrun.js';
import { swallowsOf, gripOf, fromRider, spared, tacticsFor, heldBy, marksOn, gripWhy, palBeside } from './conds.js';
import { modOf } from '../characters.js';
import { plan, foesOf, others, opensDoors } from './bots.js';
import { landed as endOf } from '../map/path.js';
import { whyNot, gap, clear, hampered, coverOf, distOf } from './range.js';
import { edges, edgeText, usesUp, readyFor, standCost, sheetProne, halfSpeed, offSheet, condsIn, helpless, slowed, noHealing, riderOf, savesDue, saveHow, READY_WAIT, shieldAc, stanceOf, tollOn } from './stance.js';
import { isAlly, statsOf, capSaves, roundTag, isDead } from './npc.js';
import { doHand, handsFor } from './hands.js';
import { pickAttack } from './attack.js';
import { resultOn, resText } from './result.js';
import { dmCall } from './allow.js';
import { areaFor, savedAs } from './burst.js';
import { newMem, freeMove, exploreWho, bodyPlan } from './botfree.js';
import { openBodies, searchWhy } from './bodies.js';
import { newHunt, watchWalls, huntPlan, hunches, huntNoted } from './secrets.js';
import { powerWhy, soakOf, boost, boostSave, formOn, payActs } from './powers.js';
import { BOONS, spellDie, spellsOn, auraPlus, spellAc, spellPlus, markMoves, wakesOn, sleepersBy, soreOn } from './boons.js';
import { heroHarm, heroHinder, foeHinder, thriftOf } from './castplan.js';
import { fleeing, voteOpen, rallied, voters } from './flight.js';   // MD-53
import { unaware } from './quiet.js';   // MD-171
import { parryOf, legendDue, legendChoices } from './offturn.js';   // MD-181, MD-182
import { fleePlan } from './fleebot.js';
import { kindAt } from '../map/grid.js';
import { planOf, lingers, heeds, pinPlan } from './orders.js';   // MD-59
import { isChannel, doChannel, turnable, shares } from './channel.js';
import { isMend, doMend, mendTargets } from './mend.js';
import { spellTargets, takesTo, kindOf as kindSeen, turnWhy, diceAt, auraWith } from './spells.js';
import { castTemplate, laySweep, castAt, layLegend } from './castrun.js';
import { routed } from './morale.js';
import { regain, areasOf, useArea, areaSpell } from './breath.js';
import { foeSpells, spendSpell, asAttack, holdOn, tickHolds, mendable, mendFoe, bladeAim, swingBlade, throwShield, favour, letGo } from './foecast.js';
import { doShape } from './shape.js';
import { openFeats, lookWhy, lookSkill } from './feats.js';
import { shopAbout } from './shopbots.js';
import { sweepPlan, rallyPlan, walkTo, SEEN_ENOUGH, LAST_MOVES } from './sweep.js';
import { activeKey, isMonsterKey, tidOf, settled, combatants, isOut, reactionSpent, isLost } from './encounter.js';
import { reactorsFor } from './pd-game.js';
import { provokes } from '../map/oa.js';
import { noted, lineText, logNamer } from './events.js';
import { motionMode, busyMs, note as noteMotion, awaitDice, landed } from '../map/motion.js';
import { shotOf, lookOfSpell } from '../map/shots.js';
import { paceK, waitK, BREATH_START, BREATH_MS, ACTION_MS, SHAKE_MS, LUNGE_MS } from '../map/walk.js';
import { isMine, guestly } from './owners.js';
import { blindHere, seesIn, lampChoices } from './lamps.js';
import { hasFor, lightUp } from './lamppane.js';
import { alOf, dares, leanOf } from '../map/patrons.js';

export const rollDice = (expr, rng = Math.random) => { const m = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?\s*$/.exec(String(expr || '')); if (!m) return Math.max(1, Math.floor(+expr) || 1); let t = +(m[3] || '0').replace(/\s/g, ''); for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(rng() * +m[2]); return Math.max(0, t); };
/** The rules' critical damage dice, for who has no table at hand. */
export const critDice = rulesetOfTable(null).check.critDice;
const d20 = (rng = Math.random) => 1 + Math.floor(rng() * 20);
/** Why a monster's turn passed without a deed (MD-78). */
export const idleWords = (g, key) => condsIn(g, key).includes('fleeing') ? 'cowers in fear' : spellsOn(g, key).turned ? 'is turned and cowers' : foesOf(g, key).length ? 'cannot get at anybody' : 'waits';
export const baseName = n => String(n).replace(/\s+\d+$/, '');
const loose = {}, fled = {}, healUses = {};   // loose: hp of monsters with no tracker row; fled: turns a monster has run; healUses: heals a support bot has used this fight   // hit points of monsters that have no tracker row
export const shrugged = (k, type) => shrugs.add(kindOf(k) + '|' + type);
const shrugs = new Set(), kindOf = k => isMonsterKey(k) ? baseName(k.slice(2)) : k;   // kinds of foe seen to be immune to a damage type: everyone at the table has read the line
const SUPPORT = /cleric|druid|bard/i, RANGED = /ranger|wizard|sorcerer|warlock|rogue/i;

/** Is this the key of a token the DM device should play (a bot seat, or a monster when autoMonsters is on)? */
export const entryOf = (g, k) => Object.entries(g.cards).find(([, c]) => !c.away && c.card.cid === k.slice(2));
/** MD-129: a guest's hero whose turn the table is playing, for this once (guestclock.js). */
export const covered = new Set();
/** A bot plays a character when its party entry is flagged, on the device that holds it: the player's own (AFK), or the DM's for a seat with no player. */
export const botKey = (g, k, autoMonsters, me, isDM) => { if (isMonsterKey(k)) return !!autoMonsters && !!isDM; if (isAlly(k)) return !!isDM; if (isDM && covered.has(k)) return true; const e = entryOf(g, k); return !!e && !!e[1].bot && (isMine(g, me, e[1]) || (e[1].seat && !!isDM)); };

/** A swarm at half its hit points or fewer bites with fewer dice; its stat block says so in words. Those words are then done with, whatever the swarm's state. */
const THINNED = /\s*Or \d+ \(([^)]+)\) \w+ damage if the swarm has half of its hit points or fewer\.\s*/i;
/** A swarm's attack: half the dice at half its hit points; the book's next section, run on into the text ("Variant: Insect Swarms …", MD-247), is no part of the hit. */
export function swarmed(a, hp, max) { const m = THINNED.exec(a.rider || ''); return m ? { ...a, rider: a.rider.replace(THINNED, ' ').replace(/\s*\bVariant: .*$/s, '').trim(), ...(hp * 2 <= max ? { damage: m[1].replace(/\s/g, '') } : {}) } : a; }
/** What raising the shield in hand would add to the AC, 0 for none or when it is up already. */
export const shieldFor = (g, key, pd) => { const T = rulesetOfTable(g).turn, foe = isMonsterKey(key); return shieldAc(g, key) || !T.stanceCost('raise') || isAlly(key) ? 0 : T.raises(foe ? { foe, name: key.slice(2) } : { shield: (((pd && pd.handsOf && pd.handsOf(key.slice(2))) || []).find(h => h.kind === 'shield' && h.state === 'held') || {}).name }); };
/** A bot's last action: the shield goes up, rather than a third Strike that hardly ever hits. */
const raiseShield = (t, key, pd) => { const g = t.view().game, n = g.enc && !isOut(g, key) && !(((g.enc.acts || {})[key] || {}).action) && foesOf(g, key).length ? shieldFor(g, key, pd) : 0; if (n) t.submit('g/stance', { key, act: 'raise', n }); };
/** What a bot knows about its own token, read from the DM's bag / the monster pack. */
export function meOf(g, key, pd) {
  if (isAlly(key)) { const n = (g.npcs || {})[key] || {}, st = statsOf(n); return { key, hp: n.hp ? n.hp.cur : 1, maxHp: n.hp ? n.hp.max : 1, speed: Math.max(0, 30 - slowed(g, key)), role: 'melee', flee: n.mode === 'flee', attacks: [st.atk] }; }
  if (isMonsterKey(key)) {
    const row = ((pd.bag.init || {}).rows || []).find(r => r.name === key.slice(2)), info = pd.monsterInfo(baseName(key.slice(2))) || {}, K = rulesetOfTable(g).threat.knacks(baseName(key.slice(2))) || {}, casts = foeSpells(g, key, pd);   // MD-163
    const at = (info.attacks || []).filter(a => a.damage).map(a => row && row.hp ? swarmed(a, row.hp.cur, row.hp.max) : swarmed(a, 1, 1)).map((a, i) => ({ key: 'm' + i, label: a.name, reach: a.reach || 5, ranged: !!a.ranged, thrown: !!a.thrown, range: a.range || (a.ranged ? 60 : 0), long: a.long || 0, type: a.type, how: { weapon: true }, bonus: a.toHit, dmg: a.damage, plus: a.plus, rider: a.rider, save: a.save, ...(K.sneak ? { sneak: K.sneak } : {}) }));
    return { key, ...(routed(g, key, pd) ? { routed: true } : {}), ...(spellsOn(g, key).turned || condsIn(g, key).includes('fleeing') ? { flee: true } : {}), ...(opensDoors(info) ? { doors: true } : {}), tactics: K.frenzy || K.first ? { ...info.tactics, ...(K.frenzy ? { frenzy: true } : { first: true }) } : info.tactics, ...(K.reckless ? { reckless: true } : {}), ...(K.rampage ? { rampage: K.rampage } : {}), ...(K.quick ? { powers: [{ id: 'quick', kind: 'quick', acts: K.quick }] } : {}), ...(info.multi ? { multi: headsOf(g, key, row) ? info.multi.map(m => Array(headsOf(g, key, row)).fill(m[0])) : info.multi } : {}), ...(info.areas ? { areas: areasOf(key, pd) } : {}), ...(rulesetOfTable(g).threat.spells(baseName(key.slice(2))) ? { casts, hinder: foeHinder(casts), ...(casts.some(s => s.boon === 'sleep') ? { points: sleepy(g, key, pd) } : {}), wards: Object.fromEntries(casts.filter(s => s.kind === 'boon' && s.time === 'bonus').map(s => [s.boon, s])), mends: mendable(g, key, pd), blade: bladeAim(g, key, foesOf(g, key), pd) } : {}), hp: row && row.hp ? row.hp.cur : (loose[key] ?? 7), maxHp: row && row.hp ? row.hp.max : 7, speed: Math.max(0, (info.pace ?? info.speed ?? 30) - slowed(g, key)), role: at.length && at.every(x => x.ranged) ? 'ranged' : 'melee', attacks: at.length || info.name ? at : [{ key: 'm0', label: 'Strike', reach: 5, bonus: 3, dmg: '1d6' }] };   // MD-148: a Shrieker has no attack; the plain one is for a name no pack knows
  }
  const cid = key.slice(2), ch = (pd.bag.characters || []).find(c => c.id === cid), card = (entryOf(g, key) || [0, {}])[1].card || {};
  const at = (pd.attacksOf(cid) || []).map(a => ({ ...a, range: a.range || (a.ranged ? 60 : 0) }));
  const cls = String(card.cls || (ch && ch.class) || ''), ranged = at.some(a => a.ranged);
  const hf = pd.healFor ? pd.healFor(cid) : { kind: 'standin' }, supports = SUPPORT.test(cls) && (hf.kind === 'slot' ? hf.left > 0 : hf.kind === 'standin' && (healUses[key] || 0) < 3), potion = !!(pd.hasPotion && pd.hasPotion(cid)), word = SUPPORT.test(cls) && hf.kind === 'slot' && hf.left > 0 && pd.castWord ? { range: 60 } : null;
  const hands = pd.handsOf ? pd.handsOf(cid) || [] : [], twin = /^monk$/i.test(cls.trim()) || hands.filter(h => h.kind === 'weapon' && h.state === 'held' && h.light && !h.ranged).length > 1;   // a second strike with the bonus action
  const powers = (pd.powersOf ? pd.powersOf(cid) : []).map(p => p.kind === 'turn' ? { ...p, n: turnable(g, key, p, pd).length } : p.kind === 'share' ? { ...p, n: shares(g, key, p).reduce((a, x) => a + x.n, 0) } : p);
  const own = card.hp ? card.hp : { cur: 10, max: 10 }, hpCur = ch && ch.hp ? ch.hp.cur ?? ch.hp.max : own.cur, hpMax = ch && ch.hp ? ch.hp.max : own.max, form = ch && ch.form;
  if (form) return { key, powers, formed: true, ...(form.multi ? { multi: form.multi } : {}), potion: false, word: null, heal: null, twin: false, hp: form.hp, maxHp: form.max, speed: Math.max(0, form.speed - slowed(g, key)), stance: 'lead', hands: [], role: 'melee', attacks: at };   // MD-52: a beast fights as one
  // MD-52: the form a druid would take: one that hits at least as well as the druid does, or any when the druid is half down
  const beast = powers.some(p => p.kind === 'shape' && p.left > 0) ? (pd.formsOf(cid) || [])[0] : null, better = beast && (hpCur <= hpMax / 2 || beast.atk[0].toHit >= Math.max(0, ...at.filter(a => !a.slot).map(a => a.bonus || 0)));
  // MD-220: a fight that goes well by day: slots are dearer, and the last third is for a worse one (healing never waits)
  const thrift = thriftOf(g, foePoints(pd)), frugal = thrift > 1 && !!pd.worn && pd.worn(cid).slots <= .34;
  const boon = !frugal && hf.kind === 'slot' && hf.left > 1 && pd.spellsOf ? (pd.spellsOf(cid) || []).find(s => s.boon === 'bless' && !s.ends && s.slots.length) : null;   // MD-50: a slot stays for healing
  // MD-203: spells for the bonus action: who heals keeps a slot back for it
  const spirits = !frugal && (!SUPPORT.test(cls) || (hf.kind === 'slot' && hf.left > 1)) ? (pd.spellsOf ? pd.spellsOf(cid) || [] : []).find(s => s.around && s.time === 'action' && !s.ends && s.slots.length) : null;   // MD-235
  const ready = (pd.spellsOf ? pd.spellsOf(cid) || [] : []).filter(s => s.time === 'bonus' && s.slots.length), spare = !frugal && (!SUPPORT.test(cls) || (hf.kind === 'slot' && hf.left > 1)), wards = Object.fromEntries(ready.filter(s => spare && !s.ends && ['shield-of-faith', 'divine-favor', 'hunters-mark'].includes(s.boon)).map(s => [s.boon, s])), mass = ready.find(s => s.kind === 'heal' && s.many > 1);
  const harm = heroHarm(pd.spellsOf ? pd.spellsOf(cid) || [] : [], at, !frugal && (!SUPPORT.test(cls) || (hf.kind === 'slot' && hf.left > 2)), thrift);   // MD-204: a healer keeps two
  const hinder = heroHinder(pd.spellsOf ? pd.spellsOf(cid) || [] : [], !frugal && (!SUPPORT.test(cls) || (hf.kind === 'slot' && hf.left > 1)), thrift).map(s => s.kind === 'boon' ? { ...s, among: Object.keys(g.pos).filter(k => isMonsterKey(k) && takesTo(s, pd, k)) } : s), points = hinder.some(s => s.boon === 'sleep') ? sleepy(g, key, pd) : null;   // MD-206
  if (markMoves(g, key)) wards['hunters-mark'] = { range: 90, free: true };
  const spells = (pd.spellsOf ? pd.spellsOf(cid) || [] : []).filter(s => s.acts).map(s => s.only ? { ...s, among: Object.keys(g.pos).filter(k => isMonsterKey(k) && kindSeen(pd, k) === s.only) } : s);   // MD-141
  const swing = bladeAim(g, key, foesOf(g, key), pd, planOf(g, key).focus), blade = frugal && swing && swing.spell ? null : swing;   // MD-197
  const extra = rulesetOfTable(g).turn.extraAttacks(cls, (ch && ch.level) || card.level);   // MD-86
  return { key, potion, word, twin, ...(thrift > 1 ? { thrift } : {}), ...(blade ? { blade } : {}), ...(extra ? { extra } : {}), ...(rulesetOfTable(g).turn.reckless(cls, (ch && ch.level) || card.level) ? { reckless: true } : {}), ...(boon ? { boon } : {}), ...(spirits ? { spirits } : {}), ...(Object.keys(wards).length ? { wards } : {}), ...(mass ? { mass } : {}), ...(harm.length ? { harm } : {}), ...(hinder.length ? { hinder } : {}), ...(points ? { points } : {}), ...(spells.length ? { spells } : {}), ...(better ? { beast } : {}), powers, heal: supports ? { key: 'cure', range: 5, kind: hf.kind } : null, hp: ch && ch.hp ? ch.hp.cur : card.hp ? card.hp.cur : 10, maxHp: ch && ch.hp ? ch.hp.max : card.hp ? card.hp.max : 10, speed: Math.max(0, (card.speed || 30) - slowed(g, key)), stance: SUPPORT.test(cls) ? 'stick' : RANGED.test(cls) ? 'trail' : 'lead', hands, role: SUPPORT.test(cls) ? 'support' : RANGED.test(cls) && ranged ? 'ranged' : 'melee', attacks: at.length ? at : [{ key: 'improv', label: 'Improvised attack', reach: 5, bonus: 4 + Math.floor(((card.level || 1) - 1) / 4), dmg: '1d8+2' }] };
}

/** MD-206: the hit points of the foes Sleep can work on: {key: n}. */
const sleepy = (g, key, pd) => Object.fromEntries(foesOf(g, key).map(k => { if (!isMonsterKey(k)) { const c = ((entryOf(g, k) || [0, {}])[1] || {}).card || {}, ch = (pd.bag.characters || []).find(c => c.id === k.slice(2)), hp = isAlly(k) ? ((g.npcs || {})[k] || {}).hp : (ch && ch.hp) || c.hp; return [k, !hp || /elf/i.test(String((ch && ch.species) || c.species || '')) ? 0 : hp.cur ?? hp.max]; } const i = (pd.monsterInfo && pd.monsterInfo(baseName(k.slice(2)))) || {}, r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); return [k, /undead/.test(i.kind || '') || (i.ignores || []).some(c => ['charmed', 'unconscious'].includes(c)) || /elf/i.test(k) || !r || !r.hp ? 0 : r.hp.cur]; }).filter(([, n]) => n > 0));
const MINDLESS = /beast|undead|construct|ooze|plant/;
/** Hit points the monsters have left, by key. */
const foePoints = pd => Object.fromEntries((((pd.bag || {}).init || {}).rows || []).filter(r => r.hp).map(r => ['m:' + r.name, r.hp.cur]));
const hpFractions = (g, pd) => { const f = {}; for (const r of (pd.bag.init || {}).rows || []) if (r.hp && r.hp.max) f['m:' + r.name] = r.hp.cur / r.hp.max; for (const [k, n] of Object.entries(g.npcs || {})) f[k] = n.hp.cur / n.hp.max; for (const c of Object.values(g.cards)) if (!c.away && c.card.hp && c.card.hp.max) f['c:' + c.card.cid] = c.card.hp.cur / c.card.hp.max; for (const c of Object.values(g.cards)) if (c.bot) { const ch = (pd.bag.characters || []).find(x => x.id === c.card.cid); if (ch && ch.hp) f['c:' + c.card.cid] = ch.hp.cur / ch.hp.max; } for (const k of Object.keys(g.boons || {})) if (formOn(g, k)) f[k] = formOn(g, k).hp / formOn(g, k).max; return f; };
export const acOfKey = (g, k, pd) => bareAc(g, k, pd) + shieldAc(g, k) + spellAc(g, k) - tollOn(g, k, 'ac');
const bareAc = (g, k, pd) => { if (formOn(g, k)) return formOn(g, k).ac; if (isAlly(k)) return ((g.npcs || {})[k] || {}).ac || 10; if (isMonsterKey(k)) { const r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); if (r && r.ac) return +r.ac; const i = pd.monsterInfo(baseName(k.slice(2))); return i && i.ac ? +i.ac : 12; } const c = Object.values(g.cards).find(x => x.card.cid === k.slice(2)); return c && c.card.ac != null ? +c.card.ac : 12; };

/** The cover `target` has from an attack by `key` standing at `from`: everyone else on their feet may be in the line (PD-372). */
export function coverFor(g, key, from, target) {
  if (!g.map || !g.pos[target] || !rulesetOfTable(g).check.armour) return { ac: 0, by: '' };
  const name = k => k[0] === 'c' ? ((entryOf(g, k) || [0, {}])[1].card || {}).name : k.slice(2);
  const c = coverOf(g.map, from, g.pos[target], Object.keys(g.pos).filter(k => k !== key && k !== target && !isOut(g, k) && !g.pos[k].in).map(k => ({ ...g.pos[k], name: name(k) })), distOf(g)); return { ...c, ac: rulesetOfTable(g).check.coverAc(c.ac) };
}
/** Healing (or damage) on a character: edited here when its sheet is on this device, otherwise offered to its player as a one-tap prompt. */
export function applyEffect(t, g, target, eff, pd, text, say0, isDM, by = '') {
  const say = line => say0(line, eff.heal !== undefined && !/Chill Touch/.test(line) ? { k: 'heal', ...(by ? { a: by } : {}), t: target, n: eff.heal, x: line } : undefined);   // PD-459
  if (eff.heal && noHealing(g, target)) { say(text + ', but Chill Touch lets no healing through.'); return; }
  if (isAlly(target)) { if (eff.heal) t.submit('g/npc', { key: target, heal: eff.heal }); say(text + '.'); return; }
  const e = entryOf(g, target), cid = target.slice(2), local = e && (pd.bag.characters || []).some(c => c.id === cid) && (e[1].seat ? isDM : isMine(g, t.view().me, e[1]));
  if (local && pd.healChar && eff.heal !== undefined) { pd.healChar(cid, eff.heal); say(text + '.'); return; }
  t.submit('g/fx', { key: target, ...eff, label: text }); say(text + ' (their player taps Heal).');
}

/** A character's HP right now: from the sheet when it lives on this device, else from the card its player published. The card lags the sheet by a poll, so a hit that dropped a character used to read as "healed" and stand them up again (run 7 friction 005). */
function hpNow(g, k, pd, me, isDM) {
  const e = entryOf(g, k), ch = e && (e[1].seat ? isDM : isMine(g, me, e[1])) && ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === k.slice(2));
  if (ch && ch.form) return { max: ch.form.max, cur: ch.form.hp };   // MD-52: what is hit and healed is the beast
  if (!ch && formOn(g, k)) return { max: formOn(g, k).max, cur: formOn(g, k).hp };
  return ch && ch.hp ? { max: ch.hp.max, cur: ch.hp.cur ?? ch.hp.max } : e ? e[1].card.hp : undefined;
}
/** Apply damage to a target: a tracker row (monster) or a bot's own character; a human PC only gets a note. Returns {down, note}. */
export function hurt(g, k, dmg, pd, t, isDM, crit = false, bane = undefined) {   // bane: hardy.js; `stood` = it should have fallen and did not
  if (dmg > 0) for (const name of wakesOn(g, k)) t.submit('g/boon', { name, on: [k], end: true });   // MD-50: hurt, it comes back to itself
  if (dmg > 0 && isDM && isMonsterKey(k) && !(((((pd.bag.init || {}).rows || []).find(r => r.name === k.slice(2)) || {}).hp || {}).cur <= dmg)) for (const { name, mark } of soreOn(g, k)) t.submit('g/tpl', { ...areaFor(g.pos[k], { r: 0 }), by: mark.by, spell: mark.src, save: mark.save, dc: mark.dc, on: k, boon: name, ends: true, adv: true, auto: true });   // MD-207: a blow gives the laughing another save
  const lying = k[0] === 'c' && g.dying && g.dying[k];
  if (lying && isDM) {   // damage at 0 HP is a failed death save, not lost HP (run 11 friction 019)
    if (lying.st === 'dead' || dmg < 1) return { down: false };
    const c = entryOf(g, k), max = c && c[1].card.hp ? c[1].card.hp.max : 0;
    const blow = rulesetOfTable(g).down.blowAtZero(crit, dmg, max);
    if (!blow.n && !blow.dead) return { down: false };   // rules under which a blow does nothing more to the fallen
    t.submit('g/dfail', { key: k, n: blow.n, ...(blow.dead ? { dead: true } : {}) }); return { down: false, note: blow.dead ? ', which kills outright' : crit ? ' (two failed death saves)' : ' (a failed death save)' };
  }
  if (isAlly(k)) { t.submit('g/npc', { key: k, dmg }); return { down: false }; }   // the reducer keeps an ally's HP
  if (isMonsterKey(k)) { const r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); if (r && r.hp) { if (isDM && stands(g, k, dmg, r, bane, pd)) { r.hp.cur = 1; pd.save(); return { down: false, stood: true }; } r.hp.cur = Math.max(0, r.hp.cur - dmg); if (isDM && lops(g, k, dmg, r, bane)) r.hp.cur = 0; if (r.hp.cur <= 0) { r.dead = true; pd.save(); return { down: true }; } pd.save(); return { down: false }; } loose[k] = (loose[k] ?? 7) - dmg; return loose[k] <= 0 ? { down: true } : { down: false }; }   // no tracker row: a loose 7 hp (a goblin) keeps the fight honest
  const cid = k.slice(2), mine = entryOf(g, k), ch = (pd.bag.characters || []).find(c => c.id === cid);
  if (mine && ch && ch.hp && (mine[1].seat ? isDM : isMine(g, t.view().me, mine[1]))) {   // through the sheet's own damage rules (concentration, Relentless Endurance, the character log)
    const from = ch.hp.cur ?? ch.hp.max;
    const r = pd.charOps && pd.charOps.hp ? pd.charOps.hp(cid, 'damage', dmg) : null;
    if (!(r && r.ok)) ch.hp.cur = Math.max(0, (ch.hp.cur ?? ch.hp.max) - dmg);
    concHit(t, k, r);
    const dead = ch.hp.cur <= 0 && rulesetOfTable(g).down.massive(from, r && r.took !== undefined ? r.took : dmg, ch.hp.max);   // what is left over reaches the maximum: killed outright (SRD; run 8 friction 008). On the DM's device g/down tells the table so, once (run 14, 023)
    pd.save(); return { down: ch.hp.cur <= 0, dead, note: dead && !isDM ? ', which kills outright' : r && r.relentless ? '; Relentless Endurance keeps them at 1 HP' : '' }; }
  t.submit('g/fx', { key: k, dmg, label: `${(Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || { card: {} }).card.name || 'Your character'} takes ${dmg} damage` }); return { down: false, note: ' (their player taps Take)' };
}

/** How fast bots play, the DM's choice for the table (g.mode.pace): `start` = the wait before a turn, `step` = the wait after each step of it, in ms. */
export const PACES = { ludicrous: { start: 100, step: 60 }, faster: { start: 350, step: 150 }, fast: { start: 700, step: 300 }, normal: { start: 1200, step: 1500 }, slow: { start: 2500, step: 3500 } };
export const paceOf = g => PACES[g && g.mode && g.mode.pace] || PACES.normal;
/** PD-455: while tokens are seen to move, a turn is timed to six seconds: the wait after a step is what it takes to watch it (dice thrown on the mat were the action already). Else the plain step. */
function stepWait(t, key, kind, step, diced) {
  if (motionMode() !== 'full') return step;
  const k = paceK(t.view().game), rest = kind === 'attack' ? (diced ? 250 : ACTION_MS - SHAKE_MS - LUNGE_MS) * k : kind === 'move' ? BREATH_MS * k : Math.min(step, 800 * k);
  return busyMs(t, key) + Math.round(rest);
}
const startWait = g => motionMode() === 'full' ? BREATH_START[(g.mode || {}).pace] || BREATH_START.normal : paceOf(g).start;
/** Runs `fn` once nobody is still on the way or mid-blow on this device (PD-455). */
const whenStill = (t, fn) => { const ms = motionMode() === 'full' ? busyMs(t) : 0; if (ms > 0) setTimeout(() => whenStill(t, fn), ms); else fn(); };
/** Turns that wait, for an opportunity attack to be answered or for the table to follow the last step: key -> {tid, rest, all, opts, at, seen, oa, due}. The prompt lives only as long as the turn, and a bot used to end its turn before anyone could answer (run 7 friction 014). */
const held = new Map();
/** The attack an opportunity allows: melee only (SRD), so the first melee attack, else an unarmed strike (1 + Strength), never a bow (run 8 friction 016). */
export function oaAttack(g, key, pd, mover = '') {   // mover: whom it would hit; a snake that holds somebody else bites instead
  const me = meOf(g, key, pd), melee = (me.attacks || []).find(x => !x.ranged && !x.spell && !(mover && gripWhy(g, key, mover, x))); if (melee) return melee;
  const ch = ((pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), info = isMonsterKey(key) ? pd.monsterInfo(baseName(key.slice(2))) || {} : {}, str = isMonsterKey(key) ? (info.mods || {}).str || 0 : ch ? modOf(ch, 'str') || 0 : 0, level = Number((ch && ch.level) || ((entryOf(g, key) || [0, { card: {} }])[1].card || {}).level) || 1;
  return { key: 'unarmed', label: 'Unarmed strike', type: 'bludgeoning', how: { weapon: true }, reach: 5, bonus: str + 2 + Math.floor((level - 1) / 4), dmg: Math.max(1, 1 + str) };
}
/** The reactor's opportunity attack, made where the mover was when it left the reach (so cover counts from there; run 13): rolled against AC, damage applied, reaction spent. False when there is nothing to roll (the reaction is spent anyway). */
export function takeOA(t, g, o, pd, opts = {}) {
  if (g.halt && t.view().me !== (g.dm || t.view().host)) { t.submit('g/react', { id: o.id, take: true }); return true; }   // paused: refused, and said so; nothing is rolled
  let done = false;
  try { const at = pd && oaAttack(g, o.reactor, pd, o.mover); if (at && g.pos[o.mover]) { const then = o.at ? { ...g, pos: { ...g.pos, [o.mover]: { ...g.pos[o.mover], ...o.at } } } : g; playTurn(t, then, o.reactor, pd, { ...opts, steps: [{ t: 'attack', target: o.mover, attack: at.key, at }], reaction: true }); done = true; } } catch (e) { console.warn('opportunity attack', e); }
  t.submit('g/react', { id: o.id, take: true });
  return done;
}
export const BITE_WAIT = 20000;   // ms the bots leave for the save against a monster's hit
/** What a monster's hit brings besides damage: a save is laid on the table and resolves itself like an area's (castrun.js: a bot's is rolled, a person is asked, the damage follows; owner, 2026-12-24: poison still asked for a tap in Full auto), and the words of the stat block are in the event list. */
export function riderCard(t, g, key, target, at, say, pd = null) {
  const gulp = isBite(swallowsOf(g, key), at) ? swallowsOf(g, key) : null; if (gulp && at.save && !gulp.save) return;   // MD-186: the save in these words is the monster's own
  const card = target[0] === 'c' ? (entryOf(g, target) || [0, {}])[1].card || {} : null, foe = isMonsterKey(target) && pd && pd.monsterInfo && pd.monsterInfo(baseName(target.slice(2)));
  if ((card || foe) && spared(at.rider, card ? { kind: 'humanoid', species: card.species, size: 'Medium' } : { kind: foe.kind, size: foe.size }, g)) { say(`${at.label} on ${card ? card.name || '?' : target.slice(2)}: nothing more than the wound. ${card ? 'Their kind is' : 'It is'} immune to the rest.`); return; }
  const s = at.save, who = target[0] === 'c' ? (((entryOf(g, target) || [0, {}])[1].card || {}).name || '?') : target.slice(2), text = String(at.rider || ''), more = fromRider(text, !!s, g), gr = more.grapple, has = heldBy(t.view().game, key);
  if (s && g.pos[target]) t.submit('g/tpl', { ...areaFor(g.pos[target], { r: 0 }), by: key, spell: at.label, save: s.ability, dc: s.dc, on: target, auto: true, ...(s.damage ? { dmg: s.damage, type: s.type, half: !!s.half, n: rollDice(s.damage) } : {}), ...(gulp && canSwallow(t.view().game, key, target) ? { swallow: true } : {}), ...(/knocked prone/i.test(text) ? { prone: true } : {}), ...(more.cond ? { cond: more.cond, ...(more.again ? { again: true } : {}) } : {}) });
  if (gr && !has.includes(target) && !(gr.one && has.length)) t.submit('g/cond', { key: target, name: 'grappled', on: true, by: key, src: at.label, dc: gr.dc, ft: at.reach || 5, also: gr.also });
  if (text) say(`${at.label} on ${who}: ${text.replace(/\bDC \d+ (?=\w+ (?:saving throw|save)\b)/gi, '').replace(/^If the target is a[^.]*?, (it|the target) must /i, 'it must ')}`.replace(/^(.{0,136}\S)(\s.*)$/s, (m, a, b) => m.length > 140 ? a + '...' : m));
}
/** A bot's healing spell: a die a slot level and the caster's own modifier (P27-2: it was +2 for everybody), and how it came out. Without the sheet on this device, +2. */
export function healRoll(ch, cls, sides, level, rng = Math.random) {
  let mod = 2; try { const m = ch && ch.stats && modOf(ch, /bard/i.test(cls || ch.class || '') ? 'cha' : 'wis'); if (Number.isFinite(m)) mod = m; } catch {}
  const dice = rollDice(`${level}d${sides}`, rng); return { n: Math.max(1, dice + mod), how: `${level}d${sides}: ${dice}${mod ? `, ${mod > 0 ? '+' : '-'}${Math.abs(mod)}` : ''}` };
}
const nameIn = g => k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
/** What a monster's attack brings along, for a result that waits for the DM: it stays on this device, which will carry it out. */
const afters = new Map();
/* PD-459: an attack as an event. The words are what everybody may read (no armour class, no monster's roll); armour and HP are the DM's own note. */
const weapon = x => String(x.arm || '').replace(/^ with /, '');
/* `was` = what was rolled: once the DM has changed it, the roll and its dice stay out of the words, for the table is not told (result.js resText does the same). */
/** The number on the die badge. A monster's roll that the DM looked at first stays behind the screen, whether or not it was changed. */
const rolled = (x, was) => x.key[0] === 'm' && was !== x ? {} : { d: x.total };
const withWhat = x => weapon(x) ? { w: weapon(x) } : {};   // named in the short line (owner, 2026-12-23)
const missEvent = (x, own, was = x) => ({ k: 'miss', a: x.key, t: x.target, ...withWhat(x), ...rolled(x, was), x: own || `${weapon(x) || 'Attack'}${was.hit ? ': ' : `, ${x.total} to hit: `}misses${x.how || ''}` });
const hitEvent = (x, note, own, was = x) => ({ k: x.crit ? 'crit' : x.far ? 'shot' : 'hit', a: x.key, t: x.target, n: x.n, ...withWhat(x), ...rolled(x, was), x: own || [weapon(x), x.key[0] === 'c' && was.hit !== false ? `${x.total} to hit` : '', `${(was.hit !== false && x.n === was.n && x.detail) || x.n} damage${note || ''}`].filter(Boolean).join(', ') + (x.how || '') });
const changedNote = (was, x) => was.n !== x.n || was.hit !== x.hit ? `Rolled ${was.hit ? was.n : 'a miss'}, sent ${x.hit ? x.n : 'a miss'}.` : '';
/** What the DM alone reads about a blow: armour, and the HP before and after. */
function dmLine(g, x, pd) {
  const k = x.target, hp = isMonsterKey(k) ? (((pd.bag.init || {}).rows || []).find(r => r.name === k.slice(2)) || {}).hp : isAlly(k) ? ((g.npcs || {})[k] || {}).hp : (((pd.bag || {}).characters || []).find(c => c.id === k.slice(2)) || (entryOf(g, k) || [0, { card: {} }])[1].card).hp;
  const who = k[0] === 'c' ? ((entryOf(g, k) || [0, { card: {} }])[1].card || {}).name || '?' : k.slice(2), cur = hp ? hp.cur ?? hp.max : null;
  return `${rulesetOfTable(g).check.armour ? `Armour ${acOfKey(g, k, pd)}.` : ''}${cur === null || cur === undefined ? '' : x.hit === false ? ` ${who}: ${cur} HP.` : ` ${who}: ${cur} HP before, ${Math.max(0, cur - x.n)} after.`}`;
}
/** A hit lands: the HP, the line in the event list, the fall, what comes with it. x = the result (result.js); `text` = the DM's own sentence for it. */
export function landHit(t, g, x, pd, isDM, say, { toss = () => {}, after = null, text = '', was = x } = {}) {
  const tt = x.target, ally = isAlly(tt), far = !isDM && isMonsterKey(tt), own = isDM ? [dmLine(g, x, pd), changedNote(was, x)].filter(Boolean).join(' ') : '', h = ally || far ? { down: false } : hurt(g, tt, x.n, pd, t, isDM, x.crit, x.bane === true);
  noted(t, own, () => say(text || resText(x, nameIn(g), was, h.note || ''), hitEvent(x, h.note, text, was)));
  if (far && (x.n > 0 || x.cut || x.sear)) t.submit('g/hit', { key: x.key, target: tt, n: x.n, ...(x.cut ? { cut: true } : {}), ...(x.bane ? { bane: true } : {}), ...(x.sear ? { sear: true } : {}), ...(x.oa ? { oa: true } : {}) });   // P17-1: the DM's device takes it off the monster (tickHits)
  if (ally) hurt(g, tt, x.n, pd, t, isDM);   // the hit is told before what it does: the table itself says an ally falls (run 10, 029)
  toss(); if (h.stood) tellStands(t, tt); tellLops(t, tt); if (isDM && x.cut && !h.down) splitUp(t, tt, pd);   // MD-149
  if (h.down && isDM) t.submit('g/down', { key: tt, ...(h.dead ? { dead: true } : {}), ...(x.crit && tt[0] === 'c' && rulesetOfTable(g).down.critFalls ? { crit: true } : {}), ...(x.oa ? { by: x.key } : {}) });
  else if (!h.down && !(isDM && after && after()) && x.rider) t.submit('g/rider', { key: x.key, target: tt, spell: x.rider });   // slowed, no reactions, ... (PD-418); the fallen are past caring
  if (isDM && x.sear) sear(t, x, pd); if (isDM && isMonsterKey(tt)) gutHurt(g, x.key, tt, x.n, pd);
}
/** The DM sends a result (or the asker's device does, when the DM's is gone): f = what the DM changed, {hit, n, rider, text}. */
export function sendResult(t, x, f, pd, isDM) {
  const y = { ...x, ...f }, say = (text, ev) => t.submit('g/elog', { ...(isDM ? { text } : { key: x.key, text }), ...(ev !== undefined ? { ev } : {}) });
  if (x.kind === 'heal') return t.submit('g/resend', { id: x.id, n: y.n, ...(f.text ? { text: f.text } : {}) });
  if (!t.submit('g/resdone', { id: x.id })) return false;
  const g = t.view().game, name = nameIn(g), after = afters.get(x.id); afters.delete(x.id);
  if (!y.hit) return noted(t, isDM ? changedNote(x, y) : '', () => say(f.text || resText(y, name, x), missEvent(y, f.text, x)));
  if ((g.enc && g.enc.down[x.target]) || !(g.pos[x.target] || isLost(g.enc, x.target))) return say(`${name(x.target)} was down already: ${name(x.key)}'s attack changes nothing.`);
  landHit(t, g, y, pd, isDM, say, { after, text: f.text, was: x }); return true;
}
/** Heals the DM has sent are carried out here, on the caster's device. */
export function tickResults(t, g, me, isDM, pd) {
  for (const x of g.res || []) if (x.a === me && x.st === 'sent' && t.submit('g/resdone', { id: x.id })) {
    const say = (text, ev) => t.submit('g/elog', { key: x.key, text, ...(ev !== undefined ? { ev } : {}) }), text = (x.text || resText({ ...x, n: x.to }, nameIn(g), x)).replace(/\.$/, '');
    if (x.to > 0) applyEffect(t, t.view().game, x.target, { heal: x.to }, pd, text, say, isDM, x.key); else say(text + '.');
  }
}
/** Healing that was rolled: it waits for the DM where results do, else it lands now. `head` + `detail` = the sentence. */
export function healNow(t, g, key, target, n, pd, head, detail, say, isDM) {
  if (resultOn(t.view().game, key, isDM) && t.submit('g/res', { kind: 'heal', key, target, n, head, detail })) return;
  applyEffect(t, g, target, { heal: n }, pd, head + detail, say, isDM, key);
}
/** MD-28: use a class feature: spent on the sheet here, told and paid for at the table. Returns why not, or ''. `n` = the HP out of a healing pool. */
export function doPower(t, g, key, p, { on = key, n = 1, acts = 1, pd, isDM, rng = Math.random, say = () => {} }) {
  if (p.kind === 'shape' || p.kind === 'unshape') return doShape(t, g, key, p, { pd, form: on });   // MD-52
  if (isChannel(p)) return doChannel(t, g, key, p, { pd, heal: (k, n, text) => healNow(t, t.view().game, key, k, n, pd, text, ` for ${n}`, say, isDM) });   // MD-50
  if (isMend(p)) return doMend(t, g, key, p, { acts, on, pd, roll: d => rollDice(d, rng), heal: (k, n, words) => {   // MD-140
    const th = hpNow(g, k, pd, t.view().me, isDM), got = th ? Math.min(n, Math.max(0, th.max - Math.max(0, th.cur))) : n, nm = nameIn(g); if (got || k === on) healNow(t, t.view().game, key, k, n, pd, `${nm(key)} heals ${k === key ? 'themselves' : nm(k)}`, ` for ${got}${got < n ? ` (rolled ${n})` : ''} (${words})`, say, isDM); } });
  const why = powerWhy(g, key, p); if (why) return why;
  const nm = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2), touch = p.kind === 'touch', pay = touch ? Math.max(1, Math.min(p.left, n)) : 1;
  if (!(pd.usePower(key.slice(2), p.id, pay) || {}).ok) return 'That cannot be used now.';
  t.submit('g/power', { key, kind: p.kind, name: p.name, ...(p.kind === 'die' || touch ? { on } : {}), ...(p.die ? { die: p.die } : {}) });
  if (touch) healNow(t, g, key, on, pay, pd, `${nm(key)} lays hands on ${on === key ? 'themselves' : nm(on)}`, ` for ${pay}`, say, isDM);
  if (p.kind === 'heal') { const got = rollDice(p.dice, rng); healNow(t, g, key, key, got, pd, `${nm(key)} finds a second wind`, ` for ${got}`, say, isDM); }
  return '';
}
/** MD-119 (owner, 2026-12-26): "they can't fight blind". What a hero who stands in the dark and sees no foe lights first: the Light spell, or a torch in a free hand; '' when there is no need or no way. The small belt lamp shows no enemy and is not worth the action. */
export function strikesLight(g, key, pd) {
  if (key[0] !== 'c' || !blindHere(g, key) || foesOf(g, key).some(k => seesIn(g, key, k))) return '';
  const L = rulesetOfTable(g).light.LAMPS, c = lampChoices(g, key, hasFor(g, key, pd)).filter(x => !x.why && (L[x.kind].spell || L[x.kind].hand)); return (c.find(x => L[x.kind].spell) || c[0] || { kind: '' }).kind;
}
/** Play one bot turn. Returns the list of notes for the DM strip. Safe to call once per turn (the caller guards). */
const downing = new Map();   // MD-189: whom a gnoll has struck in melee this turn while they were up: {tag, on}
/** MD-189: the run and the bite a creature may add, because a blow of this turn dropped somebody: [move..., attack], or null. The bot takes it; the DM has a button for it (MD-202). */
export function rampageOf(t, key, pd) {
  const now = t.view().game, d = downing.get(key); if (!d || !now.enc || d.tag !== sneakTurn(t, now) || !d.on.some(k => isOut(now, k)) || isOut(now, key) || !now.pos[key] || fleeing(now, key) || ((now.enc.acts || {})[key] || {}).bonus) return null;
  const base = meOf(now, key, pd), go = plan({ ...now, enc: { ...now.enc, acts: { ...now.enc.acts, [key]: undefined } }, use: { ...now.use, [key]: undefined } }, { ...base, attacks: base.attacks.filter(a => a.label === base.rampage), multi: undefined, areas: undefined, speed: Math.floor(base.speed / 10) * 5, powers: [], reckless: false, rampage: '', casts: null, blade: null }, { ...planOf(now, key), hp: hpFractions(now, pd), retreat: false }), hitAt = go.findIndex(x => x.t === 'attack');
  return hitAt < 0 || !go.slice(0, hitAt).every(x => x.t === 'move') ? null : [...go.slice(0, hitAt), { ...go[hitAt], off: true }];
}
const sneaked = new Map(), sneakTurn = (t, g) => `${(t.meta || {}).roomId || ''}|${g.combats | 0}|${tidOf(g)}`;   // MD-152: whose Sneak Attack was used, and on which turn
const slams = new Map();   // MD-187: whom a mound's last slam hit, and on which turn
const throwing = new Set();   // PD-436: turns waiting for dice to land on the mat
/** Runs a turn straight through; it only waits (and returns a promise) where dice are really thrown. */
export function playTurn(...args) { const it = turnSteps(...args), go = v => { const s = it.next(v); return s.done ? s.value : s.value.then(go); }; return go(); }
function* turnSteps(t, g, key, pd, { rng = Math.random, say: say0 = () => {}, steps: forced = null, reaction = false, all = null, step = 0, mat = false, own = false, before = null, onBack = null, legend = false } = {}) {   // `steps` overrides the plan (a person's one Attack from the strip); own: this person's tap, so their dice may be theirs to throw (MD-16)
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
  const steps = forced || (prey && [{ t: 'attack', ...prey, gulp: true }, { t: 'endturn' }]) || (flee && fleePlan(g, me, { cap: k => handsFor(g, k, pd).most })) || plan(g, me, { ...planOf(g, key), ...(flee || (rallied(g) && spentNow(g, key, pd, me)) ? { retreat: false } : {}), hp: hpFractions(g, pd), tough: k => ((((pd.bag.init || {}).rows || []).find(r => 'm:' + r.name === k) || {}).hp || {}).max >= 20, immune: (k, type) => shrugs.has(kindOf(k) + '|' + type) }), name = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
  const idle = !steps.some(s => ['attack', 'heal', 'word', 'give', 'cast', 'boon', 'mass', 'foecast', 'breath', 'blade'].includes(s.t));
  if (!forced && idle && !flee) { const k = (key[0] !== 'm' || !MINDLESS.test(kindSeen(pd, key) || '')) && sleepersBy(g, key)[0]; if (k && t.submit('g/stance', { key, act: 'shake', on: k })) { t.submit('g/endturn', {}); return; } }   // MD-206
  const vines = !forced && isMonsterKey(key) && idle && gripOf(g, key); if (vines && vines.spell) { const die = d20(rng), mod = ((pd.monsterInfo(baseName(key.slice(2))) || {}).mods || {}).str || 0; t.submit('g/stance', { key, act: 'escape', total: die + mod, d20: die, skill: 'strength' }); t.submit('g/endturn', {}); return; }
  const grip = !forced && key[0] === 'c' && gripOf(g, key); if (grip && ((grip.gut && (grip.dire || me.hp <= me.maxHp / 2)) || !steps.some(s => ['attack', 'heal', 'word', 'give'].includes(s.t)))) {   // held, and nothing within reach: break free
    botCheck(t, { op: 'g/stance', base: { key, act: 'escape' }, key, r: rollEscape(pd.bag, key, rng, grip.str) }, rng); t.submit('g/endturn', {}); return;
  }
  if (!forced && isMonsterKey(key) && steps.every(s => s.t === 'endturn')) { const w = idleWords(g, key); say(`${name(key)} ${w}.`, { k: 'talk', a: key, w }); }   // P17-3: the turn passed without a word
  let pos = { ...g.pos[key] };
  let diced = false;   // PD-455: this turn's last attack was thrown on the mat
  const hold = (i, oa) => held.set(key, { bot: !!((entryOf(t.view().game, key) || [0, {}])[1] || {}).bot, tid: tidOf(g), rest: steps.slice(i + 1), all: all || steps, opts: { rng, say: say0, step, mat }, at: Date.now(), seen: false, moved: steps[i].t === 'move', oa, due: Date.now() + (step ? stepWait(t, key, steps[i].t, step, diced) : 0) });   // tickBots plays the rest
  for (const [i, s] of steps.entries()) {
    if (i && isOut(t.view().game, key)) return;   // MD-155: felled by its own blow
    if (i && step && !reaction && !['dash', 'disengage'].includes(steps[i - 1].t)) { hold(i - 1, false); return; }   // one step at a time, so people can follow
    if (s.t === 'move') {
      const use = g.use && g.use[key], L = all || steps, dis = (L.includes(s) ? L.slice(0, L.indexOf(s)) : L).some(x => x.t === 'disengage') || !!(use && use.tid === tidOf(g) && use.dis), hit = provokes(pos, s.path, reactorsFor(g, key), { disengaged: dis });
      t.submit('g/move', { key, from: { x: pos.x, y: pos.y }, path: s.path }); if (isDM) say(`${name(key)} moves ${s.path.length} square${s.path.length === 1 ? '' : 's'}.`, false); const l = s.path[s.path.length - 1]; pos = endOf(g.map, pos, l, others(g, key));
      { const now = t.view().game; if (!forced && catchesDue(now).some(x => x.key === key)) { hold(i, hit.length > 0); Object.assign(held.get(key), { rest: null, all: null }); return; } }   // MD-209: stopped by webs: the save first, then it thinks again with the feet it has left
      if (hit.length && i < steps.length - 1) { hold(i, true); return; }   // the rest of the turn waits for the answer (tickBots picks it up)
    }
    else if (s.t === 'hands') {   // PD-365: drop what is in the way (free), draw the next weapon (the turn's one free interaction)
      const dr = [], names = s.names || {}; let drew = false;
      for (const [n, id] of (s.drop || []).entries()) if (doHand(t, key, 'drop', id, pd, true).ok) dr.push(names.drop && names.drop[n] || 'weapon');
      if (s.draw) drew = doHand(t, key, 'draw', s.draw, pd, true).ok;
      if (dr.length || drew) say(`${name(key)} ${dr.length ? 'drops the ' + dr.join(' and the ') : ''}${dr.length && drew ? ' and ' : ''}${drew ? 'draws ' + (/^[aeiou]/i.test(names.draw || '') ? 'an ' : 'a ') + (names.draw || 'weapon') : ''}.`, false);
      me = meOf(g, key, pd);
    }
    else if (s.t === 'lift') {   // MD-53: one weapon is put away (the turn's free change), the rest is dropped
      for (let i = 0; i < 3 && !handsFor(t.view().game, key, pd).now; i++) { const w = (pd.handsOf(key.slice(2)) || []).find(x => x.state === 'held' && x.kind === 'weapon'); if (!w) break; const u = ((t.view().game.enc || {}).acts || {})[key] || {}, act = u.free ? 'drop' : 'stow'; if (!doHand(t, key, act, w.id, pd, true).ok) break; say(`${name(key)} ${act === 'drop' ? 'drops' : 'puts away'} the ${String(w.name).toLowerCase()}.`, false); }
      if (handsFor(t.view().game, key, pd).now) t.submit('g/carry', { key: s.target, by: key });
    }
    else if (s.t === 'reckless') { if (t.submit('g/stance', { key, act: 'reckless' })) g = t.view().game; }   // MD-189
    else if (s.t === 'out') { if (!t.submit('g/out', { key })) t.submit('g/endturn', {}); }
    else if (s.t === 'dodge') { if (s.pay && !(pd.usePower(key.slice(2), s.pay, 1) || {}).ok) continue; t.submit('g/stance', { key, act: 'dodge', ...(s.bonus ? { bonus: true } : {}) }); }
    else if (s.t === 'dash' || s.t === 'disengage') { { if (!Object.hasOwn(rulesetOfTable(g).turn.MOVES, s.t)) continue; if (s.pay && !(pd.usePower(key.slice(2), s.pay, 1) || {}).ok) continue; if (!t.submit('g/act', { key, act: s.t, ...(s.bonus ? { bonus: true } : {}) }) && s.bonus) continue; } say(`${name(key)} ${rulesetOfTable(g).turn.MOVES[s.t].told}.`, false); }
    else if (s.t === 'door') t.submit('g/dreq', { key, act: 'open', x: s.x, y: s.y });   // MD-146: the DM's device opens it on the real map
    else if (s.t === 'on') {   // the door is open now: the rest of the turn is thought through again
      const at = t.view().game, use = (at.use || {})[key], went = use && use.tid === tidOf(at) ? use.ft || 0 : 0; if (!at.map || kindAt(at.map, s.x, s.y) !== 'O' || isOut(at, key) || !at.pos[key]) continue;
      const base = meOf(at, key, pd); steps.splice(i + 1, steps.length, ...plan(at, { ...base, speed: Math.max(0, base.speed - went) }, { ...planOf(at, key), hp: hpFractions(at, pd), immune: (k, type) => shrugs.has(kindOf(k) + '|' + type) }));
    }
    else if (s.t === 'attack' && !forced && !s.made && !s.off && (swallowsOf(g, key) || {}).sweep && (((t.view().game.use || {})[key] || {}).tid === tidOf(g) ? t.view().game.use[key].ft || 0 : 0) + 5 <= (pd.monsterInfo(baseName(key.slice(2))) || {}).speed && !acted() && laySweep(t, key, rng)) continue;   // MD-187: the last step is into them
    else if (s.t === 'attack') {
      if (!reaction && key[0] === 'c' && pd.endPower && (((pd.bag.characters || []).find(c => c.id === key.slice(2)) || {}).active || {})['reckless-attack'] && t.submit('g/stance', { key, act: 'reckless' })) pd.endPower(key.slice(2), 'reckless-attack');   // MD-190: switched on on the sheet: the table takes it over, with what it costs
      if (!reaction && !s.off && !s.made && acted()) continue;   // one action a turn, whichever button asks
      { const n = !reaction && (s.at || me.attacks.find(a => a.key === s.attack) || {}).acts; if (n && !payActs(t.view().game, key, n)) continue; }   // MD-141
      if (!reaction && g.map && g.pos[s.target]) { const no = whyNot(g.map, pos, g.pos[s.target], s.at || me.attacks.find(a => a.key === s.attack) || me.attacks[0], true, distOf(g)); if (no) { say0(`${name(key)} cannot attack ${name(s.target)}: ${no}.`, true); continue; } }   // the plan was made before the move: check again from where the attacker really stands
      { const no = gripWhy(t.view().game, key, s.target, s.at || me.attacks.find(a => a.key === s.attack) || me.attacks[0]); if (no) { say0(`${name(key)} cannot attack ${name(s.target)} with that: ${no}.`, true); continue; } }   // P26-1
      if (s.at && s.at.cast && !spendSpell(t.view().game, key, s.at.cast, pd)) continue;   // MD-167
      const at = s.at || me.attacks.find(a => a.key === s.attack) || me.attacks[0], ac = acOfKey(g, s.target, pd);
      const R = rulesetOfTable(g).check;
      const ham = (!reaction || s.ready) && g.pos[s.target] ? hampered(pos, g.pos[s.target], at, R.crowds ? foesOf(g, key).map(k => g.pos[k]) : [], distOf(g)) : '';   // long range, or shooting with a foe at your side (PD-370)
      const edge = edges({ ...g, pos: { ...g.pos, [key]: { ...g.pos[key], ...pos } } }, key, s.target, ham.replace('next to you', 'too close')), live = t.view().game, mv = (live.use || {})[key], tac = tacticsFor({ ...live, pos: { ...live.pos, [key]: { ...g.pos[key], ...pos } } }, key, s.target, at, me.tactics, !reaction && mv && mv.tid === tidOf(live) ? mv.run : null, k => !helpless(live, k)), adv = edge.adv.push(...tac.adv) > 0, dis = edge.dis.length > 0, why = [...edge.adv, ...edge.dis].join(', '), sly = !!at.sneak && R.sneaks({ adv, dis, pal: palBeside({ ...live, pos: { ...live.pos, [key]: { ...g.pos[key], ...pos } } }, key, s.target, k => !helpless(live, k)), used: sneaked.get(key) === sneakTurn(t, live) });   // Dodge, Help, Hide (PD-413)
      // MD-16: the dice are thrown before anything is spent, so that a throw taken back leaves the turn as it was
      let pre = null, hitAsk = null; const swing = { ...(R.twice && (adv || dis) ? { adv, dis, why } : {}), ...(at.paid ? { paid: true } : {}) }, T = rulesetOfTable(g).turn, less = (reaction ? 0 : T.strikePenalty((((g.enc || {}).acts || {})[key] || {}).strikes, at.agile)) + R.edgeBonus(adv, dis) - tollOn(g, key, 'hit', at.ranged ? 'far' : '') + auraPlus(g, key), cid = key.slice(2), aim = own && key[0] === 'c' && at.damageKey && pd.diceFor && throwsOwn(t, g, key) ? pd.diceFor(cid, at.key, swing) : null;
      function* thrown(ask, run) { const tag = key + '|' + tidOf(g); throwing.add(tag); try { const v = ownRoll(t, ask, run); return v && typeof v.then === 'function' ? yield v : v; } finally { throwing.delete(tag); g = t.view().game; } }
      if (aim) {
        pre = yield* thrown(hitAsk = { key, title: `${name(key)} attacks ${name(s.target)}`, sub: `${at.label}, ${aim.mod + less < 0 ? '' : '+'}${aim.mod + less} to hit`, dice: aim.dice, add: less, back: !reaction, anyTurn: reaction, alive: now => reaction || (s.made ? ((((now.enc || {}).acts || {})[key] || {}).more > 0) : !((((now.enc || {}).acts || {})[key] || {})[s.off ? 'bonus' : 'action'])) },
          () => { if (before) before(); return pd.rollAttack(cid, at.key, swing); });
        if (pre === null) { if (onBack) onBack(); return; }
      } else if (before) before();
      const made = [...(s.made || []), at.key], next = reaction || s.off ? { n: 0 } : rulesetOfTable(g).turn.blows(me, made);   // MD-86: Multiattack, Extra Attack
      if (next.n && !own && !s.gulp) steps.splice(i + 1, 0, { t: 'more', target: s.target, attack: at.key, made });
      if (s.made) t.submit('g/eact', { key, act: 'action', next: true, atk: at.key, more: next.n });
      else if (!reaction) t.submit('g/eact', s.off ? { key, act: 'bonus' } : { key, act: 'action', ...(s.attack ? { atk: s.attack } : {}), ...(next.n ? { atk: at.key, more: next.n } : {}), ...((me.attacks.find(a => a.key === s.attack) || {}).slot ? { leveled: true } : {}), ...(at.acts ? { acts: at.acts } : {}) });   // an opportunity attack costs the reaction, not the action
      if (!reaction && !own && !s.off && !at.acts && T.strikesOn(((t.view().game.enc || {}).acts || {})[key])) steps.splice(i + 1, 0, { t: 'again', target: s.target, attack: at.key });   // MD-114: another Strike for another action
      const toss = () => { if (key[0] === 'c' && at.thrown && !at.ranged && g.pos[s.target] && gap(pos, g.pos[s.target], distOf(g)) > (at.reach || 5) && /^atk:/.test(at.key)) { const r = doHand(t, key, 'drop', at.key.slice(4), pd, true); if (r.ok) say(`${name(key)}'s ${String(at.label || 'weapon').replace(/ attack.*$/i, '').toLowerCase()} is thrown and lies where it fell.`, { k: 'guard', a: key, w: `throws the ${String(at.label || 'weapon').replace(/ attack.*$/i, '').toLowerCase()}` }); } };   // PD-365: a thrown weapon leaves the hand
      let total, nat20 = false, nat1 = false, dmg, two = '';
      const real = !pre && mat && waitK(g) === 1 && !reaction && key[0] === 'c' && at.damageKey && pd.throwAttack;
      function* roll(k, o) { if (!real) return pd.rollAttack(key.slice(2), k, o); const tid = tidOf(g), tag = key + '|' + tid; throwing.add(tag); try { return yield pd.throwAttack(key.slice(2), k, o); } finally { throwing.delete(tag); g = t.view().game; } }
      if (usesUp(g, key, s.target)) t.submit('g/struck', { key, target: s.target });
      const far = !!(at.ranged || at.spell || (g.pos[s.target] && gap(pos, g.pos[s.target], distOf(g)) > (at.reach || 5)));
      const strike = miss => { t.submit('g/strike', { key, target: s.target, ...(far ? { far: true } : {}), ...(miss ? { miss: true } : {}), ...(g.pos[s.target] ? shotOf(at, gap(pos, g.pos[s.target], distOf(g))) : {}) }); noteMotion(t, t.view().game); };   // PD-455: every device shows the blow
      const thrownAt = Date.now(), dice = miss => { diced = Date.now() - thrownAt > 1000; landed(key, miss); };   // dice that landed at once (the mat could not be seen) were not the action
      diced = false; if (real) { awaitDice(key); strike(); }   // the token shakes as long as the dice do
      if (key[0] === 'c' && at.damageKey) { const tid = tidOf(g), r = pre || (yield* roll(at.key, swing)); if (real && tidOf(g) !== tid) { dice(); return; } total = r && r.ok ? r.total : d20(rng) + (at.bonus || 0); nat20 = R.crits && r && r.nat20; nat1 = r && r.nat1; }
      else { const { n, r1, r2 } = R.attackDie(adv, dis, () => d20(rng)); if (adv !== dis && R.twice) two = `; d20: ${r1} and ${r2}`; total = n + (at.bonus || 0); ({ nat20, nat1 } = R.natural(n)); }
      const sd = spellDie(t.view().game, key, rng); total += sd + less;   // MD-50: Bless and Bane on whoever has no sheet
      const cov = coverFor(g, key, pos, s.target); if (!nat20 && !nat1) total += boost(t, key, ac + cov.ac - total, rng);   // MD-28: an inspiration die, where it can still make it a hit
      let hit = R.hits(total, ac + cov.ac, nat20, nat1), parried = false, warded = false;
      if (hit && !far) { const p = parryOf(t.view().game, s.target, key); if (p && !R.hits(total, ac + cov.ac + p, nat20, nat1) && t.submit('g/parry', { key: s.target, by: key })) { hit = false; parried = true; } }   // MD-181
      if (hit && !R.hits(total, ac + cov.ac + BOONS.shield.ac, nat20, nat1) && throwShield(t, s.target, pd)) { hit = false; warded = true; }   // MD-217
      nat20 = hit && R.critHit(total, ac + cov.ac, nat20);
      if (hit && g.pos[s.target] && R.closeCrit(gap(pos, g.pos[s.target], distOf(g)), s.target[0] === 'c' && g.dying && g.dying[s.target], () => condsIn(g, s.target))) nat20 = true;   // a hit from next to somebody helpless is a critical hit (SRD)
      const arm = at.label && at.key !== 'improv' ? ` with ${String(at.label).replace(/\s*\(.*\)$/, '').replace(/( spell)? attack$/i, '').slice(0, 24)}${s.off && !me.rampage && !at.spell && at.key !== 'atk:unarmed' ? ' (off hand)' : ''}` : s.off && !me.rampage ? ' (off hand)' : '', how = (parried ? ' (parried)' : warded ? ' (Shield)' : '') + (s.ready ? ' (readied)' : legend ? ' (legendary action)' : reaction ? ' (opportunity attack)' : '') + (adv || dis ? ` (${edgeText(edge, R)}${two})` : '') + (sd ? ` (${sd < 0 ? `Bane −${-sd}` : `Bless +${sd}`})` : auraPlus(g, key) ? ' (Bless +1)' : ''), behind = cov.ac ? `, which has ${cov.by}` : '';
      const x = { kind: 'attack', key, target: s.target, total, hit, crit: !!nat20, n: 0, arm, how, behind, detail: '', rider: riderOf(at.label) || '', oa: reaction && !s.ready && !legend, far, dice: String(at.flat ? '' : at.dmg || '').replace(/\s/g, '') };
      const after = () => {   // Pounce and Trampling Charge; venom, a bite that knocks over: the save is on the table, the rest is told (PD-420)
        if (tac.charge && tac.charge.dc && !isOut(t.view().game, s.target)) riderCard(t, g, key, s.target, { label: tac.charge.name, save: { ability: 'str', dc: tac.charge.dc }, rider: `DC ${tac.charge.dc} Strength save or be knocked prone.` }, say, pd);
        { const now = t.view().game, S = swallowsOf(now, key); if (isBite(S, at) && !S.save && !(S.alone && (s.made || reaction)) && canSwallow(now, key, s.target) && t.submit('g/swallow', { key, target: s.target })) return true;
          if (S && S.twice && !reaction) { const tag = sneakTurn(t, now) + s.target; if (slams.get(key) === tag && canSwallow(now, key, s.target)) t.submit('g/swallow', { key, target: s.target }); slams.set(key, tag); } }   // MD-186
        if (!(at.rider || at.save) || isOut(t.view().game, s.target)) return false; riderCard(t, g, key, s.target, at, say, pd); return true; };
      // under the mat, the line the log will have; a miss the DM may still change is not told
      sayRoll(hitAsk, total, hit ? lineText({ ...hitEvent(x), n: undefined }, logNamer(g)) : resultOn(t.view().game, key, isDM) ? `Rolled ${total} to hit, and the DM has the last word` : lineText(missEvent(x), logNamer(g)).replace(/, a miss$/, ''));
      const ask = () => { if (!resultOn(t.view().game, key, isDM) || !t.submit('g/res', x)) return false; const mine = (t.view().game.res || []).filter(y => y.a === t.view().me && y.key === key).pop(); if (isDM && mine) afters.set(mine.id, after); toss(); return true; };   // PD-425: the DM has the last word on what came of it
      if (!real) strike(!hit && !resultOn(t.view().game, key, isDM));
      if (!hit) { if (real) dice(!resultOn(t.view().game, key, isDM)); if (ask()) continue; noted(t, isDM ? dmLine(g, x, pd) : '', () => say(resText(x, name), missEvent(x))); toss(); continue; }   // the AC stays the DM's (run 8)
      let dmgAsk = null, thrownDmg = 0;
      if (at.flat) dmg = at.flat;   // an unarmed strike: 1 + Strength, no dice (run 16, 027)
      else if (key[0] === 'c' && at.damageKey) { const tid = tidOf(g), more0 = { ...(isMonsterKey(key) || !/^dmg:/.test(at.damageKey) ? {} : { offhand: !!s.off }), ...(nat20 ? { crit: true } : {}) };   // P22-1: the sheet knows of a natural 20, not of a paralyzed target
        const dd = pre ? pd.diceFor(cid, at.damageKey, more0) : null;
        const r = dd ? yield* thrown(dmgAsk = { key, title: `${name(key)} attacks ${name(s.target)}`, sub: `${at.label}, ${dd.words} damage`, line: `${total} to hit: ${nat20 ? 'a critical hit' : 'a hit'}. Now throw ${dd.words}.`, dice: dd.dice, back: false, anyTurn: reaction }, () => pd.rollAttack(cid, at.damageKey, more0)) : yield* roll(at.damageKey, more0);
        if (dd && (r === null || (!reaction && tidOf(g) !== tid))) return;
        if (real && tidOf(g) !== tid) { dice(); return; } thrownDmg = dmg = r && r.ok ? r.total : at.dmg ? rollDice(nat20 ? R.critDice(at.dmg) : at.dmg, rng) : 1; } else dmg = rollDice(nat20 ? R.critDice(at.dmg) : at.dmg, rng);
      const tt = s.target, res = pd.damageFor && at.type && !isAlly(tt) ? pd.damageFor(isMonsterKey(tt) ? { monster: baseName(tt.slice(2)) } : soakOf(t.view().game, tt), dmg, at.type, at.how) : null;   // resistance, immunity, vulnerability (PD-368)
      const typed = res && res.why ? (res.why === 'immune' ? ` (immune to ${at.type})` : ` (${res.why === 'weak to it' ? `weak to ${at.type}: ${res.applied - dmg} more than ${dmg}` : res.why === 'resistant' && res.applied !== Math.floor(dmg / 2) ? `resistant to ${at.type}: ${dmg - res.applied} less than ${dmg}` : `${res.why} to ${at.type}: ${res.why === 'resistant' ? 'half' : 'double'} of ${dmg}`})`) : ''; if (res) dmg = res.applied; if (res && res.why === 'immune') shrugs.add(kindOf(tt) + '|' + at.type);
      if (sly) sneaked.set(key, sneakTurn(t, t.view().game));   // MD-152: once a turn, where the rules say so
      let extra = 0; const more = [...(at.plus || []), ...tac.plus, ...spellPlus(t.view().game, key, s.target, at), ...(sly ? [{ damage: at.sneak, type: at.type, why: 'Sneak Attack' }] : [])].map(p => { let n = rollDice(nat20 ? R.critDice(p.damage) : p.damage, rng); const r = pd.damageFor && !isAlly(tt) ? pd.damageFor(isMonsterKey(tt) ? { monster: baseName(tt.slice(2)) } : soakOf(t.view().game, tt), n, p.type, {}) : null; if (r) n = r.applied; dmg += n; extra += n; return ` plus ${n} ${p.type}${p.why ? ` (${p.why})` : ''}${r && r.why ? ` (${r.why})` : ''}`; }).join(''), base = dmg;   // a dragon's bite burns too (PD-420)
      if (real) dice();
      Object.assign(x, { crit: !!nat20, n: dmg, detail: more ? `${base - extra}${typed}${more}, ${base} in all` : `${dmg}${typed}`, ...(cuts(tt, [at.type, ...(at.plus || []).map(p => p.type)]) ? { cut: true } : {}), ...marks(g, tt, [at.type, ...(at.plus || []).map(p => p.type), ...tac.plus.map(p => p.type)], { crit: !!nat20, close: !at.ranged && !at.spell && !!g.pos[tt] && gap(pos, g.pos[tt], distOf(g)) <= 5 }) });
      sayRoll(dmgAsk, thrownDmg, lineText(hitEvent(x), logNamer(g)));
      if (me.rampage && !reaction && !at.ranged && !isOut(t.view().game, s.target)) { const tag = sneakTurn(t, t.view().game), was = downing.get(key); downing.set(key, { tag, on: [...(was && was.tag === tag ? was.on : []), s.target] }); }   // MD-189
      if (!ask()) landHit(t, g, x, pd, isDM, say, { toss, after });
    } else if (s.t === 'pull') {   // MD-194: a friend out of a cube, and the acid for it
      const P = (swallowsOf(g, (g.pos[s.target] || {}).in) || {}).pull; if (!P || acted()) continue; const { total, d20: die } = rollCheck(pd.bag, key, 'strength', rng);
      if (botCheck(t, { op: 'g/pull', base: { key, on: s.target }, key, r: { total, d20: die, skill: 'strength' } }, rng)) castAt(t, { by: key, spell: 'Acid', dmg: P.dmg, type: 'acid' }, [key], rollDice(P.dmg, rng));
    } else if (s.t === 'heal') {   // Cure Wounds from a real slot when the sheet has slots, else a stand-in (three a fight)
      t.submit('g/eact', { key, act: 'action' });
      let level = 1, how = ''; const sheet = ((pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), cls = ((entryOf(g, key) || [0, {}])[1].card || {}).cls;
      if (me.heal && me.heal.kind === 'slot' && pd.castHeal) { const r = pd.castHeal(key.slice(2)); if (r && r.ok) { level = r.level; how = ` (Cure Wounds, level ${r.level} slot)`; } else { say(`${name(key)} is out of spell slots.`); continue; } }
      else healUses[key] = (healUses[key] || 0) + 1;
      const cure = healRoll(sheet, cls, 8, level, rng), amt = cure.n;
      const th = hpNow(g, s.target, pd, t.view().me, isDM), miss = th ? Math.max(0, th.max - th.cur) : amt, got = Math.min(amt, miss);   // say what was really restored, not the roll (run-5: "heals for 3" on a 1 HP wound)
      healNow(t, g, key, s.target, amt, pd, `${name(key)} heals ${name(s.target)}`, `${got < amt ? ` for ${got} (rolled ${amt}; ${cure.how})` : ` for ${amt} (${cure.how})`}${how}`, say, isDM);
    } else if (s.t === 'word' && pd.castWord) {   // Healing Word: a bonus action, 60 ft
      const r = pd.castWord(key.slice(2)); if (!(r && r.ok)) continue;
      t.submit('g/eact', { key, act: 'bonus' });
      const w = healRoll(((pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), ((entryOf(g, key) || [0, {}])[1].card || {}).cls, 4, r.level, rng), amt = w.n;
      healNow(t, g, key, s.target, amt, pd, `${name(key)} speaks Healing Word to ${name(s.target)}`, ` for ${amt} (${w.how})`, say, isDM);
    } else if (s.t === 'mass') {   // MD-203: Mass Healing Word: one roll, for everybody
      const now = t.view().game, on = s.on.filter(k => now.pos[k]); if (!on.length || turnWhy(((now.enc || {}).acts || {})[key], s.spell)) continue;
      const r = pd.castNow(key.slice(2), s.spell.id); if (!r || !r.ok) continue;
      t.submit('g/cast', { key, name: s.spell.name, time: 'bonus', level: r.level }); const n = rollDice(diceAt(s.spell.dice, s.spell, r.level), rng);
      for (const k of on) { const g1 = t.view().game, th = hpNow(g1, k, pd, t.view().me, isDM), got = th ? Math.min(n, Math.max(0, th.max - th.cur)) : n; if (got) healNow(t, g1, key, k, n, pd, `${name(key)} heals ${name(k)}`, ` for ${got} (${s.spell.name})`, say, isDM); }
    } else if (s.t === 'ward') {   // MD-203: Shield of Faith, Divine Favor, Hunter's Mark; a mark whose owner has fallen moves on without a slot
      const now = t.view().game; if (!now.pos[s.on] || isOut(now, s.on) || isOut(now, key)) continue;
      if (isMonsterKey(key)) { if (!turnWhy(((now.enc || {}).acts || {})[key], s.spell)) favour(t, key, s.spell, [s.on], pd); continue; }   // MD-231
      if (s.spell.free) { if ((((now.enc || {}).acts || {})[key] || {}).bonus || !t.submit('g/eact', { key, act: 'bonus' })) continue; }
      else { if (turnWhy(((now.enc || {}).acts || {})[key], s.spell)) continue; const r = pd.castNow(key.slice(2), s.spell.id); if (!r || !r.ok) continue; t.submit('g/cast', { key, name: s.spell.name, time: 'bonus', level: r.level }); }
      t.submit('g/boon', { key, name: s.boon, on: [s.on] });
    } else if (s.t === 'give' && pd.giveAwayPotion) {   // a healing potion handed to an ally
      const gave = pd.giveAwayPotion(key.slice(2)) || {}; if (!gave.ok) continue;
      t.submit('g/eact', { key, act: 'action' });
      healNow(t, g, key, s.target, rollDice(gave.dice || '2d4+2', rng), pd, `${name(key)} gives ${name(s.target)} a healing potion`, '', say, isDM);
    } else if (s.t === 'more') {   // MD-86: the next attack of the same action: the same foe with the same weapon, or whoever and whatever it can be; a step or two when nobody is left in reach
      const now = t.view().game, all1 = meOf(now, key, pd), { n, keys } = rulesetOfTable(g).turn.blows(all1, s.made); if (!n || isOut(now, key)) continue; g = now;   // who fell to the last blow strikes nobody who leaves
      const attack = keys.includes(s.attack) ? s.attack : undefined, can = p => !p.why && p.attack && !(p.foes.find(f => f.k === p.target) || {}).down, p = [{ attack, target: s.target }, { target: s.target }, { attack }, {}].map(w => pickAttack(now, key, pd, { ...w, only: keys })).find(can);
      if (p) { steps.splice(i + 1, 0, { t: 'attack', target: p.target, attack: p.attack.key, made: s.made }); continue; }
      const use = (now.use || {})[key], went = use && use.tid === tidOf(now) ? use.ft || 0 : 0, feet = Math.max(0, all1.speed - went); if (!feet || fleeing(now, key)) continue;
      const go = plan(now, { ...all1, attacks: all1.attacks.filter(a => keys.includes(a.key)), speed: feet, powers: [], hands: [], heal: null, word: null, potion: false, boon: null, wards: null, mass: null, harm: null, hinder: null, beast: null, twin: false, reckless: false, rampage: '', casts: null, blade: null }, { ...planOf(now, key), hp: hpFractions(now, pd), retreat: false }), hitAt = go.findIndex(x => x.t === 'attack');
      if (hitAt > 0 && go.slice(0, hitAt).every(x => x.t === 'move')) steps.splice(i + 1, 0, ...go.slice(0, hitAt), { ...go[hitAt], made: s.made });
    } else if (s.t === 'rampage') {   // MD-189: a blow of this turn dropped somebody: half its speed and a bite, for the bonus action
      const go = rampageOf(t, key, pd); if (!go) continue; g = t.view().game;
      say(`${name(key)} goes on a rampage.`, { k: 'guard', a: key, w: 'goes on a rampage' }); steps.splice(i + 1, 0, ...go);
    } else if (s.t === 'again') {   // MD-114: the same foe with the same weapon, or whoever is in reach
      const now = t.view().game; if (isOut(now, key)) continue; g = now; if (((now.enc.acts || {})[key] || {}).strikes > 1 && shieldFor(now, key, pd)) continue; const can = p => !p.why && p.attack && !(p.foes.find(f => f.k === p.target) || {}).down, p = [{ attack: s.attack, target: s.target }, { target: s.target }, { attack: s.attack }, {}].map(w => pickAttack(now, key, pd, w)).find(can);
      if (p) steps.splice(i + 1, 0, { t: 'attack', target: p.target, attack: p.attack.key });
    } else if (s.t === 'second') {   // MD-50: a second light weapon, a monk's fist
      const p = pickAttack(t.view().game, key, pd, {}, true); if (!p.why && p.attack && !((t.view().game.enc.acts || {})[key] || {}).bonus) steps.splice(i + 1, 0, { t: 'attack', target: p.target, attack: p.attack.key, off: true });
    } else if (s.t === 'boon') {   // MD-50: Bless
      const now = t.view().game, on = s.on.filter(k => now.pos[k] && !isOut(now, k)); if (acted() || !on.length) continue;
      const r = pd.castNow(key.slice(2), s.spell.id); if (!r || !r.ok) continue;
      t.submit('g/cast', { key, name: s.spell.name, time: s.spell.time, level: r.level }); t.submit('g/boon', { key, name: s.spell.boon, on, ...auraWith(s.spell, r.level) });
    } else if (s.t === 'cast') {   // MD-141
      const now = t.view().game, on = s.area ? null : spellTargets(now, key, s.spell).map(x => x.k).filter(k => s.on.includes(k)); if (acted() || (on && !on.length) || !payActs(now, key, s.acts)) continue;
      const r = pd.castNow(key.slice(2), s.spell.id, s.at || undefined); if (!r || !r.ok) continue;
      t.submit('g/cast', { key, name: s.spell.name, time: s.spell.time, level: r.level, acts: s.acts, ...(on && on.length === 1 && (s.spell.kind !== 'boon' || s.spell.save) ? { on: on[0] } : {}) });
      const d = { by: key, spell: s.spell.name, save: s.spell.save, dc: s.spell.dc, ...(s.dmg ? { dmg: s.dmg, type: s.spell.type, half: !!s.spell.half } : {}), ...(s.spell.leaves ? { leaves: s.spell.leaves } : {}), ...((s.area || s.spell.save) && s.spell.boon ? { boon: s.spell.boon } : {}), ...(s.area && s.spell.push ? { push: s.spell.push } : {}), ...lookOfSpell(s.spell) };
      if (s.spell.kind === 'boon' && !s.spell.save) t.submit('g/boon', { key, name: s.spell.boon, on }); else if (on) castAt(t, d, on, s.dmg ? rollDice(s.dmg, rng) : undefined); else castTemplate(t, { ...s.area, ...d }, rng);
    } else if (s.t === 'blade') {   // MD-196
      const now = t.view().game, at = !isOut(now, key) && !(((now.enc || {}).acts || {})[key] || {}).bonus && swingBlade(t, key, s.aim, pd); if (at) steps.splice(i + 1, 0, { t: 'attack', target: s.aim.target, at, off: true });
    } else if (s.t === 'foecast') {   // MD-167
      const now = t.view().game, c = s.spell, on = s.area ? [] : s.on.filter(k => now.pos[k] && !isOut(now, k)); if (acted() || (!s.area && !on.length)) continue;
      if (c.kind === 'attack') { steps.splice(i + 1, 0, { t: 'attack', target: on[0], at: asAttack(c) }); continue; }
      if (c.kind === 'boon') { favour(t, key, c, on, pd); continue; }   // MD-231
      if (c.conc) letGo(t, key, pd);
      if (!spendSpell(now, key, c, pd) || !t.submit('g/cast', { key, name: c.name, time: 'action', level: c.at, innate: true, ...(on.length ? { on: on[0] } : {}) })) continue;
      if (c.kind === 'heal') { mendFoe(t, key, on[0], rollDice(c.dmg, rng), pd); continue; }   // MD-196
      const d = { by: key, spell: c.name, ...(c.save ? { save: c.save, dc: c.dc } : {}), ...(c.dmg ? { dmg: c.dmg, type: c.type, half: !!c.half } : {}), ...(c.cond ? { cond: c.cond, again: !!c.again } : {}), ...(s.area && c.push ? { push: c.push } : {}), ...(c.boon ? { boon: c.boon } : {}), ...lookOfSpell(c) };
      if (s.area) { castTemplate(t, { ...s.area, ...d }, rng); if (c.conc) holdOn(key, c, '', pd); } else { if (c.conc) holdOn(key, c, on[0], pd); castAt(t, d, on, c.dmg ? rollDice(c.dmg, rng) : undefined); }
    } else if (s.t === 'breath') {   // MD-150
      if (!acted() && useArea(t, key, s.spell, pd)) castTemplate(t, { ...s.area, ...areaSpell(key, s.spell) }, rng);
    } else if (s.t === 'flurry') {   // MD-50: Flurry of Blows, two strikes with the fist
      const now = t.view().game, p = (pd.powersOf ? pd.powersOf(key.slice(2)) : []).find(x => x.kind === 'flurry'), a = pickAttack(now, key, pd, s.target ? { target: s.target } : {}, true); if (!p || a.why || !a.attack || powerWhy(now, key, p) || !(pd.usePower(key.slice(2), p.id, 1) || {}).ok) continue;
      t.submit('g/power', { key, kind: 'flurry', name: p.name }); steps.splice(i + 1, 0, { t: 'attack', target: a.target, attack: a.attack.key, off: true }, { t: 'fist', target: a.target, attack: a.attack.key });
    } else if (s.t === 'fist') {   // the second one: the same foe, or the next within reach
      const now = t.view().game, near = foesOf(now, key).filter(k => gap(now.pos[key], now.pos[k], distOf(g)) <= 5), on = near.includes(s.target) ? s.target : near[0]; if (on) steps.splice(i + 1, 0, { t: 'attack', target: on, attack: s.attack, off: true });
    } else if (s.t === 'power') {   // MD-28
      const now = t.view().game, p = (pd.powersOf ? pd.powersOf(key.slice(2)) : []).find(x => x.id === s.power && (!s.kind || x.kind === s.kind)); if (!p || (p.kind === 'again' && !foesOf(now, key).length)) continue;
      const hp = p.kind === 'touch' && hpNow(now, s.target, pd, t.view().me, isDM), lost = hp ? Math.max(1, hp.max - Math.max(0, hp.cur)) : p.left;
      if (doPower(t, now, key, p, { on: s.target || key, n: lost, acts: s.acts, pd, isDM, rng, say })) continue;
      if (p.kind === 'again') {   // one more action: what is left of the turn is thought through again from here
        const at = t.view().game, use = (at.use || {})[key], went = use && use.tid === tidOf(at) ? use.ft || 0 : 0, base = meOf(at, key, pd);
        steps.splice(i + 1, steps.length, ...plan(at, { ...base, speed: Math.max(0, base.speed - went) }, { ...planOf(at, key), hp: hpFractions(at, pd), retreat: false, immune: (k, type) => shrugs.has(kindOf(k) + '|' + type) }));
      }
    } else if (s.t === 'endturn') { raiseShield(t, key, pd); t.submit('g/endturn', {}); }
  }
  fleeCheck(t, g, key, all || steps, say, isDM);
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
  { const v = t.view(), isDM = v.me === (g.dm || v.host), tid = tidOf(g), open = (g.oa || []).filter(o => o.tid === tid), hit = state.reacted || (state.reacted = {});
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
  const chat = (f, k) => !f.kind || !f.wary && !all.some(o => o !== f && o.kind === f.kind && (o.told || o.by)) && !f.by && dares((alOf(f, k, pd).al), leanOf(((pd && pd.monsterPool && pd.monsterPool()) || []).find(m => m.name === f.kind) || { name: f.kind }), toss(at + f.id + k));   // MD-242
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
