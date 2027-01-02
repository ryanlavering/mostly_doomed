/* What the bots' turns are made of, one level under the turn itself (botrun.js) and its steps (botsteps.js): who is who, what a creature has, dice, harm and healing, and how a hit is told.
   pd = host(). Also the small memories of a fight that turns and ticks share (held, afters, sneaked ...). Nothing here plays a turn. MD-266: split from botrun.js. */
import { kindName } from './kinds.js';   // MD-285
import { splitUp } from './split.js';
import { stands, tellStands, sear, lops, tellLops, headsOf } from './hardy.js';   // MD-155
import { concHit } from './conc.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { canSwallow, isBite } from './gullet.js';
import { gutHurt } from './gutrun.js';
import { swallowsOf, fromRider, spared, heldBy, gripWhy } from './conds.js';
import { modOf } from '../characters.js';
import { plan, foesOf, opensDoors } from './bots.js';
import { coverOf, distOf } from './range.js';
import { condsIn, slowed, noHealing, shieldAc, tollOn } from './stance.js';
import { isAlly, statsOf } from './npc.js';
import { resultOn, resText } from './result.js';
import { areaFor } from './burst.js';
import { powerWhy, formOn } from './powers.js';
import { spellsOn, spellAc, markMoves, wakesOn, soreOn } from './boons.js';
import { heroHarm, heroHinder, foeHinder, thriftOf } from './castplan.js';
import { fleeing } from './flight.js';   // MD-53
import { planOf } from './orders.js';   // MD-59
import { isChannel, doChannel, turnable, shares } from './channel.js';
import { isMend, doMend } from './mend.js';
import { takesTo, kindOf as kindSeen } from './spells.js';
import { routed } from './morale.js';
import { areasOf } from './breath.js';
import { foeSpells, mendable, bladeAim } from './foecast.js';
import { doShape } from './shape.js';
import { isMonsterKey, tidOf, isOut, isLost } from './encounter.js';
import { noted } from './events.js';
import { motionMode, busyMs } from '../map/motion.js';
import { paceK, BREATH_START, BREATH_MS, ACTION_MS, SHAKE_MS, LUNGE_MS } from '../map/walk.js';
import { isMine } from './owners.js';
import { blindHere, seesIn, lampChoices } from './lamps.js';
import { hasFor } from './lamppane.js';


export const rollDice = (expr, rng = Math.random) => { const m = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?\s*$/.exec(String(expr || '')); if (!m) return Math.max(1, Math.floor(+expr) || 1); let t = +(m[3] || '0').replace(/\s/g, ''); for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(rng() * +m[2]); return Math.max(0, t); };
/** The rules' critical damage dice, for who has no table at hand. */
export const critDice = rulesetOfTable(null).check.critDice;
export const d20 = (rng = Math.random) => 1 + Math.floor(rng() * 20);
/** Why a monster's turn passed without a deed (MD-78). */
export const idleWords = (g, key) => condsIn(g, key).includes('fleeing') ? 'cowers in fear' : spellsOn(g, key).turned ? 'is turned and cowers' : foesOf(g, key).length ? 'cannot get at anybody' : 'waits';
export const baseName = n => String(n).replace(/\s+\d+$/, '');
export const loose = {}, fled = {}, healUses = {};   // loose: hp of monsters with no tracker row; fled: turns a monster has run; healUses: heals a support bot has used this fight   // hit points of monsters that have no tracker row
export const shrugged = (k, type) => shrugs.add(kindOf(k) + '|' + type);
export const shrugs = new Set(), kindOf = k => isMonsterKey(k) ? baseName(k.slice(2)) : k;   // kinds of foe seen to be immune to a damage type: everyone at the table has read the line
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
export const raiseShield = (t, key, pd) => { const g = t.view().game, n = g.enc && !isOut(g, key) && !(((g.enc.acts || {})[key] || {}).action) && foesOf(g, key).length ? shieldFor(g, key, pd) : 0; if (n) t.submit('g/stance', { key, act: 'raise', n }); };
/** What a bot knows about its own token, read from the DM's bag / the monster pack. */
export function meOf(g, key, pd) {
  if (isAlly(key)) { const n = (g.npcs || {})[key] || {}, st = statsOf(n); return { key, hp: n.hp ? n.hp.cur : 1, maxHp: n.hp ? n.hp.max : 1, speed: Math.max(0, 30 - slowed(g, key)), role: 'melee', flee: n.mode === 'flee', attacks: [st.atk] }; }
  if (isMonsterKey(key)) {
    const row = ((pd.bag.init || {}).rows || []).find(r => r.name === key.slice(2)), info = pd.monsterInfo(baseName(key.slice(2))) || {}, K = rulesetOfTable(g).threat.knacks(kindName(g, key)) || {}, casts = foeSpells(g, key, pd);   // MD-163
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
  const beast = powers.some(p => p.kind === 'shape' && p.left > 0) ? (pd.formsOf(cid) || [])[0] : null, wild = beast && ((pd.botForm && pd.botForm(cid, (g.combats | 0) + '|' + ((g.tally || {}).maps | 0))) || beast), better = beast && (hpCur <= hpMax / 2 || beast.atk[0].toHit >= Math.max(0, ...at.filter(a => !a.slot).map(a => a.bonus || 0)));
  // MD-220: a fight that goes well by day: slots are dearer, and the last third is for a worse one (healing never waits)
  const worn = pd.worn ? pd.worn(cid) : { slots: 1 }, thrift = worn.pact ? .5 : thriftOf(g, foePoints(pd)), frugal = thrift > 1 && worn.slots <= .34;   // MD-293: a Warlock's slots are back after the next short rest: spent freely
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
  return { key, potion, word, twin, ...(thrift > 1 ? { thrift } : {}), ...(blade ? { blade } : {}), ...(extra ? { extra } : {}), ...(rulesetOfTable(g).turn.reckless(cls, (ch && ch.level) || card.level) ? { reckless: true } : {}), ...(boon ? { boon } : {}), ...(spirits ? { spirits } : {}), ...(Object.keys(wards).length ? { wards } : {}), ...(mass ? { mass } : {}), ...(harm.length ? { harm } : {}), ...(hinder.length ? { hinder } : {}), ...(points ? { points } : {}), ...(spells.length ? { spells } : {}), ...(better ? { beast: wild } : {}), powers, heal: supports ? { key: 'cure', range: 5, kind: hf.kind } : null, hp: ch && ch.hp ? ch.hp.cur : card.hp ? card.hp.cur : 10, maxHp: ch && ch.hp ? ch.hp.max : card.hp ? card.hp.max : 10, speed: Math.max(0, (card.speed || 30) - slowed(g, key)), stance: SUPPORT.test(cls) ? 'stick' : RANGED.test(cls) ? 'trail' : 'lead', hands, role: SUPPORT.test(cls) ? 'support' : RANGED.test(cls) && ranged ? 'ranged' : 'melee', attacks: at.length ? at : [{ key: 'improv', label: 'Improvised attack', reach: 5, bonus: 4 + Math.floor(((card.level || 1) - 1) / 4), dmg: '1d8+2' }] };
}

/** MD-206: the hit points of the foes Sleep can work on: {key: n}. */
const sleepy = (g, key, pd) => Object.fromEntries(foesOf(g, key).map(k => { if (!isMonsterKey(k)) { const c = ((entryOf(g, k) || [0, {}])[1] || {}).card || {}, ch = (pd.bag.characters || []).find(c => c.id === k.slice(2)), hp = isAlly(k) ? ((g.npcs || {})[k] || {}).hp : (ch && ch.hp) || c.hp; return [k, !hp || /elf/i.test(String((ch && ch.species) || c.species || '')) ? 0 : hp.cur ?? hp.max]; } const i = (pd.monsterInfo && pd.monsterInfo(baseName(k.slice(2)))) || {}, r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); return [k, /undead/.test(i.kind || '') || (i.ignores || []).some(c => ['charmed', 'unconscious'].includes(c)) || /elf/i.test(k) || !r || !r.hp ? 0 : r.hp.cur]; }).filter(([, n]) => n > 0));
export const MINDLESS = /beast|undead|construct|ooze|plant/;
/** Hit points the monsters have left, by key. */
const foePoints = pd => Object.fromEntries((((pd.bag || {}).init || {}).rows || []).filter(r => r.hp).map(r => ['m:' + r.name, r.hp.cur]));
export const hpFractions = (g, pd) => { const f = {}; for (const r of (pd.bag.init || {}).rows || []) if (r.hp && r.hp.max) f['m:' + r.name] = r.hp.cur / r.hp.max; for (const [k, n] of Object.entries(g.npcs || {})) f[k] = n.hp.cur / n.hp.max; for (const c of Object.values(g.cards)) if (!c.away && c.card.hp && c.card.hp.max) f['c:' + c.card.cid] = c.card.hp.cur / c.card.hp.max; for (const c of Object.values(g.cards)) if (c.bot) { const ch = (pd.bag.characters || []).find(x => x.id === c.card.cid); if (ch && ch.hp) f['c:' + c.card.cid] = ch.hp.cur / ch.hp.max; } for (const k of Object.keys(g.boons || {})) if (formOn(g, k)) f[k] = formOn(g, k).hp / formOn(g, k).max; return f; };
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
export function hpNow(g, k, pd, me, isDM) {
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
export function stepWait(t, key, kind, step, diced) {
  if (motionMode() !== 'full') return step;
  const k = paceK(t.view().game), rest = kind === 'attack' ? (diced ? 250 : ACTION_MS - SHAKE_MS - LUNGE_MS) * k : kind === 'move' ? BREATH_MS * k : Math.min(step, 800 * k);
  return busyMs(t, key) + Math.round(rest);
}
export const startWait = g => motionMode() === 'full' ? BREATH_START[(g.mode || {}).pace] || BREATH_START.normal : paceOf(g).start;
/** Runs `fn` once nobody is still on the way or mid-blow on this device (PD-455). */
export const whenStill = (t, fn) => { const ms = motionMode() === 'full' ? busyMs(t) : 0; if (ms > 0) setTimeout(() => whenStill(t, fn), ms); else fn(); };
/** Turns that wait, for an opportunity attack to be answered or for the table to follow the last step: key -> {tid, rest, all, opts, at, seen, oa, due}. The prompt lives only as long as the turn, and a bot used to end its turn before anyone could answer (run 7 friction 014). */
export const held = new Map();
/** The attack an opportunity allows: melee only (SRD), so the first melee attack, else an unarmed strike (1 + Strength), never a bow (run 8 friction 016). */
export function oaAttack(g, key, pd, mover = '') {   // mover: whom it would hit; a snake that holds somebody else bites instead
  const me = meOf(g, key, pd), melee = (me.attacks || []).find(x => !x.ranged && !x.spell && !(mover && gripWhy(g, key, mover, x))); if (melee) return melee;
  const ch = ((pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), info = isMonsterKey(key) ? pd.monsterInfo(baseName(key.slice(2))) || {} : {}, str = isMonsterKey(key) ? (info.mods || {}).str || 0 : ch ? modOf(ch, 'str') || 0 : 0, level = Number((ch && ch.level) || ((entryOf(g, key) || [0, { card: {} }])[1].card || {}).level) || 1;
  return { key: 'unarmed', label: 'Unarmed strike', type: 'bludgeoning', how: { weapon: true }, reach: 5, bonus: str + 2 + Math.floor((level - 1) / 4), dmg: Math.max(1, 1 + str) };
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
export const afters = new Map();
/* PD-459: an attack as an event. The words are what everybody may read (no armour class, no monster's roll); armour and HP are the DM's own note. */
const weapon = x => String(x.arm || '').replace(/^ with /, '');
/* `was` = what was rolled: once the DM has changed it, the roll and its dice stay out of the words, for the table is not told (result.js resText does the same). */
/** The number on the die badge. A monster's roll that the DM looked at first stays behind the screen, whether or not it was changed. */
const rolled = (x, was) => x.key[0] === 'm' && was !== x ? {} : { d: x.total };
const withWhat = x => weapon(x) ? { w: weapon(x) } : {};   // named in the short line (owner, 2026-12-23)
export const missEvent = (x, own, was = x) => ({ k: 'miss', a: x.key, t: x.target, ...withWhat(x), ...rolled(x, was), x: own || `${weapon(x) || 'Attack'}${was.hit ? ': ' : `, ${x.total} to hit: `}misses${x.how || ''}` });
export const hitEvent = (x, note, own, was = x) => ({ k: x.crit ? 'crit' : x.far ? 'shot' : 'hit', a: x.key, t: x.target, n: x.n, ...withWhat(x), ...rolled(x, was), x: own || [weapon(x), x.key[0] === 'c' && was.hit !== false ? `${x.total} to hit` : '', `${(was.hit !== false && x.n === was.n && x.detail) || x.n} damage${note || ''}`].filter(Boolean).join(', ') + (x.how || '') });
const changedNote = (was, x) => was.n !== x.n || was.hit !== x.hit ? `Rolled ${was.hit ? was.n : 'a miss'}, sent ${x.hit ? x.n : 'a miss'}.` : '';
/** What the DM alone reads about a blow: armour, and the HP before and after. */
export function dmLine(g, x, pd) {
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
export const downing = new Map();   // MD-189: whom a gnoll has struck in melee this turn while they were up: {tag, on}
/** MD-189: the run and the bite a creature may add, because a blow of this turn dropped somebody: [move..., attack], or null. The bot takes it; the DM has a button for it (MD-202). */
export function rampageOf(t, key, pd) {
  const now = t.view().game, d = downing.get(key); if (!d || !now.enc || d.tag !== sneakTurn(t, now) || !d.on.some(k => isOut(now, k)) || isOut(now, key) || !now.pos[key] || fleeing(now, key) || ((now.enc.acts || {})[key] || {}).bonus) return null;
  const base = meOf(now, key, pd), go = plan({ ...now, enc: { ...now.enc, acts: { ...now.enc.acts, [key]: undefined } }, use: { ...now.use, [key]: undefined } }, { ...base, attacks: base.attacks.filter(a => a.label === base.rampage), multi: undefined, areas: undefined, speed: Math.floor(base.speed / 10) * 5, powers: [], reckless: false, rampage: '', casts: null, blade: null }, { ...planOf(now, key), hp: hpFractions(now, pd), retreat: false }), hitAt = go.findIndex(x => x.t === 'attack');
  return hitAt < 0 || !go.slice(0, hitAt).every(x => x.t === 'move') ? null : [...go.slice(0, hitAt), { ...go[hitAt], off: true }];
}
export const sneaked = new Map(), sneakTurn = (t, g) => `${(t.meta || {}).roomId || ''}|${g.combats | 0}|${tidOf(g)}`;   // MD-152: whose Sneak Attack was used, and on which turn
export const slams = new Map();   // MD-187: whom a mound's last slam hit, and on which turn
export const throwing = new Set();   // PD-436: turns waiting for dice to land on the mat
