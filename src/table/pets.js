/* MD-253, step 2 (docs/design/quests.md): animals that come along. Pure (no DOM), the same on every device.
   g.pets = [{id, beast, of: 'c:<cid>', trust: 1..3, name?, away?: true, slept?: the long rest it was last asked after, spent?: the round it last helped in (fight * 1000 + round), hop?: whom it helped against then, for the board, from?: 'place|id' where it stood}]: public, one for each hero; not there until somebody has one.
   Won over (feats.js) it follows at trust 1 and soon has a name (petrun.js, MD-298); after each long rest its hero tries again, and at 3 it is theirs and of use. A farm animal at a stop can be bought, and is at 3 at once.
   It has no square and no turn: it is drawn at the foot of its hero's token. Its hero goes down: it is hurt, runs off, and is back after a long rest.
   Step 3, familiars: the same record with `spirit: true`, beside an animal if there is one. Called by who knows the spell (rulesets: familiar), it helps once every round, near or far, and never attacks. The foe it bothered (`on`) may strike at it as it gets away; hit, it is gone (`away`) until it is called again. */
import { tell } from './events.js';
import { houseRule } from './allow.js';
import { BEASTS, KEEP, isBeast, theBeast } from '../map/beasts.js';
import { coinWords } from '../map/traders.js';
import { rulesetOfTable } from '../rulesets/table.js';

export const TRUST = 3, WILDER = 2, FED = 2, PETS_MAX = 12;
export const petsOn = g => houseRule(g, 'pets') !== 'off';
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', cap = s => s.charAt(0).toUpperCase() + s.slice(1), keyOk = k => typeof k === 'string' && /^c:.{1,38}$/.test(k);
const clean = p => p && typeof p === 'object' && isBeast(p) && str(p.id, 40) && keyOk(p.of) ? { id: str(p.id, 40), beast: p.beast, of: p.of, trust: Math.max(1, Math.min(TRUST, p.trust | 0)), ...(str(p.name, 24) ? { name: str(p.name, 24) } : {}), ...(p.away === true ? { away: true } : {}), ...(str(p.slept, 60) ? { slept: str(p.slept, 60) } : {}), ...(Number.isInteger(p.spent) ? { spent: p.spent } : {}), ...(str(p.from, 70) ? { from: str(p.from, 70) } : {}), ...(p.spirit === true ? { spirit: true, trust: TRUST, ...(str(p.on, 60) ? { on: str(p.on, 60) } : {}) } : {}) } : null;
/** For a restore (pd-game.js). */
export const cleanPets = l => (Array.isArray(l) ? l : []).map(clean).filter((p, i, a) => p && a.findIndex(q => q && q.of === p.of && !q.spirit === !p.spirit) === i).slice(0, PETS_MAX);
export const petsOf = g => petsOn(g) ? g.pets || [] : [];
export const petOf = (g, key) => petsOf(g).find(p => p.of === key && !p.spirit) || null;
/** The familiar of `key`, also one that is gone for now. */
export const spiritOf = (g, key) => petsOf(g).find(p => p.of === key && p.spirit) || null;
/** "Biscuit", or "the goat" as long as it has no name. */
export const petName = p => p.name || theBeast(BEASTS[p.beast]);
/** At hand, and theirs: then it is of use, each sort in one way (KEEP in map/beasts.js). */
const does = (g, key, use) => { const p = petOf(g, key); return p && !p.away && p.trust >= TRUST && KEEP[p.beast].use === use ? p : null; };
const near1 = (g, key) => { const p = spiritOf(g, key); return p && !p.away ? p : null; }, roundNo = g => (g.combats | 0) * 1000 + ((g.enc && g.enc.round) | 0);
export const petWatches = (g, key) => near1(g, key) || does(g, key, 'watch');
export const petCarries = (g, key) => does(g, key, 'carry');
/** MD-298: has it still got help to give? A familiar: once every round. An animal that is theirs: the bold ones every third round, the others once in a fight. */
const FRESH = 3, fresh = (g, p) => { const now = roundNo(g); if (p.spirit) return p.spent !== now; if (p.trust < TRUST) return false; return p.spent === undefined || Math.floor(p.spent / 1000) !== (g.combats | 0) || KEEP[p.beast].use === 'help' && now - p.spent >= FRESH; };
/** A familiar helps wherever the foe is, an animal against a foe beside its hero (`near`). */
export const petHelps = (g, key, target, near) => { if (!g.enc || g.enc.phase !== 'combat' || !target || target[0] !== 'm') return null; const s = near1(g, key); if (s && fresh(g, s)) return s; const p = near ? petOf(g, key) : null; return p && !p.away && fresh(g, p) ? p : null; };
/** In a fight, for its row: can it help now? '' otherwise. */
export const petReady = (g, p) => !g.enc || g.enc.phase !== 'combat' || p.away || p.trust < TRUST ? '' : fresh(g, p) ? 'Ready to help now.' : 'Has just helped.';
export const petSpent = (g, p, target = '') => ({ ...g, pets: g.pets.map(x => x.id === p.id ? { ...x, spent: roundNo(g), hop: target, ...(p.spirit ? { on: target } : {}) } : x) });
/** The attack by `key` on `target` used up the help of `p`: it is told the first time in a fight, with its voice; the board shows it each time (`hop`). */
export function petHelped(g, p, key, target, foe) {
  const first = p.spent === undefined || Math.floor(p.spent / 1000) !== (g.combats | 0), n = petSpent(g, p, target), at = (g.pos || {})[key]; if (!first) return n;
  return tell(n, null, { k: 'power', a: key, w: `gets help from ${petName(p)} against ${foe}`, ...(at ? { say: { x: at.x, y: at.y, by: cap(petName(p)), t: BEASTS[p.beast].call, soft: true } } : {}) });
}
const USE = { watch: 'finds hidden doors more easily with it, and has advantage once a fight, on a foe beside them', carry: 'carries one of the fallen without losing speed, and has advantage once a fight, on a foe beside them', help: 'has advantage every third round, on a foe beside them' };
/** What one is good for, in whole sentences, for its row. */
export function petAbout(p) {
  if (p.spirit) return p.away ? 'Gone, until it is called again.' : 'Helps against one foe every round, near or far, and looks for hidden doors. It never attacks.';
  if (p.away) return 'Hurt, and back after a long rest.'; if (p.trust < TRUST) return `Still getting used to its hero: trust ${p.trust} of ${TRUST}. They try again after each long rest. Until then it keeps out of fights.`;
  const u = KEEP[p.beast].use; return u === 'help' ? 'Helps every third round of a fight against a foe beside its hero.' : `Helps once a fight against a foe beside its hero, and ${u === 'watch' ? 'looks for hidden doors' : 'carries one of the fallen'}.`;
}
/** One line for the card of its hero about their familiar; '' without one. */
export function spiritWords(g, key) { const p = spiritOf(g, key); return !p ? '' : `${p.name}, ${BEASTS[p.beast].name}: ${p.away ? 'gone, until it is called again' : 'helps against one foe every round, and finds hidden doors more easily with them'}`; }
/** One line for the card of its hero; '' without one. */
export function petWords(g, key) {
  const p = petOf(g, key); if (!p) return ''; const who = p.name ? `${p.name}, ${BEASTS[p.beast].name}` : BEASTS[p.beast].name;
  return p.away ? `${cap(who)}: hurt, and back after a long rest` : p.trust >= TRUST ? `${cap(who)}: ${USE[KEEP[p.beast].use]}` : `${cap(who)}: getting used to them, ${p.trust} of ${TRUST}`;
}
/** What it takes to win it over again the next night. A matter for the DM's device and the reducer, never for the log. */
export const petDc = p => BEASTS[p.beast].dc + (KEEP[p.beast].cp ? 0 : WILDER);

const dead = (g, key) => ((g.dying || {})[key] || {}).st === 'dead', cardOf = (g, key) => [...Object.values(g.cards || {}), ...(g.taken || []).map(x => x.c)].find(c => c.card && 'c:' + c.card.cid === key);
export const mayHave = (g, key) => petsOn(g) && keyOk(key) && !petOf(g, key) && petsOf(g).filter(p => !p.spirit).length < PETS_MAX && !!cardOf(g, key) && !dead(g, key);
export const fromOf = (g, f) => `${(g.map || {}).label || ''}|${f.id}`;
/** The animal `f` of a place, won over by `key`, goes with them; null when it stays: it belongs to somebody here, or they have one already. */
export const follows = (g, f, key, id) => isBeast(f) && !f.cp && mayHave(g, key) ? { ...g, feats: (g.feats || []).filter(x => x.id !== f.id), pets: [...(g.pets || []), { id, beast: f.beast, of: key, trust: 1, from: fromOf(g, f) }] } : null;
/** Why `key` cannot buy `f` now: '' when they can, null when there is no offer to make. */
export function buyWhy(g, f, key) {
  if (!isBeast(f) || !(f.cp > 0) || !petsOn(g) || !key || key[0] !== 'c' || !(g.pos || {})[key] || (g.dying && g.dying[key]) || g.enc && g.enc.phase !== 'free') return null; const p = g.pos[key];
  if (g.halt) return 'The game is paused.'; if (Math.max(Math.abs(p.x - f.x), Math.abs(p.y - f.y)) > 1) return 'Too far away.'; return mayHave(g, key) ? '' : 'Has an animal already.';
}

/** In the middle of a rest: it was taken, and no time has passed since. Then calling a familiar takes no time of its own. */
export function resting(g, key) { const r = g.rest, R = rulesetOfTable(g).rest, s = spiritOf(g, key), c = g.clock; return !!r && r.rows.some(x => 'c:' + x.cid === key && x.st === 'taken') && !(s && s.slept === r.id) && (!c || Number.isFinite(c.was) && R.ends(c.was, r.kind) === c.t); }
/** Whether `key` could call a familiar now, as far as the table knows; that they know the spell and can pay, their own sheet says (petrun.js). */
export const mayCall = (g, key) => petsOn(g) && keyOk(key) && Object.keys(rulesetOfTable(g).familiar.FORMS).length > 0 && !g.halt && !!cardOf(g, key) && !(g.dying || {})[key] && !(g.enc && (g.enc.phase !== 'free' || g.enc.defeat)) && !near1(g, key);

/** g/petcall {key, beast, name}: a familiar is called, by whoever plays the hero; the coins leave the sheet on its own device, after the op was accepted (petrun.js).
    g/pet {act: 'swat', id, hit?}: from the DM's device: what became of the familiar after it helped; hit missing: nobody struck at it.
    g/pet {act: 'name', id, name}: from whoever plays the hero: what it is called from now on (MD-298).
    g/pet, from the DM's device unless it says otherwise: {act: 'hurt', id, dead?} | {act: 'night', id, total, name?} (also from whoever plays the hero) | {act: 'heir', id, of?} | {clear: true}.
    g/petbuy {id: the animal there, key, cp, name}: the coins leave the sheet on its own device, after the op was accepted (petrun.js). */
export function reducePets(g, op, h) {   // h: {dm, owns}
  const d = op.d && typeof op.d === 'object' ? op.d : {}, a = op.a, isDM = a === h.dm;
  switch (op.k) {
    case 'g/petcall': {
      const key = str(d.key, 40), F = rulesetOfTable(g).familiar, old = spiritOf(g, key), name = old ? old.name : str(d.name, 24); if (!mayCall(g, key) || !Object.hasOwn(F.FORMS, d.beast) || !isBeast(d) || !name || !(isDM || h.owns(g, a, key))) return g;
      const rest = resting(g, key), what = BEASTS[d.beast].name, clock = g.clock && !rest ? { clock: { t: g.clock.t + F.SECS, moon: g.clock.moon } } : {};
      return tell({ ...g, ...clock, pets: [...(g.pets || []).filter(x => x !== old), { id: `${a}:${op.s}`, beast: d.beast, of: key, trust: TRUST, name, spirit: true, ...(rest ? { slept: g.rest.id } : {}) }] }, null, { k: 'power', a: key, w: old ? `burns herbs for an hour, and ${name} is back, as ${what}` : `burns herbs for an hour, and ${what} steps out of the smoke. Its name is ${name}` });
    }
    case 'g/petbuy': {
      const key = str(d.key, 40), f = (g.feats || []).find(x => x.id === d.id), name = str(d.name, 24); if (!f || !name || !(isDM || h.owns(g, a, key)) || buyWhy(g, f, key) !== '' || d.cp !== f.cp) return g;
      return tell({ ...g, feats: g.feats.filter(x => x !== f), pets: [...(g.pets || []), { id: `${a}:${op.s}`, beast: f.beast, of: key, trust: TRUST, name, from: fromOf(g, f) }] }, null, { k: 'loot', a: key, w: `buys ${theBeast(f)} for ${coinWords(f.cp)}, and calls it ${name}`, say: { x: f.x, y: f.y, by: cap(theBeast(f)), t: BEASTS[f.beast].call, soft: true } });
    }
    case 'g/pet': {
      if (d.clear === true) { const { pets: _p, ...rest } = g; return isDM && g.pets ? rest : g; }
      const p = petsOf(g).find(x => x.id === d.id); if (!p) return g; const put = o => g.pets.map(x => x === p ? o : x), out = g.pets.filter(x => x !== p), nm = petName(p), Nm = cap(nm);
      if (d.act === 'name') {
        const name = str(typeof d.name === 'string' ? d.name.replace(/\s+/g, ' ') : '', 24); if (!name || name === p.name || !(isDM || h.owns(g, a, p.of))) return g;
        return tell({ ...g, pets: put({ ...p, name }) }, null, { k: 'sight', a: p.of, w: p.name ? `has a new name for ${p.name}: ${name}` : `calls ${nm} ${name}` });
      }
      if (d.act === 'swat') {
        if (!isDM || !p.spirit || !p.on) return g; const { on, ...o } = p; if (typeof d.hit !== 'boolean') return { ...g, pets: put(o) };
        const done = { ...g, reacted: { ...g.reacted, [on]: (g.enc && g.enc.round) | 0 }, pets: put(d.hit ? { ...o, away: true } : o) };
        return tell(done, null, { k: 'power', a: on, w: d.hit ? `strikes at ${nm}, and there is only a puff of smoke left` : `strikes at ${nm}, and misses` });
      }
      if (d.act === 'hurt') {
        if (!isDM || p.spirit || p.away || !(g.dying || {})[p.of]) return g;
        return d.dead === true && houseRule(g, 'pets') === 'hard' ? tell({ ...g, pets: out }, null, { k: 'down', w: `${Nm} would not leave ${p.name ? 'its' : 'the'} fallen friend, and is dead` }) : tell({ ...g, pets: put({ ...p, away: true }) }, null, { k: 'sight', w: `${Nm} is hurt, and runs off` });
      }
      if (d.act === 'night') {
        if (p.spirit) return g;
        const r = g.rest, row = r && r.kind === 'long' && r.rows.find(x => 'c:' + x.cid === p.of); if (!row || row.st !== 'taken' || p.slept === r.id || !(isDM || h.owns(g, a, p.of))) return g; const o = { ...p, slept: r.id };
        if (p.away) { const { away: _w, ...back } = o; return tell({ ...g, pets: put(back) }, null, { k: 'sight', w: `${Nm} is back, a little thinner` }); }
        if (p.trust >= TRUST) return { ...g, pets: put(o) }; if (!Number.isInteger(d.total) || d.total < -10 || d.total > 60) return g;
        const ev = w => ({ k: 'check', a: p.of, n: Math.max(0, d.total), w }), dc = petDc(p), fit = d.total >= dc, trust = p.trust + (fit ? 1 : 0), name = p.name || str(d.name, 24) || cap(BEASTS[p.beast].name.replace(/^an? /, ''));
        if (fit) return trust < TRUST ? tell({ ...g, pets: put({ ...o, trust }) }, null, ev(`sits up with ${nm} for a while. It moves a little closer`)) : tell({ ...g, pets: put({ ...o, trust, name }) }, null, ev(`wakes up with ${nm} asleep across both feet. ${p.name ? 'That settles it: it is theirs' : `From now on its name is ${name}`}`));
        return d.total <= dc - 5 ? tell({ ...g, pets: out }, null, ev(`wakes up, and ${nm} has gone its own way`)) : tell({ ...g, pets: put(o) }, null, ev(`shares supper with ${nm}. It is still thinking it over`));
      }
      if (d.act === 'heir') {
        if (!isDM || (cardOf(g, p.of) && !dead(g, p.of))) return g; if (p.spirit) return p.away ? { ...g, pets: out } : tell({ ...g, pets: out }, null, { k: 'sight', w: `${Nm} turns to smoke: nobody is left who called it` }); const to = d.of === undefined ? '' : d.of;
        if (!to) return tell({ ...g, pets: out }, null, { k: 'sight', w: `${Nm} waits for a while, and then goes its own way` });
        return mayHave(g, to) ? tell({ ...g, pets: put({ ...p, of: to }) }, null, { k: 'sight', a: to, w: `has company: ${nm} has nobody else now` }) : g;
      }
      return g;
    }
    default: return undefined;
  }
}
