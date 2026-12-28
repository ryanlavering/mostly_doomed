/* PD-348 run 5 (friction 009): the person playing a character attacks from the Now strip. PD-370: the strip shows the weapon and the target before anything is rolled, and both can be changed;
   the off-hand attack is a bonus action. The attack itself is rolled and applied exactly as a bot's is (botrun.playTurn does the work), then the action is marked used. */
import { undoPoint } from './undo.js';
import { foesOf } from './bots.js';
import { meOf, playTurn, coverFor } from './botrun.js';
import { gap, whyNot, hampered, distOf } from './range.js';
import { tidOf, isMonsterKey } from './encounter.js';
import { edges, edgeText, helpless, tollOn, valsOf } from './stance.js';
import { tacticsFor, gripWhy } from './conds.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { PAUSED } from './pause.js';
import { affords } from './mend.js';
import { auraPlus } from './boons.js';

const handsFor = (key, pd) => key[0] === 'c' && pd && pd.handsOf ? pd.handsOf(key.slice(2)) || [] : [];
/** The weapons a character may attack with as a bonus action right now: the action attacked with a light melee weapon and a different one is in the other hand (SRD, two-weapon fighting). */
const isMonk = (key, pd) => key[0] === 'c' && /^monk$/i.test(String((((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)) || {}).class || '').trim());
export function offHand(g, key, pd) {
  const u = (g.enc && g.enc.acts && g.enc.acts[key]) || {}; if (!u.action || u.bonus || !u.atk) return [];
  if (isMonk(key, pd)) { const w = handsFor(key, pd).find(h => h.key === u.atk); return u.atk === 'atk:unarmed' || (w && !w.ranged) ? [{ key: 'atk:unarmed', name: 'Unarmed strike', free: true }] : []; }   // MD-50: Martial Arts
  const hv = handsFor(key, pd).filter(h => h.kind === 'weapon' && !h.ranged && h.light), first = hv.find(h => h.key === u.atk);   // a thrown first weapon now lies on the floor; it still counts
  return first ? hv.filter(h => h.key !== u.atk && h.state === 'held') : [];
}

/** The attack the strip shows and the Attack button makes. `want` = {attack, target}, the person's own choice; what is not chosen is worked out: the nearest foe in reach, no disadvantage if it can be helped.
    Returns {attacks, foes: [{k, d}], attack, target, dis, edge (what gives advantage or disadvantage, in words), less (what a further Strike of the turn loses), cover} and `why` when it cannot be made. `off` = the off-hand attack. */
export function pickAttack(g, key, pd, want = {}, off = false) {
  const me = meOf(g, key, pd), here = g.pos[key], lying = here && isMonsterKey(key) ? Object.keys(g.pos).filter(k => k[0] === 'c' && g.dying && g.dying[k] && g.dying[k].st !== 'dead') : [],   // the DM may strike at the fallen (PD-419): offered last
    foes = here ? [...new Set([...foesOf(g, key).filter(k => !lying.includes(k)), ...lying])].map(k => ({ k, d: gap(here, g.pos[k], distOf(g)), ...(lying.includes(k) ? { down: true } : {}) })).sort((a, b) => !!a.down - !!b.down || a.d - b.d || (a.k < b.k ? -1 : 1)) : [];
  const offs = off ? offHand(g, key, pd).map(h => h.key) : null;
  const u = (g.enc && g.enc.acts && g.enc.acts[key]) || {}, only = want.only || (!off && u.action && u.more > 0 ? rulesetOfTable(g).turn.blows(me, u.made || []).keys : null);   // MD-86: what may follow the attacks already made
  const atks = (me.attacks || []).filter(a => (!only || only.includes(a.key)) && (a.damageKey || a.form || (isMonsterKey(key) && a.dmg)) && !(a.slot && ((g.enc && g.enc.acts && g.enc.acts[key]) || {}).bspell) && (!offs || offs.includes(a.key)) && (!a.acts || (!off && affords(g, key, a.acts)))).sort((a, b) => (a.slot || 0) - (b.slot || 0));   // a spell that spends a slot is never the first offer
  const hv = handsFor(key, pd), ch = ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)), out = { attacks: atks, foes };
  if (hv.some(x => x.kind === 'weapon') && !hv.some(x => x.kind === 'weapon' && x.state === 'held') && !/monk/i.test((ch && ch.class) || '') && !atks.some(a => a.spell)) return { ...out, attacks: [], why: 'Nothing in your hands: draw a weapon first (Weapons, below).' };   // PD-365: only weapons in hand attack
  if (!atks.length) return { ...out, why: 'This character has no attack on the sheet.' };
  if (!foes.length) return { ...out, why: 'No foe to attack.' };
  const near = foes.map(f => g.pos[f.k]), grip = (f, x) => gripWhy(g, key, f.k, x), no = (f, x) => whyNot(g.map, here, g.pos[f.k], x, true, distOf(g)) || grip(f, x), dis = (f, x) => hampered(here, g.pos[f.k], x, near, distOf(g));
  const wa = atks.find(x => x.key === want.attack), wf = foes.find(f => f.k === want.target), as = wa ? [wa] : atks, up = foes.filter(f => !f.down), fs = wf ? [wf] : up.length ? up : foes;   // the fallen only when chosen, or with nobody else left
  const edgesOf = (f, x) => { const e = edges(g, key, f.k, dis(f, x)); e.adv.push(...tacticsFor(g, key, f.k, x, me.tactics, null, k => !helpless(g, k)).adv); return e; };   // Pack Tactics too: the strip says what the roll will do (run 16, 040)
  const melee = (f, x) => !x.ranged && f.d <= (x.reach || 5);
  for (const ok of [(f, x) => !dis(f, x), () => true]) for (const f of fs) { const can = as.filter(x => !no(f, x) && ok(f, x)), a = can.find(x => melee(f, x)) || can[0]; if (a) return { ...out, attack: a, target: f.k, dis: dis(f, a), edge: edgeText(edgesOf(f, a), rulesetOfTable(g).check), ...lessOf(g, key, u, a), cover: coverFor(g, key, here, f.k) }; }
  const f = fs[0], a = as[0], res = { ...out, attack: a, target: f.k, dis: '' };
  { const x = as.find(x => grip(f, x) && no(f, x) === grip(f, x)); if (x) return { ...res, attack: x, why: `No ${String(x.label || 'attack').replace(/\s*\(.*$/, '')} on that foe: ${grip(f, x)}.` }; }
  if (as.some(x => /wall/.test(no(f, x) || ''))) return { ...res, why: `No clear line to ${wf ? 'that foe' : 'the nearest foe'}: a wall or a closed door is in the way.` };
  return { ...res, why: wf ? `Out of reach: that foe is ${f.d} ft away.` : `Nothing in reach: the nearest foe is ${f.d} ft away.` };
}

/** What comes off this attack, and why, in words: a further Strike, conditions with a value. */
function lessOf(g, key, u, a) {
  const s = u.action ? 0 : rulesetOfTable(g).turn.strikePenalty(u.strikes, a.agile), far = a.ranged ? 'far' : '', n = tollOn(g, key, 'hit', far), up = auraPlus(g, key), V = n ? valsOf(g, key) : {}, C = rulesetOfTable(g).conditions;
  return { less: s - n + up, lessWhy: [s && `${s}: Strike ${u.strikes + 1} this turn`, n && `-${n}: ${Object.keys(V).filter(k => C.toll({ [k]: V[k] }, 'hit', far) === n).map(k => `${k} ${V[k]}`)[0]}`, up && `+${up}: Bless`].filter(Boolean).join('; ') };
}

let last = { id: '', at: 0 };
export function attackNow(t, g, key, pd, say = () => {}, want = {}, off = false, ready = false) {   // ready: the attack readied on an earlier turn, made with the reaction
  const u = (g.enc && g.enc.acts && g.enc.acts[key]) || {}, made = !off && !ready && u.action && u.more > 0 ? u.made : null, p = pickAttack(g, key, pd, want, off);
  if (g.halt && t.view().me !== (g.dm || t.view().host)) { say(PAUSED, true); return false; }
  if (p.why) { say(p.why, true); return false; }   // true: for this person only, not the table's event list
  const id = `${tidOf(g)}|${key}|${off}|${ready}|${made ? made.length : 0}|${u.strikes || 0}`; if (last.id === id && Date.now() - last.at < 2500) return false; last = { id, at: Date.now() };   // a double tap is one attack, even before the host has answered
  const before = () => { undoPoint(t, 'attack', 'attack', key); if (ready) t.submit('g/ready', { key, act: 'go' }); };   // PD-464; not before a throw that may be taken back (MD-16)
  playTurn(t, g, key, pd, { say, reaction: ready, own: true, before, onBack: () => { last = { id: '', at: 0 }; }, steps: [{ t: 'attack', target: p.target, attack: p.attack.key, ...(made ? { made } : {}), ...(off ? { off: true } : {}), ...(ready ? { ready: true } : {}) }] });
  return true;
}
