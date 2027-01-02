/* PD-347 R1, PD-460: what this person can do now, as parts for the home screen (home.js): stage chip, one line, buttons, questions, and what is behind More. A view over nowState (now.js). */
import { realFor } from '../map/mappane.js';   // MD-294
import { gi, giLabel } from '../art/icons.js';
import { folds } from './folds.js';
import { openBodies } from './bodies.js';
import { openFeats, lookSkill } from './feats.js';
import { searchDo, lookDo } from './encpane.js';
import { undoPoint } from './undo.js';
import { handsUp } from './pause.js';
import { attackNow, offHand, pickAttack } from './attack.js';
import { host } from './host.js';
import { stanceOf, mayReckless, helpless, offSheet, READY_TEXT, READY_MAX } from './stance.js';
import { rollEscape, escapeSkill, ownCheck, pickLock } from './exam.js';
import { ownRoll, after, deathMeans } from './ownroll.js';
import { handCheck } from './inspire.js';
import { capital } from './tries.js';
import { offerLamp, lightUp } from './lamppane.js';
import { callWhy } from './petrun.js';
import { handKey } from './hand.js';
import { lockBonus } from './locks.js';
import { aimSpell } from '../map/mappane.js';
import { castForm } from './spellpane.js';
import { regain, areasOf, useArea } from './breath.js';
import { powerForm, usePower, needsWhom } from './powerpane.js';
import { tryBox } from './triespane.js';
import { legalActions, likeliest } from './palette.js';
import { nowState, nameOf, plays } from './now.js';
import { handsPlan, doHand } from './hands.js';
import { activeKey, tidOf, reactionSpent } from './encounter.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { playTurn, rampageOf, paceOf, baseName, rollDice } from './botrun.js';
import { castAt, laySweep } from './castrun.js';
import { gripOf, swallowsOf } from './conds.js';
import { sleepersBy } from './boons.js';   // MD-206
import { sweepOf } from './gullet.js';   // MD-187
import { rollInitiative } from './encpane.js';
import { dmCall } from './allow.js';
import { askFirst, renderAllow, offWhy } from './allowpane.js';
import { startEncounter, endEncounter, lastRoundSnap, restoreSnap } from './snapctl.js';
import { openSheet, homeSheets, sheetId } from './sheets.js';
import { approach, openFoe } from './aim.js';
import { provokes } from '../map/oa.js';
import { warnedOf } from './pd-game.js';

import { decides } from './decide.js';   // PD-466
const mem = { rollingAt: 0, lastNext: 0, timer: null, handsOpen: false, ready: false, cast: null, pick: { tid: '' } };
const short = l => String(l || '').replace(/ (spell )?attack\b.*$/i, '');
const typeOf = a => a.spell ? (['heal', 'other'].includes(a.spell.kind) || (a.spell.kind === 'boon' && !a.spell.save) ? 'aid' : 'attack') : ['attack', 'offhand'].includes(a.id) ? 'attack' : a.loot || a.door || a.body || a.feat ? 'object' : a.tend || a.power || a.id === 'potion' ? 'aid' : a.id === 'stand' || a.id === 'out' || a.lift || a.lay ? '' : 'basic';   // PD-425
const STATE = { held: 'in hand', carried: 'carried (hands full)', dropped: 'dropped', stowed: 'put away' };
/** PD-365: the Weapons control on your own turn: what is in hand, and what each change costs. */
function handsBox({ t, g, act, $, say }) {
  const rows = handsPlan(g, act, host()); if (!rows.length) return null;
  const held = rows.filter(r => r.state === 'held').map(r => r.name);
  return $('details', Object.assign({ class: 'nowhands', 'data-hands': '', ...folds(v => { mem.handsOpen = v; }) }, mem.handsOpen ? { open: '' } : {}),
    $('summary', {}, `Weapons: ${held.length ? held.join(', ') : 'nothing in hand'}`),
    ...rows.map(r => $('div', { class: 'hrow', 'data-item': r.id }, $('b', {}, `${r.name}: ${STATE[r.state] || r.state}`),
      ...r.options.map(o => $('button', Object.assign({ class: 'small', title: o.why || '', onclick: () => { const res = doHand(t, act, o.act, r.id); if (!res.ok && say) say(res.why); t.emit('state'); } }, o.ok ? {} : { disabled: '' }), o.label)),
      ...r.options.filter(o => !o.ok && o.why).slice(0, 1).map(o => $('small', { class: 'muted' }, o.why)))));
}

/** PD-370: what the Attack button is about to do: the weapon, the target, and whether it can be done, with a choice of each. */
function attackBox({ t, g, act, $, off, ready }) {
  const p = pickAttack(g, act, host(), mem.pick, off); if (!p.attacks.length || !p.foes.length) return null;
  const hold = { onpointerdown: ev => { ev.target.dataset.hold = Date.now(); }, onblur: ev => { delete ev.target.dataset.hold; } };   // a redraw would shut the open list
  const choose = (what, label, list, cur) => list.length < 2 ? $('b', {}, list[0][1]) : $('select', { 'aria-label': label, ...hold, onchange: ev => { delete ev.target.dataset.hold; mem.pick = { ...mem.pick, [what]: ev.target.value }; t.emit('state'); const el = document.querySelector(`#tabledrawer [data-attack] select[aria-label="${label}"]`); if (el) el.focus({ preventScroll: true }); } }, ...list.map(([v, n]) => $('option', Object.assign({ value: v }, v === cur ? { selected: '' } : {}), n)));
  const a = p.attack, plus = (a.bonus || 0) + (ready ? 0 : p.less || 0), hit = `${plus >= 0 ? '+' : ''}${plus} to hit`, wall = p.cover && rulesetOfTable(g).check.coverAc(p.cover.ac);
  return $('div', { class: 'nowattack', 'data-attack': '' }, $('div', { class: 'arow' }, choose('attack', 'Attack with', p.attacks.map(x => [x.key, `${short(x.label)}${x.slot ? ` (level ${x.slot} slot)` : x.acts ? ` (${x.acts} actions)` : ''}`]), a.key), $('span', {}, 'on'), $('b', {}, nameOf(g, p.target))),
    $('small', { class: p.why ? 'warn' : 'muted' }, p.why || `${hit}${off ? ', bonus action' : ready ? ', reaction' : ''}${p.edge ? `, ${p.edge}` : ''}${wall ? `, target has ${p.cover.by} (+${wall} AC)` : ''}`));
}

/** PD-460: what a button points at may be in a sheet: open it, then bring it into view. */
function reveal(sel) {
  const el = document.querySelector(sel); if (!el) return;
  const s = el.closest('[data-sheet]'); if (s) openSheet(s.dataset.sheet);
  requestAnimationFrame(() => { const at = document.querySelector(sel); if (at) { at.scrollIntoView({ block: 'center' }); at.focus({ preventScroll: true }); } });
}

/** The attack someone readied: the trigger they named, and the button to make it when it comes, on anyone's turn. */
function readyBox({ t, g, key, $, note }) {
  const r = stanceOf(g, key).ready, p = pickAttack(g, key, host(), mem.pick);
  return $('div', Object.assign({ class: 'readybox', 'data-ready': key }, p.why ? { 'data-nonstop': '' } : {}), $('b', {}, `${nameOf(g, key)} is ready: attack when ${r.text}.`), attackBox({ t, g, act: key, $, ready: true }),
    $('div', { class: 'nowbtns' }, $('button', Object.assign({ class: p.why || r.hush ? '' : 'primary', title: p.why || 'Uses your reaction', onclick: () => attackNow(t, g, key, host(), note, mem.pick, false, true) }, p.why ? { disabled: '' } : {}), 'Strike'), (p.why && !decides(t)) || r.hush ? null : $('button', { onclick: () => t.submit('g/ready', { key, act: 'wait' }) }, 'Let it go')), p.why || r.hush || decides(t) ? null : $('small', { class: 'muted' }, 'The game waits up to 10 seconds for you.'));
}

/** A line under the strip for this person only, whatever they were doing. */
/** MD-19: the phone changes hands: a note for one and what they had open are not for the next. */
export function forgetNow() { mem.note = null; mem.cast = null; mem.handsOpen = false; }
export function stripNote(t, n) { mem.note = { n, sig: null, until: Date.now() + 6000 }; setTimeout(() => { try { t.emit('state'); } catch {} }, 6100); t.emit('state'); }
/** `opts`: {autoMon, offer, memberName, say}. Returns {stage, chip, mode, text, badge, act, mine, buttons, over, extras, hands, more, notes, asks, hand, corner}. */
export function nowParts({ table: t, g, me, isDM, $, opts = {} }) {
  const e = g.enc;
  if (e && e.phase === 'rolling') { if (!mem.rollingAt) { mem.rollingAt = Date.now(); clearTimeout(mem.timer); mem.timer = setTimeout(() => { try { t.emit('state'); } catch {} }, 2100); } } else mem.rollingAt = 0;
  const act = activeKey(g), pd0 = host(), mine = !g.halt && !!act && !helpless(g, act) && act[0] === 'c' && e.phase === 'combat' && !e.defeat && !(g.dying && g.dying[act]) && plays(g, act, me, { isDM, autoMon: opts.autoMon }) === 'me', says = rulesetOfTable(g).turn.SAYS, offs = mine && says.bonus ? offHand(g, act, pd0) : [];
  if (mem.pick.tid !== tidOf(g)) { mem.pick = { tid: tidOf(g) }; mem.ready = false; mem.cast = null; mem.power = null; if (sheetId() === 'more') homeSheets(); }   // a choice lasts for the turn
  const spot = () => JSON.stringify([tidOf(g), g.pos[act], mem.pick]);   // a refusal is about this place and this choice: it goes when either changes
  /* PD-462: the target is the foe tapped on the map; with none, the nearest in reach */
  const aim = opts.aim || null, tapped = aim && aim.peek && act && g.pos[aim.peek] && (aim.peek[0] === 'm') !== (act[0] === 'm') ? aim.peek : '';
  if (tapped) mem.pick = { ...mem.pick, target: tapped }; else delete mem.pick.target;
  const note = (n, own, ev) => { if (own) { mem.note = { n, sig: spot(), until: Date.now() + 6000 }; setTimeout(() => { try { t.emit('state'); } catch {} }, 6100); t.emit('state'); } else (opts.say || (() => {}))(n, false, ev); };   // a refusal is said right under the button (run 9: it was hidden behind the strip)
  const pal = mine ? legalActions(g, act, pd0, mem.pick).map(a => { const off = offWhy(g, typeOf(a), isDM); return off ? { ...a, ok: false, why: off } : a; }) : null;
  /* PD-425: a player's own action is told to the DM first, when the DM wants that; `go` gets the table as it is when the answer comes */
  const ask = (type, what, go) => askFirst(t, { type, key: act, text: `${nameOf(g, act)}: ${what}` }, go);
  const strike = off => { const p = pickAttack(g, act, pd0, mem.pick, off); if (p.why || act[0] !== 'c') return attackNow(t, g, act, pd0, note, mem.pick, off); const want = { ...mem.pick, attack: p.attack.key, target: p.target }; ask('attack', `attack ${nameOf(g, p.target)} with ${short(p.attack.label)}${off ? ' (off-hand)' : ''}`, g1 => attackNow(t, g1, act, pd0, note, want, off)); };
  const now = nowState(g, me, { dm: g.dm || t.view().host, palette: pal && likeliest(pal.filter(a => !a.spell)), offhand: offs.length ? offs[0].name : '', isDM, autoMon: opts.autoMon, offer: opts.offer, memberName: opts.memberName, rollingMs: mem.rollingAt ? Date.now() - mem.rollingAt : 0 });
  const run = {
    'open-enc': () => startEncounter(t, g),
    'resume': () => t.submit('g/pause', { on: false }),
    'end-enc': () => endEncounter(t, g),
    'monsters-leave': () => { for (const k of (g.enc.order || []).filter(k => k[0] === 'm' && !g.enc.down[k])) t.submit('g/down', { key: k, fled: true }); },
    'rewind-round': () => { const r = lastRoundSnap(t); if (r) undoPoint(t, 'rewind', `back to ${r.label}`); if (r) restoreSnap(t, g, r); else opts.say && opts.say('No round snapshot to rewind to.'); },
    'call-off': () => t.submit('g/enc', { calm: true }),
    'keep-exploring': () => t.submit('g/idle', {}),
    'offer-rest': () => reveal('#tabledrawer [data-key="restoffer"]'),
    'next-map': () => reveal('#tabledrawer select[aria-label="Next map"]'),
    'release-move': () => t.submit('g/qgo', {}),
    'unqueue': a => t.submit('g/unqueue', { id: a.qid }),
    'auto-init': () => t.submit('g/init', { rolls: rollInitiative(g) }),
    'attack': () => strike(false),
    'offhand': () => strike(true),
    'use-action': a => t.submit('g/eact', { key: act, act: 'action', ...(a.undo ? { undo: true } : { hand: true }) }),
    'use-bonus': a => t.submit('g/eact', { key: act, act: 'bonus', ...(a.undo ? { undo: true } : { hand: true }) }),
    'death-save': () => after(ownRoll(t, { key: act, title: `${nameOf(g, act)}: death save`, sub: '10 or more is a success', means: deathMeans(t.view().game, act), save: true, dice: [20], back: true }, rng => 1 + Math.floor(rng() * 20)), n => t.submit('g/dsave', { key: act, n })),
    'end-turn': () => t.submit('g/endturn', {hand: true}),
    'play-turn': () => playTurn(t, g, act, host(), { step: paceOf(g).step, real: realFor(t), say: opts.say || (() => {}) }),
    'tracker-next': () => { const pd = host(), n = Date.now(); if (n - mem.lastNext < 600) return; mem.lastNext = n; if (pd && typeof pd.nextTurn === 'function') pd.nextTurn(); },
  };
  /* PD-413: do one thing from the palette. Everything goes through the same ops as the other controls; the reducer still has the last word. */
  const tellAll = (text, ev) => t.submit('g/elog', { key: act, text, ...(ev !== undefined ? { ev } : {}) });
  const doIt = a => { mem.ready = a.id === 'ready' && !a.why; mem.cast = null; mem.power = null;   // Ready asks for its trigger first
    if (mem.ready) return openSheet('more');
    if (!a.spell || a.why) homeSheets();   // do the thing, then back to the map
    if (a.spell && a.why) return note(a.why, true);
    if (a.spell && a.spell.kind === 'attack') { mem.pick = { ...mem.pick, attack: a.spell.key }; homeSheets(); note(`${a.spell.name} is chosen: tap the target, then Attack.`, true); return; }
    if (a.spell) { mem.cast = { id: a.spell.id }; return openSheet('more'); }
    if (a.power && !a.why) { if (needsWhom(a.power)) { mem.power = { id: a.power.id }; return openSheet('more'); } return usePower({ t, key: act, p: a.power, pd: pd0, isDM, note, say: tellAll }); }
    if (a.id === 'attack' || a.id === 'offhand') return run[a.id]();
    if (a.why) return note(a.why, true);
    if (a.id === 'stand') { t.submit('g/stance', { key: act, act: 'stand' }); offSheet(pd0, act); } else ask(typeOf(a), a.label, () => act2(a));
    t.emit('state'); };
  const act2 = a => {
    const q = a.quick, id = q ? q.act : a.id, quick = q ? { bonus: true, ...(q.cost ? { paid: true } : {}) } : {};   // MD-50: for the bonus action
    if (q && q.cost) { undoPoint(t, 'power', a.label, act); if (!(pd0.usePower(act.slice(2), q.id, q.cost) || {}).ok) return; }
    if (id === 'dash' || id === 'disengage' || id === 'step') t.submit('g/act', { key: act, act: id, tell: true, ...quick });
    else if (id === 'raise') t.submit('g/stance', { key: act, act: 'raise', n: a.n });
    else if (id === 'reckless') t.submit('g/stance', { key: act, act: 'reckless' });
    else if (id === 'dodge') t.submit('g/stance', { key: act, act: 'dodge', ...quick });
    else if (a.tend) ownCheck(t, pd0 && pd0.bag, act, 'medicine', 'Medicine', r => handCheck(t, { op: 'g/tend', base: { key: act, on: a.tend }, key: act, r, label: 'Medicine' }));
    else if (a.shake) t.submit('g/stance', { key: act, act: 'shake', on: a.shake });   // MD-206
    else if (a.pull) ownCheck(t, pd0 && pd0.bag, act, 'strength', 'Strength', r => { const p = (swallowsOf(g, (g.pos[a.pull] || {}).in) || {}).pull; handCheck(t, { op: 'g/pull', base: { key: act, on: a.pull }, key: act, r, label: 'Strength' }); if (p) castAt(t, { by: act, spell: 'Acid', dmg: p.dmg, type: 'acid' }, [act], rollDice(p.dmg)); });   // MD-187
    else if (a.id === 'escape') { const str = !!(gripOf(g, act) || {}).str, skill = str ? 'strength' : escapeSkill(pd0 && pd0.bag, act); ownCheck(t, pd0 && pd0.bag, act, skill, capital(skill), r => handCheck(t, { op: 'g/stance', base: { key: act, act: 'escape' }, key: act, r, label: capital(skill) }), rng => rollEscape(pd0 && pd0.bag, act, rng, str)); }
    else if (a.id === 'out') t.submit('g/out', { key: act });
    else if (a.lamp) lightUp(t, act, a.lamp);   // MD-102
    else if (a.lift || a.lay) t.submit('g/carry', { key: a.lift || a.lay, by: a.lift ? act : null });   // MD-53
    else if (a.on) t.submit('g/stance', { key: act, act: 'help', on: a.on });
    else if (id === 'hide') { const foes = Object.keys(g.pos).filter(k => k[0] === 'm' && !(e.down || {})[k]).map(k => (pd0.monsterInfo(baseName(k.slice(2))) || {}).passive || 10); ownCheck(t, pd0.bag, act, 'stealth', 'Stealth', r => handCheck(t, { op: 'g/stance', base: { key: act, act: 'hide', dc: Math.max(...foes, 0), ...quick }, key: act, r, label: 'Stealth' })); }
    else if (a.body) { undoPoint(t, 'loot', 'search', act); t.submit('g/search', { id: a.body, key: act }); }
    else if (a.feat) { const skill = lookSkill(g, openFeats(g).find(x => x.id === a.feat)); ownCheck(t, pd0 && pd0.bag, act, skill, capital(skill), r => handCheck(t, { op: 'g/featlook', base: { id: a.feat, key: act }, key: act, r, label: capital(skill) })); }   // MD-24: a roll is not taken back
    else if (a.loot) { undoPoint(t, 'loot', 'loot', act); t.submit('g/take', { id: a.loot, key: act }); }
    else if (a.door && a.door.act === 'unlock') pickLock(t, act, a.door, lockBonus(pd0 && pd0.bag, act));
    else if (a.door) t.submit('g/dreq', { key: act, ...a.door });
    else if (a.id === 'potion') { const cid = act.slice(2), hp = () => { const c = (pd0.bag.characters || []).find(x => x.id === cid); return c && c.hp ? c.hp.cur ?? c.hp.max : 0; }, was = hp(); undoPoint(t, 'potion', 'potion', act); if ((pd0.drinkPotion(cid) || {}).ok) t.submit('g/eact', { key: act, act: 'action', did: 'potion', n: Math.max(0, hp() - was) }); } };
  run.shake = a => { t.submit('g/stance', { key: act, act: 'shake', on: a.on }); t.emit('state'); };
  run.tear = () => { const d20 = rollDice('1d20'); t.submit('g/stance', { key: act, act: 'escape', total: d20 + (((pd0.monsterInfo(act.slice(2).replace(/\s+\d+$/, '')) || {}).mods || {}).str || 0), d20, skill: 'strength' }); t.emit('state'); };
  run.reckless = () => { t.submit('g/stance', { key: act, act: 'reckless' }); t.emit('state'); };
  run.rampage = () => { undoPoint(t, 'rampage', 'rampage', act); playTurn(t, t.view().game, act, pd0, { say: note, own: true, steps: [{ t: 'rampage' }] }); };   // Undo takes the run back too
  run.more = () => { mem.cast = null; mem.power = null; mem.ready = false; openSheet(mine || monMine ? 'more' : 'turns'); };
  run.spells = () => { run.more(); requestAnimationFrame(() => { const el = document.querySelector('#tabledrawer [data-sheet="more"] [data-group="spell"]'); if (el) el.scrollIntoView({ block: 'nearest' }); }); };
  const readyForm = () => { const ft = (pal.find(a => a.id === 'ready') || {}).ft, inp = $('input', { type: 'text', 'aria-label': 'Attack when', 'data-keep': 'ready:' + tidOf(g), maxlength: READY_MAX, value: READY_TEXT }), go = () => { const text = inp.value.trim(); if (!text) { inp.focus(); return; } mem.ready = false; ask('basic', `ready an attack, when ${text}`, () => t.submit('g/stance', { key: act, act: 'ready', text, ft })); homeSheets(); t.emit('state'); };
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') go(); });
    return $('div', { class: 'palgroup', 'data-group': 'ready' }, $('b', {}, 'Ready an attack: when should it happen?'), $('div', { class: 'trybox' }, inp, $('button', { class: 'small primary', onclick: go }, 'Ready it'), $('button', { class: 'small', onclick: () => { mem.ready = false; homeSheets(); } }, 'Cancel')), $('small', { class: 'muted' }, 'It takes your action now and your reaction then. If it has not happened by your next turn, it is lost.')); };
  /** Everything the character can do, by what it costs; what cannot be done now is dimmed and says why. */
  const moreBox = () => { const u = (e.acts || {})[act] || {}, hand = a => (u.byHand || []).includes(a), mark = (a, l) => $('button', Object.assign({ class: 'small', onclick: () => run['use-' + a]({ undo: hand(a) }) }, u[a] && !hand(a) ? { disabled: '' } : {}), hand(a) ? `Undo: ${l} used` : u[a] ? `${l[0].toUpperCase() + l.slice(1)} used` : `Use ${l} for something else`);
    const group = (id, title, extra) => { const list = pal.filter(a => a.group === id); return !list.length && !extra ? null : $('div', { class: 'palgroup', 'data-group': id }, $('b', {}, title), $('div', { class: 'palbtns' }, ...list.map(a => $('button', Object.assign({ class: 'small', title: a.why || a.hint || '', onclick: () => doIt(a) }, a.ok ? {} : { disabled: '' }), a.label, a.why ? $('small', {}, a.why) : a.hint ? $('small', {}, a.hint) : null)), extra)); };
    return $('div', { class: 'palette', 'data-palette': '' }, group('spell', 'Spells'), group('action', u.action ? says.groupUsed : says.group, mark('action', says.mark)), says.bonus ? group('bonus', u.bonus ? 'Bonus action (used)' : 'Bonus action', mark('bonus', 'bonus action')) : null, group('free', 'Free'), $('div', { class: 'palgroup', 'data-group': 'other' }, $('b', {}, 'Other: say what you want to try'), tryBox({ t, g, key: act, $ }))); };
  const extras = [];
  const monMine = !g.halt && isDM && !!act && !helpless(g, act) && act[0] === 'm' && e.phase === 'combat' && !e.defeat && plays(g, act, me, { isDM, autoMon: opts.autoMon }) === 'me';   // PD-419: the DM chooses the attack and the target
  const call = g.halt ? null : dmCall(g, g.dm || t.view().host, k => nameOf(g, k));   // PD-447
  if (!call && mine && pal.some(a => a.spell)) { const i = now.actions.findIndex(a => a.pal && a.pal.weight >= 88 && a.id !== 'attack'), at = now.actions.findIndex(a => a.id === 'attack'); now.actions.splice(Math.max(i, at) + 1, 0, { id: 'spells', label: 'Spells' }); }
  /* PD-462: the line says what Attack will do; out of reach, the button walks there */
  const used = (e && (e.acts || {})[act]) || {};
  let weapons = null, foeAim = false, aside = [], next = false;
  if (!call && (mine || monMine) && g.pos[act]) {
    const again = used.action && used.more > 0, off = offs.length > 0 && !again, p = !used.action || again || off ? pickAttack(g, act, pd0, mem.pick, off) : null, feetLeft = aim ? Math.max(0, aim.budget(act).max - aim.budget(act).used) : 0;
    foeAim = !!tapped && !aim.dest;
    if (p && p.attacks.length && p.foes.length) weapons = attackBox({ t, g, act, $, off });
    const name = p && p.target ? nameOf(g, p.target) : '', atk = now.actions.find(a => a.id === 'attack');
    if (p && !p.why && !off) { next = again || used.strikes > 0;
      const a = p.attack; now.text = `${short(a.label)} on ${name}, ${(a.bonus || 0) + p.less >= 0 ? '+' : ''}${(a.bonus || 0) + p.less} to hit${a.acts ? `, ${a.acts} actions` : ''}${p.lessWhy ? ` (${p.lessWhy})` : ''}${p.edge ? `, ${p.edge}` : ''}${p.cover && p.cover.ac ? `, +${rulesetOfTable(g).check.coverAc(p.cover.ac)} AC for ${p.cover.by}` : ''}`;
      if (again) now.text = `${used.more === 1 ? 'One more attack' : `${used.more} more attacks`}. ${now.text}`;
      if (atk) atk.label = `Attack ${p.target[0] === 'c' ? name.split(' ')[0] : name}`;   // the line above has the whole name: the button has room for a first name
    } else if (p && p.why && !off) {
      now.text = p.why.replace('that foe is', `${name} is`);
      if (atk && /reach|clear line/.test(p.why) && aim && aim.mayWalk(act)) {
        const way = approach(g, act, aim, g.pos[p.target], Math.max(1, Math.floor((p.attack.reach || 5) / 5)), at => !pickAttack({ ...g, pos: { ...g.pos, [act]: { ...g.pos[act], ...at } } }, act, pd0, { ...mem.pick, target: p.target }).why);
        if (way && way.ft <= feetLeft) {
          now.actions.splice(now.actions.indexOf(atk), 1, { id: 'moveto', label: `Move to it, ${way.ft} ft`, way });
          const hits = provokes(g.pos[act], way.path, warnedOf(g, act), { disengaged: !!((g.use || {})[act] || {}).dis });
          if (hits.length) { now.text = `${name} is ${(p.foes.find(f => f.k === p.target) || {}).d} ft away. ${hits.map(k => nameOf(g, k)).join(', ')} can strike as you leave.`;
            const dis = pal && pal.find(a => a.id === 'disengage' && a.ok); if (dis) { now.actions = now.actions.filter(a => a.id !== 'disengage'); now.actions.splice(now.actions.findIndex(a => a.id === 'moveto') + 1, 0, { id: 'disengage', label: 'Disengage', pal: dis, kept: true }); } }
        } else { now.actions.splice(now.actions.indexOf(atk), 1); if (way) now.text = `${name} is ${way.ft} ft of walking away: too far this turn.`; }
      }
    } else if (used.action && !again && !off) now.text = tapped ? `${nameOf(g, tapped)}${aim.foeSays(tapped) ? `: ${aim.foeSays(tapped)}` : ''}.` : feetLeft ? 'You can still move.' : 'That is all for this turn.';
    else if (off) now.text = p.why || `Off-hand attack on ${name}, bonus action`;
    if (monMine && !used.action) { regain(g, act, pd0); const at = now.actions.findIndex(a => a.id === 'attack') + 1; now.actions.splice(at, 0, ...areasOf(act, pd0).map((s, i) => ({ id: 'breath' + i, label: s.name, reason: 'Point it on the map', area: s }))); if (sweepOf(g, act).length) now.actions.splice(at, 0, { id: 'engulf', label: `Engulf ${sweepOf(g, act).length}`, reason: `Flow over ${sweepOf(g, act).map(k => nameOf(g, k)).join(', ')}` }); }   // MD-150, MD-187
    if (monMine) {   // MD-202: what is in its nature, played by hand
      const at = () => now.actions.findIndex(a => a.id === 'attack') + 1, wild = rampageOf(t, act, pd0); if (mayReckless(g, act)) now.actions.splice(at(), 0, { id: 'reckless', label: 'Reckless', reason: 'Advantage on its melee attacks this turn; attacks on it have advantage until its next turn' });
      if (!used.action && (gripOf(g, act) || {}).spell) now.actions.splice(at(), 0, { id: 'tear', label: 'Break free', reason: `A Strength check against the ${(gripOf(g, act) || {}).spell === 'web' ? 'webs' : 'vines'}` }); for (const k of used.action ? [] : sleepersBy(g, act)) now.actions.splice(at(), 0, { id: 'shake', on: k, label: `Shake ${nameOf(g, k)} awake`, reason: 'A magic sleep' });   // MD-206
      if (wild) now.text = 'Its blow dropped somebody: it may go on a rampage.';
      if (wild) now.actions.splice(at(), 0, { id: 'rampage', label: 'Rampage', reason: `${wild.length > 1 ? 'Runs up to half its speed and bites' : 'Bites'} ${nameOf(g, wild.at(-1).target)}, for the bonus action` });
    }
    if (monMine) { if (weapons) now.actions.splice(now.actions.findIndex(a => a.id === 'end-turn'), 0, { id: 'more', label: 'More…' }); if (isDM && used.action && tapped) now.actions.unshift({ id: 'foecard', label: 'HP and more' }); }
    else if (isDM && used.action && tapped && tapped[0] === 'm') now.actions.unshift({ id: 'foecard', label: 'HP and more' });
  }
  if (mine && now.actions.some(a => (a.id === 'attack' && a.pal && a.pal.ok) || a.id === 'moveto')) { const out = a => a.pal && a.pal.id !== 'attack' && a.pal.weight < 75 && !a.kept; aside = now.actions.filter(out); now.actions = now.actions.filter(a => !out(a)); }   // PD-462: with a blow to make, the rest is in More
  run.moveto = a => aim.walk(act, a.way);
  run.search = a => { const b = openBodies(g).find(x => x.id === a.bid); if (b) searchDo(t, g, b, a.key, isDM).run(); };   // PD-469
  run.lookover = a => { const f = openFeats(g).find(x => x.id === a.fid); if (f) lookDo(t, g, f, a.key, isDM).run(); };   // MD-24
  { const free = !call && !g.halt && e && e.phase === 'free' && !e.defeat, key = free ? handKey(g, me) : null, L = key && offerLamp(g, key);   // MD-102: a person lights their own
    if (L && L.needed) now.actions.unshift({ id: 'lamp', label: L.kind === 'light' ? 'Cast Light' : `Light ${L.name}`, reason: 'It is dark here', key, kind: L.kind }); run.lamp = a => lightUp(t, a.key, a.kind);
    const mage = free && [key, ...(isDM ? Object.values(g.cards || {}).filter(c => c.seat && !c.bot && !c.away).map(c => 'c:' + c.card.cid) : [])].find(k => k && callWhy(g, k) !== null); if (mage) now.actions.push({ id: 'familiar', label: 'Call a familiar', reason: `${nameOf(g, mage)} knows the spell for it`, key: mage }); run.familiar = a => openSheet('familiar', a.key); }   // MD-253
  run.engulf = () => { undoPoint(t, 'spell', 'Engulf', act); laySweep(t, act); };
  run.foecard = () => openFoe(tapped);
  for (const a of now.actions) if (a.area) run[a.id] = () => aimSpell(t, { ...a.area, key: act, go: () => { undoPoint(t, 'spell', a.area.name, act); return useArea(t, act, a.area, pd0); } });
  if (g.allow && isDM) now.actions = now.actions.filter(a => a.id !== 'release-move');   // each queued move has its own Allow (PD-425)
  if (!now.actions.some(a => a.id === 'more') && (now.stage === 'explore' || now.stage === 'after')) now.actions.push({ id: 'more', label: 'More…', reason: 'Doors, loot and everyone\'s turn' });
  const main = now.actions.some(a => (a.id === 'attack' && !a.disabled) || a.id === 'moveto');   // PD-462: the one to press stands out
  const button = a => $('button', Object.assign({ class: a.id === 'resume' || (a.id === 'end-turn' && !main) || (a.id === 'attack' && !a.disabled) || a.id === 'moveto' || a.id === 'open-enc' || a.id === 'release-move' ? 'primary' : '', title: a.reason || '', onclick: () => a.pal ? doIt(a.pal) : run[a.id] && run[a.id](a), ...(a.id === 'more' ? { 'aria-expanded': String(sheetId() === 'more' || (!mine && sheetId() === 'turns')) } : {}) }, a.disabled ? { disabled: '' } : {}), a.label);
  /* at most four (design section 4): End turn and More stay, what does not fit is in the More sheet */
  let shown = now.actions, over = [];

  if (shown.length > 4) { const keep = shown.filter(a => a.id === 'end-turn' || a.id === 'more'), rest = shown.filter(a => !keep.includes(a)), room = 4 - Math.max(keep.length, 1), take = rest.slice(0, room), hit = rest.find(a => ['attack', 'offhand', 'moveto'].includes(a.id)); if (hit && !take.includes(hit)) take[room - 1] = hit; over = rest.filter(a => !take.includes(a));
    shown = [...take, ...(keep.some(a => a.id === 'more') ? keep.filter(a => a.id === 'more') : [{ id: 'more', label: 'More…' }]), ...keep.filter(a => a.id !== 'more')]; }
  over = [...over, ...aside];
  let more = [];
  if (mine) { const sp = mem.cast && (pal.find(a => a.spell && a.spell.id === mem.cast.id) || {}).spell;
    if (mem.ready) more = [readyForm()];
    else if (mem.power && (pal.find(a => a.power && a.power.id === mem.power.id && a.ok))) more = [$('div', { class: 'palette', 'data-palette': '' }, powerForm({ t, g, key: act, p: pal.find(a => a.power && a.power.id === mem.power.id).power, mem, pd: pd0, $, note, isDM, say: tellAll, done: () => { mem.power = null; homeSheets(); t.emit('state'); } }))];
    else if (sp) more = [$('div', { class: 'palette', 'data-palette': '' }, castForm({ t, g, key: act, s: sp, mem, pd: pd0, $, note, isDM, done: () => { mem.cast = null; homeSheets(); t.emit('state'); } }))];
    else { const hb = handsBox({ t, g, act, $, say: opts.say }); more = [weapons, moreBox(), hb]; } }
  else if (monMine && weapons) more = [weapons];
  if (over.length) more.push($('div', { class: 'palgroup', 'data-group': 'also' }, $('b', {}, 'Also'), $('div', { class: 'palbtns' }, ...over.map(button))));
  const readies = [];
  if (!g.halt && e && e.phase === 'combat' && !e.defeat) for (const k of e.order) if (k !== act && k[0] === 'c' && stanceOf(g, k).ready && !helpless(g, k) && !reactionSpent(g, k) && plays(g, k, me, { isDM, autoMon: opts.autoMon }) === 'me') readies.push(readyBox({ t, g, key: k, $, note }));
  const asks = renderAllow({ t, g, me, isDM, $ }); if (isDM && (asks.length || call) && !g.halt) now.text = 'Play waits for your ruling';   // not "waiting for the players" (P34-2)
  const notes = [];
  if (mem.note && mem.note.until > Date.now() && (mem.note.sig === null || mem.note.sig === spot())) notes.push($('p', { class: 'nownote', role: 'alert' }, mem.note.n));
  if (now.waiting.table.length) notes.push($('p', { class: 'muted nowtable' }, `Waiting on ${now.waiting.table.join('; ')}.`));
  const up = handsUp(g), who = u => (opts.memberName && opts.memberName(u)) || 'Someone', myHand = up.includes(me), hands = [];
  if (isDM) for (const u of up) hands.push($('div', { class: 'row nowhand', role: 'alert', 'data-qk': 'hand:' + u, 'data-nonstop': '' }, $('span', {}, ...giLabel('hand', `${who(u)} raised a hand.`)), g.halt || !e ? null : $('button', { class: 'small primary', onclick: () => t.submit('g/pause', { on: true }) }, 'Pause'), $('button', { class: 'small', onclick: () => t.submit('g/raise', { uid: u, up: false }) }, 'Lower it')));
  const corner = isDM ? (e && !g.halt ? $('button', { class: 'nowcorner' + (up.length ? ' primary' : ''), 'aria-label': 'Pause the game', title: 'Pause: nobody moves until you resume', onclick: () => t.submit('g/pause', { on: true }) }, gi('pause', 20)) : $('span', { class: 'badge muted nowrole' }, 'DM'))
    : $('button', { class: 'nowcorner' + (myHand ? ' primary' : ''), 'aria-label': myHand ? 'Lower your hand' : 'Raise your hand', 'aria-pressed': String(myHand), title: myHand ? 'The DM sees your hand. Tap to lower it.' : 'Raise your hand: the DM is told', onclick: () => t.submit('g/raise', { up: !myHand }) }, gi('hand', 22));   // one spot for everybody (PD-348.34)
  const left = () => { const u = (e.acts || {})[act] || {}; const ft = aim && g.pos[act] ? `${Math.max(0, aim.budget(act).max - aim.budget(act).used)} ft` : ''; return [ft, ...rulesetOfTable(g).turn.left(u)].filter(Boolean).join(' · ') || 'Nothing left but moving'; };
  return { stage: now.stage, chip: now.chip, mode: e ? 'Play' : 'Design', text: now.text, act, mine, monMine, foeAim, again: next, buttons: shown.map(button), extras: [...extras], readies, more, notes, asks, hands, corner, left: mine && !g.halt ? left() : '' };
}
export { nameOf };
