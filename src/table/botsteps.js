/* The steps of a creature's turn, one function each (MD-266: split from turnSteps in botrun.js, which walks through them).
   step(cx, s, i): cx is the turn (made in turnSteps), s the step, i its place in cx.steps; a step may put more steps after itself. It returns STOP when the turn is over or waits, anything else goes on with the next step.
   cx.g, cx.me, cx.pos and cx.diced change as the turn goes on: read them from cx each time, never keep a copy, because what is told after the dice have landed must see the table as it is then.
   Seeded games depend on the order of dice and of t.submit. */
import { cuts } from './split.js';
import { catchesDue } from './mire.js';   // MD-209
import { marks } from './hardy.js';   // MD-155
import { rulesetOfTable } from '../rulesets/table.js';
import { rollCheck } from './exam.js';
import { ownRoll, sayRoll, throwsOwn } from './ownroll.js';   // MD-16
import { botCheck } from './inspire.js';
import { canSwallow, isBite } from './gullet.js';
import { swallowsOf, tacticsFor, gripWhy, palBeside } from './conds.js';
import { plan, foesOf, others } from './bots.js';
import { landed as endOf } from '../map/path.js';
import { whyNot, gap, hampered, distOf } from './range.js';
import { edges, edgeText, usesUp, condsIn, helpless, riderOf, tollOn } from './stance.js';
import { isAlly } from './npc.js';
import { doHand, handsFor } from './hands.js';
import { pickAttack } from './attack.js';
import { resultOn, resText } from './result.js';
import { powerWhy, soakOf, boost, payActs } from './powers.js';
import { BOONS, spellDie, auraPlus, spellPlus } from './boons.js';
import { fleeing } from './flight.js';   // MD-53
import { parryOf } from './offturn.js';   // MD-181, MD-182
import { kindAt } from '../map/grid.js';
import { planOf } from './orders.js';   // MD-59
import { spellTargets, turnWhy, diceAt, auraWith } from './spells.js';
import { castTemplate, laySweep, castAt } from './castrun.js';
import { useArea, areaSpell } from './breath.js';
import { spendSpell, asAttack, holdOn, mendFoe, swingBlade, throwShield, favour, letGo } from './foecast.js';
import { isMonsterKey, tidOf, isOut } from './encounter.js';
import { reactorsFor } from './pd-game.js';
import { provokes } from '../map/oa.js';
import { noted, lineText, logNamer } from './events.js';
import { note as noteMotion, awaitDice, landed } from '../map/motion.js';
import { shotOf, lookOfSpell } from '../map/shots.js';
import { waitK } from '../map/walk.js';
import {
  held, meOf, hpFractions, shrugs, kindOf, baseName, acOfKey, sneaked, sneakTurn, throwing, d20, coverFor, riderCard, slams, hitEvent, missEvent,
  afters, dmLine, rollDice, downing, landHit, entryOf, healUses, healRoll, hpNow, healNow, rampageOf, shieldFor, doPower, raiseShield
} from './botbits.js';

/** The turn ends here, or waits for somebody. */
export const STOP = Symbol('stop');

function moveStep(cx, s, i) {
  const { t, key, forced, all, isDM, say, steps, name, hold } = cx;
  const use = cx.g.use && cx.g.use[key], L = all || steps, dis = (L.includes(s) ? L.slice(0, L.indexOf(s)) : L).some(x => x.t === 'disengage') || !!(use && use.tid === tidOf(cx.g) && use.dis), hit = provokes(cx.pos, s.path, reactorsFor(cx.g, key), { disengaged: dis });
  t.submit('g/move', { key, from: { x: cx.pos.x, y: cx.pos.y }, path: s.path }); if (isDM) say(`${name(key)} moves ${s.path.length} square${s.path.length === 1 ? '' : 's'}.`, false); const l = s.path[s.path.length - 1]; cx.pos = endOf(cx.g.map, cx.pos, l, others(cx.g, key));
  { const now = t.view().game; if (!forced && catchesDue(now).some(x => x.key === key)) { hold(i, hit.length > 0); Object.assign(held.get(key), { rest: null, all: null }); return STOP; } }   // MD-209: stopped by webs: the save first, then it thinks again with the feet it has left
  if (hit.length && i < steps.length - 1) { hold(i, true); return STOP; }   // the rest of the turn waits for the answer (tickBots picks it up)
}

function handsStep(cx, s) {   // PD-365: drop what is in the way (free), draw the next weapon (the turn's one free interaction)
  const { t, key, pd, say, name } = cx;
  const dr = [], names = s.names || {}; let drew = false;
  for (const [n, id] of (s.drop || []).entries()) if (doHand(t, key, 'drop', id, pd, true).ok) dr.push(names.drop && names.drop[n] || 'weapon');
  if (s.draw) drew = doHand(t, key, 'draw', s.draw, pd, true).ok;
  if (dr.length || drew) say(`${name(key)} ${dr.length ? 'drops the ' + dr.join(' and the ') : ''}${dr.length && drew ? ' and ' : ''}${drew ? 'draws ' + (/^[aeiou]/i.test(names.draw || '') ? 'an ' : 'a ') + (names.draw || 'weapon') : ''}.`, false);
  cx.me = meOf(cx.g, key, pd);
}

function liftStep(cx, s) {   // MD-53: one weapon is put away (the turn's free change), the rest is dropped
  const { t, key, pd, say, name } = cx;
  for (let i = 0; i < 3 && !handsFor(t.view().game, key, pd).now; i++) { const w = (pd.handsOf(key.slice(2)) || []).find(x => x.state === 'held' && x.kind === 'weapon'); if (!w) break; const u = ((t.view().game.enc || {}).acts || {})[key] || {}, act = u.free ? 'drop' : 'stow'; if (!doHand(t, key, act, w.id, pd, true).ok) break; say(`${name(key)} ${act === 'drop' ? 'drops' : 'puts away'} the ${String(w.name).toLowerCase()}.`, false); }
  if (handsFor(t.view().game, key, pd).now) t.submit('g/carry', { key: s.target, by: key });
}

function recklessStep(cx, s) {
  const { t, key } = cx;
  if (t.submit('g/stance', { key, act: 'reckless' })) cx.g = t.view().game;   // MD-189
}

function outStep(cx, s) {
  const { t, key } = cx;
  if (!t.submit('g/out', { key })) t.submit('g/endturn', {});
}

function dodgeStep(cx, s) {
  const { t, key, pd } = cx;
  if (s.pay && !(pd.usePower(key.slice(2), s.pay, 1) || {}).ok) return; t.submit('g/stance', { key, act: 'dodge', ...(s.bonus ? { bonus: true } : {}) });
}

function dashStep(cx, s) {
  const { t, key, pd, say, name } = cx;
  { if (!Object.hasOwn(rulesetOfTable(cx.g).turn.MOVES, s.t)) return; if (s.pay && !(pd.usePower(key.slice(2), s.pay, 1) || {}).ok) return; if (!t.submit('g/act', { key, act: s.t, ...(s.bonus ? { bonus: true } : {}) }) && s.bonus) return; } say(`${name(key)} ${rulesetOfTable(cx.g).turn.MOVES[s.t].told}.`, false);
}

function doorStep(cx, s) {
  const { t, key } = cx;
  t.submit('g/dreq', { key, act: 'open', x: s.x, y: s.y });   // MD-146: the DM's device opens it on the real map
}

/** MD-294: a monster goes on where the party does not look; the DM's device alone knows where. It is out of sight then and its turn over, or it comes out into the light again. */
function darkStep(cx, s) {
  const { t, key, real } = cx; if (s.lit) { const p = t.view().game.pos[key]; if (p && (t.submit('g/move', { key, from: { x: p.x, y: p.y }, path: [{ x: s.x, y: s.y }], forced: true, ft: s.ft }) || t.submit('g/place', { ...p, key, x: s.x, y: s.y, fog: true }))) cx.pos = { ...t.view().game.pos[key] }; return; }   // at somebody's side on a square nobody looked at: it is noticed now
  if (real && real.hide) real.hide(key, s); t.submit('g/endturn', {}); return STOP;
}
function onStep(cx, s, i) {   // the door is open now, or there is more to be seen (`look`): the rest of the turn is thought through again
  const { t, key, pd, steps } = cx;
  const at = t.view().game, use = (at.use || {})[key], went = use && use.tid === tidOf(at) ? use.ft || 0 : 0; if (!at.map || (!s.look && kindAt(at.map, s.x, s.y) !== 'O') || isOut(at, key) || !at.pos[key]) return;
  const base = meOf(at, key, pd); steps.splice(i + 1, steps.length, ...plan(at, { ...base, speed: Math.max(0, base.speed - went) }, { ...planOf(at, key), hp: hpFractions(at, pd), immune: (k, type) => shrugs.has(kindOf(k) + '|' + type), real: cx.real && cx.real.map() }));
}

function* attackStep(cx, s, i) {
  const { t, key, pd, rng, forced, acted, say0, reaction, mat, own, before, onBack, legend, isDM, say, steps, name } = cx;
  if (!forced && !s.made && !s.off && (swallowsOf(cx.g, key) || {}).sweep && (((t.view().game.use || {})[key] || {}).tid === tidOf(cx.g) ? t.view().game.use[key].ft || 0 : 0) + 5 <= (pd.monsterInfo(baseName(key.slice(2))) || {}).speed && !acted() && laySweep(t, key, rng)) return;   // MD-187: the last step is into them
  if (!reaction && key[0] === 'c' && pd.endPower && (((pd.bag.characters || []).find(c => c.id === key.slice(2)) || {}).active || {})['reckless-attack'] && t.submit('g/stance', { key, act: 'reckless' })) pd.endPower(key.slice(2), 'reckless-attack');   // MD-190: switched on on the sheet: the table takes it over, with what it costs
  if (!reaction && !s.off && !s.made && acted()) return;   // one action a turn, whichever button asks
  { const n = !reaction && (s.at || cx.me.attacks.find(a => a.key === s.attack) || {}).acts; if (n && !payActs(t.view().game, key, n)) return; }   // MD-141
  if (!reaction && cx.g.map && cx.g.pos[s.target]) { const no = whyNot(cx.g.map, cx.pos, cx.g.pos[s.target], s.at || cx.me.attacks.find(a => a.key === s.attack) || cx.me.attacks[0], true, distOf(cx.g)); if (no) { say0(`${name(key)} cannot attack ${name(s.target)}: ${no}.`, true); return; } }   // the plan was made before the move: check again from where the attacker really stands
  { const no = gripWhy(t.view().game, key, s.target, s.at || cx.me.attacks.find(a => a.key === s.attack) || cx.me.attacks[0]); if (no) { say0(`${name(key)} cannot attack ${name(s.target)} with that: ${no}.`, true); return; } }   // P26-1
  if (s.at && s.at.cast && !spendSpell(t.view().game, key, s.at.cast, pd)) return;   // MD-167
  const at = s.at || cx.me.attacks.find(a => a.key === s.attack) || cx.me.attacks[0], ac = acOfKey(cx.g, s.target, pd);
  const R = rulesetOfTable(cx.g).check;
  const ham = (!reaction || s.ready) && cx.g.pos[s.target] ? hampered(cx.pos, cx.g.pos[s.target], at, R.crowds ? foesOf(cx.g, key).map(k => cx.g.pos[k]) : [], distOf(cx.g)) : '';   // long range, or shooting with a foe at your side (PD-370)
  const edge = edges({ ...cx.g, pos: { ...cx.g.pos, [key]: { ...cx.g.pos[key], ...cx.pos } } }, key, s.target, ham.replace('next to you', 'too close')), live = t.view().game, mv = (live.use || {})[key], tac = tacticsFor({ ...live, pos: { ...live.pos, [key]: { ...cx.g.pos[key], ...cx.pos } } }, key, s.target, at, cx.me.tactics, !reaction && mv && mv.tid === tidOf(live) ? mv.run : null, k => !helpless(live, k)), adv = edge.adv.push(...tac.adv) > 0, dis = edge.dis.length > 0, why = [...edge.adv, ...edge.dis].join(', '), sly = !!at.sneak && R.sneaks({ adv, dis, pal: palBeside({ ...live, pos: { ...live.pos, [key]: { ...cx.g.pos[key], ...cx.pos } } }, key, s.target, k => !helpless(live, k)), used: sneaked.get(key) === sneakTurn(t, live) });   // Dodge, Help, Hide (PD-413)
  // MD-16: the dice are thrown before anything is spent, so that a throw taken back leaves the turn as it was
  let pre = null, hitAsk = null; const swing = { ...(R.twice && (adv || dis) ? { adv, dis, why } : {}), ...(at.paid ? { paid: true } : {}) }, T = rulesetOfTable(cx.g).turn, less = (reaction ? 0 : T.strikePenalty((((cx.g.enc || {}).acts || {})[key] || {}).strikes, at.agile)) + R.edgeBonus(adv, dis) - tollOn(cx.g, key, 'hit', at.ranged ? 'far' : '') + auraPlus(cx.g, key), cid = key.slice(2), aim = own && key[0] === 'c' && at.damageKey && pd.diceFor && throwsOwn(t, cx.g, key) ? pd.diceFor(cid, at.key, swing) : null;
  function* thrown(ask, run) { const tag = key + '|' + tidOf(cx.g); throwing.add(tag); try { const v = ownRoll(t, ask, run); return v && typeof v.then === 'function' ? yield v : v; } finally { throwing.delete(tag); cx.g = t.view().game; } }
  if (aim) {
    pre = yield* thrown(hitAsk = { key, title: `${name(key)} attacks ${name(s.target)}`, sub: `${at.label}, ${aim.mod + less < 0 ? '' : '+'}${aim.mod + less} to hit`, dice: aim.dice, add: less, back: !reaction, anyTurn: reaction, alive: now => reaction || (s.made ? ((((now.enc || {}).acts || {})[key] || {}).more > 0) : !((((now.enc || {}).acts || {})[key] || {})[s.off ? 'bonus' : 'action'])) },
      () => { if (before) before(); return pd.rollAttack(cid, at.key, swing); });
    if (pre === null) { if (onBack) onBack(); return STOP; }
  } else if (before) before();
  const made = [...(s.made || []), at.key], next = reaction || s.off ? { n: 0 } : rulesetOfTable(cx.g).turn.blows(cx.me, made);   // MD-86: Multiattack, Extra Attack
  if (next.n && !own && !s.gulp) steps.splice(i + 1, 0, { t: 'more', target: s.target, attack: at.key, made });
  if (s.made) t.submit('g/eact', { key, act: 'action', next: true, atk: at.key, more: next.n });
  else if (!reaction) t.submit('g/eact', s.off ? { key, act: 'bonus' } : { key, act: 'action', ...(s.attack ? { atk: s.attack } : {}), ...(next.n ? { atk: at.key, more: next.n } : {}), ...((cx.me.attacks.find(a => a.key === s.attack) || {}).slot ? { leveled: true } : {}), ...(at.acts ? { acts: at.acts } : {}) });   // an opportunity attack costs the reaction, not the action
  if (!reaction && !own && !s.off && !at.acts && T.strikesOn(((t.view().game.enc || {}).acts || {})[key])) steps.splice(i + 1, 0, { t: 'again', target: s.target, attack: at.key });   // MD-114: another Strike for another action
  const toss = () => { if (key[0] === 'c' && at.thrown && !at.ranged && cx.g.pos[s.target] && gap(cx.pos, cx.g.pos[s.target], distOf(cx.g)) > (at.reach || 5) && /^atk:/.test(at.key)) { const r = doHand(t, key, 'drop', at.key.slice(4), pd, true); if (r.ok) say(`${name(key)}'s ${String(at.label || 'weapon').replace(/ attack.*$/i, '').toLowerCase()} is thrown and lies where it fell.`, { k: 'guard', a: key, w: `throws the ${String(at.label || 'weapon').replace(/ attack.*$/i, '').toLowerCase()}` }); } };   // PD-365: a thrown weapon leaves the hand
  let total, nat20 = false, nat1 = false, dmg, two = '';
  const real = !pre && mat && waitK(cx.g) === 1 && !reaction && key[0] === 'c' && at.damageKey && pd.throwAttack;
  function* roll(k, o) { if (!real) return pd.rollAttack(key.slice(2), k, o); const tid = tidOf(cx.g), tag = key + '|' + tid; throwing.add(tag); try { return yield pd.throwAttack(key.slice(2), k, o); } finally { throwing.delete(tag); cx.g = t.view().game; } }
  if (usesUp(cx.g, key, s.target)) t.submit('g/struck', { key, target: s.target });
  const far = !!(at.ranged || at.spell || (cx.g.pos[s.target] && gap(cx.pos, cx.g.pos[s.target], distOf(cx.g)) > (at.reach || 5)));
  const strike = miss => { t.submit('g/strike', { key, target: s.target, ...(far ? { far: true } : {}), ...(miss ? { miss: true } : {}), ...(cx.g.pos[s.target] ? shotOf(at, gap(cx.pos, cx.g.pos[s.target], distOf(cx.g))) : {}) }); noteMotion(t, t.view().game); };   // PD-455: every device shows the blow
  const thrownAt = Date.now(), dice = miss => { cx.diced = Date.now() - thrownAt > 1000; landed(key, miss); };   // dice that landed at once (the mat could not be seen) were not the action
  cx.diced = false; if (real) { awaitDice(key); strike(); }   // the token shakes as long as the dice do
  if (key[0] === 'c' && at.damageKey) { const tid = tidOf(cx.g), r = pre || (yield* roll(at.key, swing)); if (real && tidOf(cx.g) !== tid) { dice(); return STOP; } total = r && r.ok ? r.total : d20(rng) + (at.bonus || 0); nat20 = R.crits && r && r.nat20; nat1 = r && r.nat1; }
  else { const { n, r1, r2 } = R.attackDie(adv, dis, () => d20(rng)); if (adv !== dis && R.twice) two = `; d20: ${r1} and ${r2}`; total = n + (at.bonus || 0); ({ nat20, nat1 } = R.natural(n)); }
  const sd = spellDie(t.view().game, key, rng); total += sd + less;   // MD-50: Bless and Bane on whoever has no sheet
  const cov = coverFor(cx.g, key, cx.pos, s.target); if (!nat20 && !nat1) total += boost(t, key, ac + cov.ac - total, rng);   // MD-28: an inspiration die, where it can still make it a hit
  let hit = R.hits(total, ac + cov.ac, nat20, nat1), parried = false, warded = false;
  if (hit && !far) { const p = parryOf(t.view().game, s.target, key); if (p && !R.hits(total, ac + cov.ac + p, nat20, nat1) && t.submit('g/parry', { key: s.target, by: key })) { hit = false; parried = true; } }   // MD-181
  if (hit && !R.hits(total, ac + cov.ac + BOONS.shield.ac, nat20, nat1) && throwShield(t, s.target, pd)) { hit = false; warded = true; }   // MD-217
  nat20 = hit && R.critHit(total, ac + cov.ac, nat20);
  if (hit && cx.g.pos[s.target] && R.closeCrit(gap(cx.pos, cx.g.pos[s.target], distOf(cx.g)), s.target[0] === 'c' && cx.g.dying && cx.g.dying[s.target], () => condsIn(cx.g, s.target))) nat20 = true;   // a hit from next to somebody helpless is a critical hit (SRD)
  const arm = at.label && at.key !== 'improv' ? ` with ${String(at.label).replace(/\s*\(.*\)$/, '').replace(/( spell)? attack$/i, '').slice(0, 24)}${s.off && !cx.me.rampage && !at.spell && at.key !== 'atk:unarmed' ? ' (off hand)' : ''}` : s.off && !cx.me.rampage ? ' (off hand)' : '', how = (parried ? ' (parried)' : warded ? ' (Shield)' : '') + (s.ready ? ' (readied)' : legend ? ' (legendary action)' : reaction ? ' (opportunity attack)' : '') + (adv || dis ? ` (${edgeText(edge, R)}${two})` : '') + (sd ? ` (${sd < 0 ? `Bane −${-sd}` : `Bless +${sd}`})` : auraPlus(cx.g, key) ? ' (Bless +1)' : ''), behind = cov.ac ? `, which has ${cov.by}` : '';
  const x = { kind: 'attack', key, target: s.target, total, hit, crit: !!nat20, n: 0, arm, how, behind, detail: '', rider: riderOf(at.label) || '', oa: reaction && !s.ready && !legend, far, dice: String(at.flat ? '' : at.dmg || '').replace(/\s/g, '') };
  const after = () => {   // Pounce and Trampling Charge; venom, a bite that knocks over: the save is on the table, the rest is told (PD-420)
    if (tac.charge && tac.charge.dc && !isOut(t.view().game, s.target)) riderCard(t, cx.g, key, s.target, { label: tac.charge.name, save: { ability: 'str', dc: tac.charge.dc }, rider: `DC ${tac.charge.dc} Strength save or be knocked prone.` }, say, pd);
    { const now = t.view().game, S = swallowsOf(now, key); if (isBite(S, at) && !S.save && !(S.alone && (s.made || reaction)) && canSwallow(now, key, s.target) && t.submit('g/swallow', { key, target: s.target })) return true;
      if (S && S.twice && !reaction) { const tag = sneakTurn(t, now) + s.target; if (slams.get(key) === tag && canSwallow(now, key, s.target)) t.submit('g/swallow', { key, target: s.target }); slams.set(key, tag); } }   // MD-186
    if (!(at.rider || at.save) || isOut(t.view().game, s.target)) return false; riderCard(t, cx.g, key, s.target, at, say, pd); return true; };
  // under the mat, the line the log will have; a miss the DM may still change is not told
  sayRoll(hitAsk, total, hit ? lineText({ ...hitEvent(x), n: undefined }, logNamer(cx.g)) : resultOn(t.view().game, key, isDM) ? `Rolled ${total} to hit, and the DM has the last word` : lineText(missEvent(x), logNamer(cx.g)).replace(/, a miss$/, ''));
  const ask = () => { if (!resultOn(t.view().game, key, isDM) || !t.submit('g/res', x)) return false; const mine = (t.view().game.res || []).filter(y => y.a === t.view().me && y.key === key).pop(); if (isDM && mine) afters.set(mine.id, after); toss(); return true; };   // PD-425: the DM has the last word on what came of it
  if (!real) strike(!hit && !resultOn(t.view().game, key, isDM));
  if (!hit) { if (real) dice(!resultOn(t.view().game, key, isDM)); if (ask()) return; noted(t, isDM ? dmLine(cx.g, x, pd) : '', () => say(resText(x, name), missEvent(x))); toss(); return; }   // the AC stays the DM's (run 8)
  let dmgAsk = null, thrownDmg = 0;
  if (at.flat) dmg = at.flat;   // an unarmed strike: 1 + Strength, no dice (run 16, 027)
  else if (key[0] === 'c' && at.damageKey) { const tid = tidOf(cx.g), more0 = { ...(isMonsterKey(key) || !/^dmg:/.test(at.damageKey) ? {} : { offhand: !!s.off }), ...(nat20 ? { crit: true } : {}) };   // P22-1: the sheet knows of a natural 20, not of a paralyzed target
    const dd = pre ? pd.diceFor(cid, at.damageKey, more0) : null;
    const r = dd ? yield* thrown(dmgAsk = { key, title: `${name(key)} attacks ${name(s.target)}`, sub: `${at.label}, ${dd.words} damage`, line: `${total} to hit: ${nat20 ? 'a critical hit' : 'a hit'}. Now throw ${dd.words}.`, dice: dd.dice, back: false, anyTurn: reaction }, () => pd.rollAttack(cid, at.damageKey, more0)) : yield* roll(at.damageKey, more0);
    if (dd && (r === null || (!reaction && tidOf(cx.g) !== tid))) return STOP;
    if (real && tidOf(cx.g) !== tid) { dice(); return STOP; } thrownDmg = dmg = r && r.ok ? r.total : at.dmg ? rollDice(nat20 ? R.critDice(at.dmg) : at.dmg, rng) : 1; } else dmg = rollDice(nat20 ? R.critDice(at.dmg) : at.dmg, rng);
  const tt = s.target, res = pd.damageFor && at.type && !isAlly(tt) ? pd.damageFor(isMonsterKey(tt) ? { monster: baseName(tt.slice(2)) } : soakOf(t.view().game, tt), dmg, at.type, at.how) : null;   // resistance, immunity, vulnerability (PD-368)
  const typed = res && res.why ? (res.why === 'immune' ? ` (immune to ${at.type})` : ` (${res.why === 'weak to it' ? `weak to ${at.type}: ${res.applied - dmg} more than ${dmg}` : res.why === 'resistant' && res.applied !== Math.floor(dmg / 2) ? `resistant to ${at.type}: ${dmg - res.applied} less than ${dmg}` : `${res.why} to ${at.type}: ${res.why === 'resistant' ? 'half' : 'double'} of ${dmg}`})`) : ''; if (res) dmg = res.applied; if (res && res.why === 'immune') shrugs.add(kindOf(tt) + '|' + at.type);
  if (sly) sneaked.set(key, sneakTurn(t, t.view().game));   // MD-152: once a turn, where the rules say so
  let extra = 0; const more = [...(at.plus || []), ...tac.plus, ...spellPlus(t.view().game, key, s.target, at), ...(sly ? [{ damage: at.sneak, type: at.type, why: 'Sneak Attack' }] : [])].map(p => { let n = rollDice(nat20 ? R.critDice(p.damage) : p.damage, rng); const r = pd.damageFor && !isAlly(tt) ? pd.damageFor(isMonsterKey(tt) ? { monster: baseName(tt.slice(2)) } : soakOf(t.view().game, tt), n, p.type, {}) : null; if (r) n = r.applied; dmg += n; extra += n; return ` plus ${n} ${p.type}${p.why ? ` (${p.why})` : ''}${r && r.why ? ` (${r.why})` : ''}`; }).join(''), base = dmg;   // a dragon's bite burns too (PD-420)
  if (real) dice();
  Object.assign(x, { crit: !!nat20, n: dmg, detail: more ? `${base - extra}${typed}${more}, ${base} in all` : `${dmg}${typed}`, ...(cuts(tt, [at.type, ...(at.plus || []).map(p => p.type)]) ? { cut: true } : {}), ...marks(cx.g, tt, [at.type, ...(at.plus || []).map(p => p.type), ...tac.plus.map(p => p.type)], { crit: !!nat20, close: !at.ranged && !at.spell && !!cx.g.pos[tt] && gap(cx.pos, cx.g.pos[tt], distOf(cx.g)) <= 5 }) });
  sayRoll(dmgAsk, thrownDmg, lineText(hitEvent(x), logNamer(cx.g)));
  if (cx.me.rampage && !reaction && !at.ranged && !isOut(t.view().game, s.target)) { const tag = sneakTurn(t, t.view().game), was = downing.get(key); downing.set(key, { tag, on: [...(was && was.tag === tag ? was.on : []), s.target] }); }   // MD-189
  if (!ask()) landHit(t, cx.g, x, pd, isDM, say, { toss, after });
}

function pullStep(cx, s) {   // MD-194: a friend out of a cube, and the acid for it
  const { t, key, pd, rng, acted } = cx;
  const P = (swallowsOf(cx.g, (cx.g.pos[s.target] || {}).in) || {}).pull; if (!P || acted()) return; const { total, d20: die } = rollCheck(pd.bag, key, 'strength', rng);
  if (botCheck(t, { op: 'g/pull', base: { key, on: s.target }, key, r: { total, d20: die, skill: 'strength' } }, rng)) castAt(t, { by: key, spell: 'Acid', dmg: P.dmg, type: 'acid' }, [key], rollDice(P.dmg, rng));
}

function healStep(cx, s) {   // Cure Wounds from a real slot when the sheet has slots, else a stand-in (three a fight)
  const { t, key, pd, rng, isDM, say, name } = cx;
  t.submit('g/eact', { key, act: 'action' });
  let level = 1, how = ''; const sheet = ((pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), cls = ((entryOf(cx.g, key) || [0, {}])[1].card || {}).cls;
  if (cx.me.heal && cx.me.heal.kind === 'slot' && pd.castHeal) { const r = pd.castHeal(key.slice(2)); if (r && r.ok) { level = r.level; how = ` (Cure Wounds, level ${r.level} slot)`; } else { say(`${name(key)} is out of spell slots.`); return; } }
  else healUses[key] = (healUses[key] || 0) + 1;
  const cure = healRoll(sheet, cls, 8, level, rng), amt = cure.n;
  const th = hpNow(cx.g, s.target, pd, t.view().me, isDM), miss = th ? Math.max(0, th.max - th.cur) : amt, got = Math.min(amt, miss);   // say what was really restored, not the roll (run-5: "heals for 3" on a 1 HP wound)
  healNow(t, cx.g, key, s.target, amt, pd, `${name(key)} heals ${name(s.target)}`, `${got < amt ? ` for ${got} (rolled ${amt}; ${cure.how})` : ` for ${amt} (${cure.how})`}${how}`, say, isDM);
}

function wordStep(cx, s) {   // Healing Word: a bonus action, 60 ft
  const { t, key, pd, rng, isDM, say, name } = cx;
  if (!(pd.castWord)) return;
  const r = pd.castWord(key.slice(2)); if (!(r && r.ok)) return;
  t.submit('g/eact', { key, act: 'bonus' });
  const w = healRoll(((pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), ((entryOf(cx.g, key) || [0, {}])[1].card || {}).cls, 4, r.level, rng), amt = w.n;
  healNow(t, cx.g, key, s.target, amt, pd, `${name(key)} speaks Healing Word to ${name(s.target)}`, ` for ${amt} (${w.how})`, say, isDM);
}

function massStep(cx, s) {   // MD-203: Mass Healing Word: one roll, for everybody
  const { t, key, pd, rng, isDM, say, name } = cx;
  const now = t.view().game, on = s.on.filter(k => now.pos[k]); if (!on.length || turnWhy(((now.enc || {}).acts || {})[key], s.spell)) return;
  const r = pd.castNow(key.slice(2), s.spell.id); if (!r || !r.ok) return;
  t.submit('g/cast', { key, name: s.spell.name, time: 'bonus', level: r.level }); const n = rollDice(diceAt(s.spell.dice, s.spell, r.level), rng);
  for (const k of on) { const g1 = t.view().game, th = hpNow(g1, k, pd, t.view().me, isDM), got = th ? Math.min(n, Math.max(0, th.max - th.cur)) : n; if (got) healNow(t, g1, key, k, n, pd, `${name(key)} heals ${name(k)}`, ` for ${got} (${s.spell.name})`, say, isDM); }
}

function wardStep(cx, s) {   // MD-203: Shield of Faith, Divine Favor, Hunter's Mark; a mark whose owner has fallen moves on without a slot
  const { t, key, pd } = cx;
  const now = t.view().game; if (!now.pos[s.on] || isOut(now, s.on) || isOut(now, key)) return;
  if (isMonsterKey(key)) { if (!turnWhy(((now.enc || {}).acts || {})[key], s.spell)) favour(t, key, s.spell, [s.on], pd); return; }   // MD-231
  if (s.spell.free) { if ((((now.enc || {}).acts || {})[key] || {}).bonus || !t.submit('g/eact', { key, act: 'bonus' })) return; }
  else { if (turnWhy(((now.enc || {}).acts || {})[key], s.spell)) return; const r = pd.castNow(key.slice(2), s.spell.id); if (!r || !r.ok) return; t.submit('g/cast', { key, name: s.spell.name, time: 'bonus', level: r.level }); }
  t.submit('g/boon', { key, name: s.boon, on: [s.on] });
}

function giveStep(cx, s) {   // a healing potion handed to an ally
  const { t, key, pd, rng, isDM, say, name } = cx;
  if (!(pd.giveAwayPotion)) return;
  const gave = pd.giveAwayPotion(key.slice(2)) || {}; if (!gave.ok) return;
  t.submit('g/eact', { key, act: 'action' });
  healNow(t, cx.g, key, s.target, rollDice(gave.dice || '2d4+2', rng), pd, `${name(key)} gives ${name(s.target)} a healing potion`, '', say, isDM);
}

function moreStep(cx, s, i) {   // MD-86: the next attack of the same action: the same foe with the same weapon, or whoever and whatever it can be; a step or two when nobody is left in reach
  const { t, key, pd, steps } = cx;
  const now = t.view().game, all1 = meOf(now, key, pd), { n, keys } = rulesetOfTable(cx.g).turn.blows(all1, s.made); if (!n || isOut(now, key)) return; cx.g = now;   // who fell to the last blow strikes nobody who leaves
  const attack = keys.includes(s.attack) ? s.attack : undefined, can = p => !p.why && p.attack && !(p.foes.find(f => f.k === p.target) || {}).down, p = [{ attack, target: s.target }, { target: s.target }, { attack }, {}].map(w => pickAttack(now, key, pd, { ...w, only: keys })).find(can);
  if (p) { steps.splice(i + 1, 0, { t: 'attack', target: p.target, attack: p.attack.key, made: s.made }); return; }
  const use = (now.use || {})[key], went = use && use.tid === tidOf(now) ? use.ft || 0 : 0, feet = Math.max(0, all1.speed - went); if (!feet || fleeing(now, key)) return;
  const go = plan(now, { ...all1, attacks: all1.attacks.filter(a => keys.includes(a.key)), speed: feet, powers: [], hands: [], heal: null, word: null, potion: false, boon: null, wards: null, mass: null, harm: null, hinder: null, beast: null, twin: false, reckless: false, rampage: '', casts: null, blade: null }, { ...planOf(now, key), hp: hpFractions(now, pd), retreat: false }), hitAt = go.findIndex(x => x.t === 'attack');
  if (hitAt > 0 && go.slice(0, hitAt).every(x => x.t === 'move')) steps.splice(i + 1, 0, ...go.slice(0, hitAt), { ...go[hitAt], made: s.made });
}

function rampageStep(cx, s, i) {   // MD-189: a blow of this turn dropped somebody: half its speed and a bite, for the bonus action
  const { t, key, pd, say, steps, name } = cx;
  const go = rampageOf(t, key, pd); if (!go) return; cx.g = t.view().game;
  say(`${name(key)} goes on a rampage.`, { k: 'guard', a: key, w: 'goes on a rampage' }); steps.splice(i + 1, 0, ...go);
}

function againStep(cx, s, i) {   // MD-114: the same foe with the same weapon, or whoever is in reach
  const { t, key, pd, steps } = cx;
  const now = t.view().game; if (isOut(now, key)) return; cx.g = now; if (((now.enc.acts || {})[key] || {}).strikes > 1 && shieldFor(now, key, pd)) return; const can = p => !p.why && p.attack && !(p.foes.find(f => f.k === p.target) || {}).down, p = [{ attack: s.attack, target: s.target }, { target: s.target }, { attack: s.attack }, {}].map(w => pickAttack(now, key, pd, w)).find(can);
  if (p) steps.splice(i + 1, 0, { t: 'attack', target: p.target, attack: p.attack.key });
}

function secondStep(cx, s, i) {   // MD-50: a second light weapon, a monk's fist
  const { t, key, pd, steps } = cx;
  const p = pickAttack(t.view().game, key, pd, {}, true); if (!p.why && p.attack && !((t.view().game.enc.acts || {})[key] || {}).bonus) steps.splice(i + 1, 0, { t: 'attack', target: p.target, attack: p.attack.key, off: true });
}

function boonStep(cx, s) {   // MD-50: Bless
  const { t, key, pd, acted } = cx;
  const now = t.view().game, on = s.on.filter(k => now.pos[k] && !isOut(now, k)); if (acted() || !on.length) return;
  const r = pd.castNow(key.slice(2), s.spell.id); if (!r || !r.ok) return;
  t.submit('g/cast', { key, name: s.spell.name, time: s.spell.time, level: r.level }); t.submit('g/boon', { key, name: s.spell.boon, on, ...auraWith(s.spell, r.level) });
}

function castStep(cx, s) {   // MD-141
  const { t, key, pd, rng, acted } = cx;
  const now = t.view().game, on = s.area ? null : spellTargets(now, key, s.spell).map(x => x.k).filter(k => s.on.includes(k)); if (acted() || (on && !on.length) || !payActs(now, key, s.acts)) return;
  const r = pd.castNow(key.slice(2), s.spell.id, s.at || undefined); if (!r || !r.ok) return;
  t.submit('g/cast', { key, name: s.spell.name, time: s.spell.time, level: r.level, acts: s.acts, ...(on && on.length === 1 && (s.spell.kind !== 'boon' || s.spell.save) ? { on: on[0] } : {}) });
  const d = { by: key, spell: s.spell.name, save: s.spell.save, dc: s.spell.dc, ...(s.dmg ? { dmg: s.dmg, type: s.spell.type, half: !!s.spell.half } : {}), ...(s.spell.leaves ? { leaves: s.spell.leaves } : {}), ...((s.area || s.spell.save) && s.spell.boon ? { boon: s.spell.boon } : {}), ...(s.area && s.spell.push ? { push: s.spell.push } : {}), ...lookOfSpell(s.spell) };
  if (s.spell.kind === 'boon' && !s.spell.save) t.submit('g/boon', { key, name: s.spell.boon, on }); else if (on) castAt(t, d, on, s.dmg ? rollDice(s.dmg, rng) : undefined); else castTemplate(t, { ...s.area, ...d }, rng);
}

function bladeStep(cx, s, i) {   // MD-196
  const { t, key, pd, steps } = cx;
  const now = t.view().game, at = !isOut(now, key) && !(((now.enc || {}).acts || {})[key] || {}).bonus && swingBlade(t, key, s.aim, pd); if (at) steps.splice(i + 1, 0, { t: 'attack', target: s.aim.target, at, off: true });
}

function foecastStep(cx, s, i) {   // MD-167
  const { t, key, pd, rng, acted, steps } = cx;
  const now = t.view().game, c = s.spell, on = s.area ? [] : s.on.filter(k => now.pos[k] && !isOut(now, k)); if (acted() || (!s.area && !on.length)) return;
  if (c.kind === 'attack') { steps.splice(i + 1, 0, { t: 'attack', target: on[0], at: asAttack(c) }); return; }
  if (c.kind === 'boon') { favour(t, key, c, on, pd); return; }   // MD-231
  if (c.conc) letGo(t, key, pd);
  if (!spendSpell(now, key, c, pd) || !t.submit('g/cast', { key, name: c.name, time: 'action', level: c.at, innate: true, ...(on.length ? { on: on[0] } : {}) })) return;
  if (c.kind === 'heal') { mendFoe(t, key, on[0], rollDice(c.dmg, rng), pd); return; }   // MD-196
  const d = { by: key, spell: c.name, ...(c.save ? { save: c.save, dc: c.dc } : {}), ...(c.dmg ? { dmg: c.dmg, type: c.type, half: !!c.half } : {}), ...(c.cond ? { cond: c.cond, again: !!c.again } : {}), ...(s.area && c.push ? { push: c.push } : {}), ...(c.boon ? { boon: c.boon } : {}), ...lookOfSpell(c) };
  if (s.area) { castTemplate(t, { ...s.area, ...d }, rng); if (c.conc) holdOn(key, c, '', pd); } else { if (c.conc) holdOn(key, c, on[0], pd); castAt(t, d, on, c.dmg ? rollDice(c.dmg, rng) : undefined); }
}

function breathStep(cx, s) {   // MD-150
  const { t, key, pd, rng, acted } = cx;
  if (!acted() && useArea(t, key, s.spell, pd)) castTemplate(t, { ...s.area, ...areaSpell(key, s.spell) }, rng);
}

function flurryStep(cx, s, i) {   // MD-50: Flurry of Blows, two strikes with the fist
  const { t, key, pd, steps } = cx;
  const now = t.view().game, p = (pd.powersOf ? pd.powersOf(key.slice(2)) : []).find(x => x.kind === 'flurry'), a = pickAttack(now, key, pd, s.target ? { target: s.target } : {}, true); if (!p || a.why || !a.attack || powerWhy(now, key, p) || !(pd.usePower(key.slice(2), p.id, 1) || {}).ok) return;
  t.submit('g/power', { key, kind: 'flurry', name: p.name }); steps.splice(i + 1, 0, { t: 'attack', target: a.target, attack: a.attack.key, off: true }, { t: 'fist', target: a.target, attack: a.attack.key });
}

function fistStep(cx, s, i) {   // the second one: the same foe, or the next within reach
  const { t, key, steps } = cx;
  const now = t.view().game, near = foesOf(now, key).filter(k => gap(now.pos[key], now.pos[k], distOf(cx.g)) <= 5), on = near.includes(s.target) ? s.target : near[0]; if (on) steps.splice(i + 1, 0, { t: 'attack', target: on, attack: s.attack, off: true });
}

function powerStep(cx, s, i) {   // MD-28
  const { t, key, pd, rng, isDM, say, steps } = cx;
  const now = t.view().game, p = (pd.powersOf ? pd.powersOf(key.slice(2)) : []).find(x => x.id === s.power && (!s.kind || x.kind === s.kind)); if (!p || (p.kind === 'again' && !foesOf(now, key).length)) return;
  const hp = p.kind === 'touch' && hpNow(now, s.target, pd, t.view().me, isDM), lost = hp ? Math.max(1, hp.max - Math.max(0, hp.cur)) : p.left;
  if (doPower(t, now, key, p, { on: s.target || key, n: lost, acts: s.acts, pd, isDM, rng, say })) return;
  if (p.kind === 'again') {   // one more action: what is left of the turn is thought through again from here
    const at = t.view().game, use = (at.use || {})[key], went = use && use.tid === tidOf(at) ? use.ft || 0 : 0, base = meOf(at, key, pd);
    steps.splice(i + 1, steps.length, ...plan(at, { ...base, speed: Math.max(0, base.speed - went) }, { ...planOf(at, key), hp: hpFractions(at, pd), retreat: false, immune: (k, type) => shrugs.has(kindOf(k) + '|' + type), real: cx.real && cx.real.map() }));
  }
}

function endturnStep(cx, s) {
  const { t, key, pd } = cx;
  raiseShield(t, key, pd); t.submit('g/endturn', {});
}

/** Step type → what plays it. A type that is not here does nothing. */
export const STEPS = {
  move: moveStep, hands: handsStep, lift: liftStep, reckless: recklessStep, out: outStep, dodge: dodgeStep, dash: dashStep, disengage: dashStep,
  door: doorStep, on: onStep, dark: darkStep, attack: attackStep, pull: pullStep, heal: healStep, word: wordStep, mass: massStep, ward: wardStep, give: giveStep,
  more: moreStep, rampage: rampageStep, again: againStep, second: secondStep, boon: boonStep, cast: castStep, blade: bladeStep, foecast: foecastStep,
  breath: breathStep, flurry: flurryStep, fist: fistStep, power: powerStep, endturn: endturnStep,
};
