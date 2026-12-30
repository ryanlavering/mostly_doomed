// D&D 5e's `conditions` (SRD 5.1) at the table: the list, what each does to speed, actions, saves, attacks and checks, standing up, exhaustion, a grapple and a save repeated each turn.
// Pure, no imports (src/rulesets/table.js hands it to the game). Who has which condition, and where everybody stands, is the table's.

export const LIST = ['blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
/** These leave a creature without actions; these set its speed to 0; these fail Strength and Dexterity saves. */
const LOST = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'], HELD = ['grappled', 'restrained', 'paralyzed', 'petrified', 'stunned', 'unconscious'], OUT = ['paralyzed', 'petrified', 'stunned', 'unconscious'];
const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/** A mark as it comes in an op, checked; null when it is none. [name, {by, src, dc, ft, also, save, again, brief, lasts, then}] */
export function clean(d) {
  const name = String(d.name || '').toLowerCase(); if (!LIST.includes(name)) return null; const c = {};
  if (typeof d.by === 'string' && /^[cmn]:.{1,38}$/.test(d.by)) c.by = d.by; if (typeof d.src === 'string' && d.src.trim()) c.src = d.src.trim().slice(0, 40);
  if (Number.isInteger(d.dc) && d.dc >= 1 && d.dc <= 30) c.dc = d.dc; if (Number.isInteger(d.ft) && d.ft >= 5 && d.ft <= 60) c.ft = d.ft;
  const also = (Array.isArray(d.also) ? d.also : []).filter(x => LIST.includes(x) && x !== name && x !== 'prone').slice(0, 3); if (also.length) c.also = also;
  if (d.again === true && ABIL.includes(d.save) && c.dc) Object.assign(c, { save: d.save, again: true });
  if (d.brief === true) c.brief = true; else if (['own', 'by'].includes(d.lasts) && (d.lasts === 'own' || c.by)) c.lasts = d.lasts; else if (c.again && LIST.includes(d.then) && d.then !== name && d.then !== 'prone') c.then = d.then;   // MD-166
  return [name, c];
}
/** What the words of an attack put on whoever it hits: {grapple: {dc, also, one}} at once, {cond, again} on a failed save. */
export function fromRider(text, hasSave) {
  const s = String(text || ''), o = {}, m = /\bgrappled \(escape DC (\d+)\)/i.exec(s);
  if (m) o.grapple = { dc: +m[1], also: /\brestrained\b[^.]*until|until this grapple ends, the (?:target|creature) is restrained/i.test(s) ? ['restrained'] : [], one: /already (?:constricting|grappling)|can't [^.]*\b(?:another target|other targets)/i.test(s) };
  if (!hasSave) return o;
  const c = /saving throw[^.]*? (?:or|and) (?:be|become) (poisoned|paralyzed|stunned|blinded|frightened|restrained|petrified|unconscious)\b/i.exec(s) || /On a failed save, [^.]*\bis (restrained|paralyzed|poisoned|stunned|blinded)\b/i.exec(s);
  if (c) { o.cond = c[1].toLowerCase(); if (/can repeat the saving throw at the end of each of its turns/i.test(s)) o.again = true; }
  return o;
}
const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
/** Whom the words of an attack leave alone, though it hit: elves and the undead by a ghoul's claws, whoever is no humanoid by a werewolf's bite, the large by a mouther's. `who`: {kind: 'humanoid', species: 'Wood Elf', size: 'Medium'}; what is not known spares nobody. */
export function spared(text, who = {}) {
  const s = String(text || ''), kind = String(who.kind || '').toLowerCase(), not = /^If the target is a creature other than ([^,]+),/i.exec(s);
  const folk = `${kind} ${String(who.species || '').toLowerCase().replace(/half-?\s?elf/, '').replace(/drow/, 'elf')}`;   // a half-elf is no elf here
  if (not) return not[1].toLowerCase().split(/\s+/).some(w => !/^(an?|or)$/.test(w) && new RegExp(`\\b${w}\\b`).test(folk));
  if (/^If the target is a humanoid,/i.test(s)) return !!kind && kind !== 'humanoid';
  const upTo = /^If the target is (?:a |an )?(\w+) or smaller\b/i.exec(s), at = SIZES.indexOf(String(who.size || '').toLowerCase()); return !!upTo && at > SIZES.indexOf(upTo[1].toLowerCase()) && SIZES.includes(upTo[1].toLowerCase());
}
/** An attack whose words say it cannot be made on another while its grapple holds somebody. */
export const onlyOne = rider => /\bgrappled\b[\s\S]*can't [^.]*\banother target/i.test(String(rider || ''));
/** Does this mark still hold? Only a grapple by somebody can end by itself: `near(ft)` says the holder is up and within reach, `theirs()` lists the holder's marks. */
export const holds = (name, c, near, theirs) => name !== 'grappled' || !c.by || (near(c.ft || 5) && !theirs().some(n => LOST.includes(n)));
/** A save repeated at the end of each turn, as a turn begins (`own`: the creature's): begun with its turn, `due` when it is over. Null: it ends here (`brief`: until the start of its next turn; `lasts`: until the end of the next turn of its 'own', or of whoever did it, 'by': `theirs`). */
export const nextTurn = (c, own, name, theirs) => { if (c.brief) return own ? null : c; if (c.lasts) return (c.lasts === 'own' ? own : theirs) ? { ...c, on: true } : c.on ? null : c; if (!c.again) return c; if (own) return { ...c, on: true }; if (!c.on) return c; const { on: _, ...rest } = c; return { ...rest, due: true }; };

/** The condition that leaves a creature without actions, or ''. `conds` = names in lower case. */
export const helpless = conds => conds.find(c => LOST.includes(c)) || '';
/** Out cold: Strength and Dexterity saves fail by themselves. */
export const failsSave = conds => conds.some(c => OUT.includes(c));
/** The 2014 rules' exhaustion: from 2 on the speed is halved, at 5 it is 0 (from 3 on attacks have disadvantage, below). */
const lame = (exh, speed) => { const sp = speed || 30; return exh >= 5 ? 1000 : exh >= 2 ? sp - Math.floor(sp / 2) : 0; };
/** Feet of speed lost: all of it when held; else exhaustion's, and 10 when `slowed` by a spell. */
export const speedLost = (conds, exh, speed, slowed) => conds.some(c => HELD.includes(c)) ? 1000 : lame(exh, speed) + (slowed ? 10 : 0);
/** Standing up from prone costs half the speed. */
export const standFt = (speed, exh) => Math.floor(Math.max(0, (speed || 30) - lame(exh, speed)) / 2);

/** Somebody who lies dying is unconscious and prone. `far`: the attacker is not next to them. */
export const dyingEdges = (name, far) => ({ adv: [`${name} is unconscious`], dis: far ? ['lying down, and not next to you'] : [] });
/** Advantage and disadvantage of an attack that come from conditions: {adv: [why], dis: [why]}.
    me = {name, conds, prone, exh, tight}; it = {name, conds, prone, tight} (tight: squeezed into a small space); near = the two are within 5 ft, null when one of them is not on the map. */
export function edges(me, it, near) {
  const adv = [], dis = [], of = (list, c, name, why) => { if (list.includes(c)) why.push(`${name} is ${c}`); };
  for (const c of ['blinded', 'poisoned', 'restrained', 'frightened']) of(me.conds, c, me.name, dis); of(me.conds, 'invisible', me.name, adv);
  for (const c of ['blinded', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious']) of(it.conds, c, it.name, adv); of(it.conds, 'invisible', it.name, dis);
  if (it.prone && near !== null) (near ? adv : dis).push(`${it.name} is prone${near ? '' : ', and not next to you'}`);
  if (me.prone) dis.push(`${me.name} is prone`);
  if (it.tight) adv.push(`${it.name} is squeezed in`); if (me.tight) dis.push(`${me.name} is squeezed in`);
  if (me.exh >= 3) dis.push(`${me.name} is exhausted`);
  return { adv, dis };
}
/** No condition has a value here. */
/** What being swallowed does (MD-186). */
export const INSIDE = ['blinded', 'restrained'];
export const VALUED = [], toll = () => 0, turnStart = () => null;
export const leaves = () => ({});
