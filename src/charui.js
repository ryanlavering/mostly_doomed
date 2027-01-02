// Characters tab of the bag panel (spike stage 3, docs/design/characters-spike.md, mock-ups 1 to 3): the store ops, the card list, the Sheet view and the edit form.
// Everything draws into one container; the bag, save and DOM helpers come in through mountCharacters so this file knows nothing about the rest of the app.
import { gi } from './art/icons.js';
import { lessOne, usedUp, flatHpOf, castingAbility, spellEntries, listedSpells, ABILITIES, ABILITY_NAMES, HIT_DICE, LIMITS, trimLog, SHEETS, ALIGNMENT_NAMES, ALIGNMENT_LINES, ALIGNMENTS, normalizeCharacter, newCharacter, scoreOf, modOf, profOf, levelOf, levelUpReady, passivePerception, initiativeBonus,
  skillLevel, saveProficient, diaryDiff, levelSpellLines, sheetRolls, spellLimits, signed, hpGuide, changeHp, deathOf, deathSave, deathDamage, deathText, atZeroHp, levelUp, applyAsi, slotMax, speedOf, slotsUsed, slotsLeft, hasSlots, slotFor, casterKind, hitDiceLeft, libraryAdd, librarySearch, useItem, healingDice, traitsForSpecies, xpForNext, classRules, proficiencyReport, rulesOf } from './characters.js';
import { CONDITIONS, cleanConds, toggleCond, speedAdvice } from './dmkit.js';
import { TRAITS, SWITCHES, traitFits } from './traits.js';
import { effectsOf } from './effects.js';
import { acOf, speedBonusOf } from './armor.js';
import { handsOf } from './weapons.js';
import { startItems, startSpells, needsKit } from './startkit.js';
import { magicOf, attunedCount, ATTUNE_MAX } from './magicitems.js';
import { poolsOf, restPools } from './resources.js';
import { featureIdsOf, featureListOf, subclassesFor, subclassOf, choicesDue } from './rules.js';
import { COINS, COIN_CP, addCoins, spend, earn, exchange, formatCopper, formatPurse, sellPrice } from './economy.js';
import { randomName } from './names.js';
import { LEANINGS, STANDARD_ARRAY, POINT_BUY, pointBuyCost, diceRule, rollScore, arrayByLeaning, randomOption, pickAlignment, quickCharacter } from './creator.js';
import { genBackstory, renderBackstory } from './backstory.js';
import { offerUndo, showNote } from './undotoast.js';
import { rulesetOf } from './rulesets/index.js';
import { charCard } from './game/charcard.js';
import { keepCharacter, mayKeep } from './table/party.js';
import { expandedNames, TERRAINS } from './spellgrants.js';
import { itemIcon, ITEM_ICONS, ITEM_LABELS } from './itemicons.js';

/* The store: every change to a character goes through here so it is validated, logged when it should be, and saved. */
export function makeCharOps({ getBag, save, slug, uniqueId, uniqueName }) {
  let seq = 0;
  const list = () => getBag().characters;
  const find = id => list().find(c => c.id === id) || null;
  const put = (id, next) => { const k = list().findIndex(c => c.id === id); list()[k] = next; save(); };
  return {
    list, find,
    create(name, system = '5e') {
      const c = newCharacter(uniqueName(list().map(x => x.name), String(name || '').trim().slice(0, LIMITS.name) || 'New character'), system);
      c.id = uniqueId(slug(c.name, 'character'), new Set(list().map(x => x.id)));
      list().push(c); save(); return c.id;
    },
    /** Apply a patch (a key set to undefined is removed). The result is validated as a whole; an invalid result changes nothing and returns the reasons. */
    edit(id, patch) {
      const cur = find(id); if (!cur) return { ok: false, errors: ['No such character'] };
      const next = { ...structuredClone(cur), ...structuredClone(patch) };
      for (const k of Object.keys(patch)) if (patch[k] === undefined) delete next[k];
      const r = normalizeCharacter(next);
      if (!r || r.dropped.length) return { ok: false, errors: r ? r.dropped : ['Not a valid character'] };
      put(id, r.character);
      if ('notes' in patch && (cur.notes || '') !== (r.character.notes || '')) { const d = diaryDiff(cur.notes, r.character.notes); if (d) this.event(id, 'note', d.text, { kind: 'diary', add: d.add, del: d.del }); }   // Notes is the durable freeform log: an edit leaves the first snippet of what changed (owner 2026-12-16, PD-321)
      return { ok: true };
    },
    rename(id, name) { name = String(name || '').trim().slice(0, LIMITS.name); const c = find(id); if (!c || !name) return false; return this.edit(id, { name: uniqueName(list().filter(x => x !== c).map(x => x.name), name) }).ok; },
    /** Undo support for removals (owner rule: every destructive change has a way back): a copy of the character, its place in the list and the bag sets that pointed at it. */
    snapshot(id) { const k = list().findIndex(c => c.id === id); return k < 0 ? null : { c: structuredClone(list()[k]), k, sets: getBag().sets.filter(st => st.character === id).map(st => st.id ?? st) }; },
    restore(snap) { if (!snap) return false; const k = list().findIndex(c => c.id === snap.c.id); if (k >= 0) list()[k] = snap.c; else list().splice(Math.min(snap.k, list().length), 0, snap.c);
      for (const st of getBag().sets) if (snap.sets.includes(st.id ?? st)) st.character = snap.c.id; save(); return true; },
    remove(id) { const k = list().findIndex(c => c.id === id); if (k < 0) return false; list().splice(k, 1); for (const st of getBag().sets) if (st.character === id) delete st.character; save(); return true; },
    move(id, to) { const a = list(), k = a.findIndex(c => c.id === id); if (k < 0) return false; to = Math.max(0, Math.min(a.length - 1, to)); const [x] = a.splice(k, 1); a.splice(to, 0, x); save(); return true; },
    /** Damage, heal or set current HP (kind 'damage' | 'heal' | 'set'); one `hp` line in the character log. */
    hp(id, kind, n) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      let took = n;
      if (c.form && kind !== 'set' && Number.isInteger(n) && n >= 0) {   // MD-52: in a beast's form damage and healing go to the beast; what is left over when it falls carries on to the druid (SRD)
        const f = c.form, cur = kind === 'heal' ? Math.min(f.max, f.hp + n) : Math.max(0, f.hp - n); took = kind === 'heal' ? 0 : Math.max(0, n - f.hp);
        this.event(id, 'hp', `${f.name} form ${kind === 'heal' ? 'healed ' + (cur - f.hp) : 'took ' + (f.hp - cur)} (${cur}/${f.max})`, { kind, n, form: f.name, cur, max: f.max });
        if (cur > 0) { c.form = { ...f, hp: cur }; const k = Object.keys(c.active || {}).find(x => x.startsWith('conc:')); save(); return { ok: true, hp: c.hp, death: c.death || null, conc: k && kind === 'damage' && n > 0 ? { spell: k.slice(5), dc: Math.max(10, Math.floor(n / 2)) } : null, relentless: false, took: 0 }; }
        delete c.form; this.event(id, 'trait', `The ${f.name} form ends${took ? `: ${took} damage carries over` : ''}`, { form: f.name });
        if (!took) { save(); return { ok: true, hp: c.hp, death: c.death || null, conc: null, relentless: false, took: 0 }; }
        n = took;
      }
      const r = changeHp(c, kind, n); if (r.error) return { ok: false, errors: [r.error] };
      const from = c.hp.cur ?? c.hp.max;
      const relentless = kind === 'damage' && from > 0 && r.hp.cur <= 0 && n - from < c.hp.max && poolsOf(c).some(p => p.id === 'relentless' && p.left > 0);   // Half-Orc: 1 HP instead of 0, once per long rest, unless the blow kills outright (what is left over reaches the maximum)
      if (relentless) { r.hp = { ...r.hp, cur: 1 }; c.pools = { ...(c.pools || {}), relentless: 1 }; }
      c.hp = r.hp; this.event(id, 'hp', `${kind === 'set' ? 'HP set to ' + r.hp.cur : (kind === 'damage' ? 'Took ' : 'Healed ') + Math.abs(r.hp.cur - from)} (${r.hp.cur}/${r.hp.max})`, { kind, n, from, cur: r.hp.cur, max: r.hp.max });
      if (relentless) this.event(id, 'trait', 'Relentless Endurance: 1 HP instead of 0', { pool: 'relentless' });
      if (from === 0 && r.hp.cur > 0 && c.death) { delete c.death; this.event(id, 'death', 'Death saves cleared (back above 0 HP)', { clear: true }); }   /* any healing clears the tally */
      else if (from === 0 && kind === 'damage' && n > 0 && !deathOf(c).dead) { c.death = deathDamage(c); const d = deathOf(c); this.event(id, 'death', `Damage at 0 HP: a failure (${deathText(d)})`, { damage: true, death: c.death }); }   /* damage at 0 HP is a failure */
      let conc = null; { const k = Object.keys(c.active || {}).find(x => x.startsWith('conc:'));   // damage while concentrating: a Constitution save, DC 10 or half the damage; at 0 HP it simply ends
        if (k && kind === 'damage' && n > 0) { if (r.hp.cur <= 0) { const a2 = { ...c.active }; delete a2[k]; c.active = Object.keys(a2).length ? a2 : undefined; if (!c.active) delete c.active; this.event(id, 'conc', `Concentration on ${k.slice(5)} ended (0 HP)`, { ended: k.slice(5) }); } else conc = { spell: k.slice(5), dc: Math.max(10, Math.floor(n / 2)) }; } }
      save(); return { ok: true, hp: r.hp, death: c.death || null, conc, relentless, took };
    },
    /** A death save from its natural d20 and total (only at 0 HP). A natural 20 brings the character back at 1 HP. One `death` line in the log. */
    deathSave(id, nat, total) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] }; if (!atZeroHp(c)) return { ok: false, errors: ['Death saves are only for 0 HP'] };
      const r = deathSave(c, nat, total === undefined ? nat : total); if (r.error) return { ok: false, errors: [r.error] };
      if (r.outcome === 'revive') { delete c.death; c.hp = { max: c.hp.max, cur: 1 }; } else c.death = r.death;
      const d = deathOf(c), tail = r.outcome === 'revive' ? 'natural 20: back at 1 HP' : r.outcome === 'dead' ? 'dead' : r.outcome === 'stable' ? 'stable' : deathText(d);
      this.event(id, 'death', `Death save ${total === undefined ? nat : total}: ${({ success: 'success', fail: 'failure', 'crit-fail': 'natural 1, two failures', stable: 'success', dead: 'failure', revive: 'natural 20' })[r.outcome]} (${tail})`, { nat, total, outcome: r.outcome }); save();
      return { ok: true, outcome: r.outcome, death: c.death || null, text: tail };
    },
    /** Set the tally by hand (a table ruling). s and f are 0 to 3; one `death` line in the log. */
    deathSet(id, s, f, stable) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const next = { s: Math.max(0, Math.min(3, s | 0)), f: Math.max(0, Math.min(3, f | 0)), stable: !!stable };
      if (!next.s && !next.f && !next.stable) delete c.death; else c.death = { ...next, stable: next.f < 3 && (next.s >= 3 || next.stable) };
      this.event(id, 'death', `Death saves set by hand: ${deathText(deathOf(c))}`, { manual: true, death: c.death || null }); save(); return { ok: true, death: c.death || null };
    },
    /** Turn a condition on or off (Frightened, Poisoned...); one `cond` line in the log. */
    setCondition(id, name, on) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      name = String(name || '').trim(); if (!name) return { ok: false, errors: ['Name the condition'] };
      const before = cleanConds(c.conditions), next = toggleCond(before, name, on); if (next.length === before.length && next.every((x, i) => x === before[i])) return { ok: true, conditions: next };
      c.conditions = next; const now = next.some(x => x.toLowerCase() === name.toLowerCase()); this.event(id, 'cond', `${name} ${now ? 'on' : 'off'}`, { name, on: now }); return { ok: true, conditions: next };
    },
    /** Exhaustion level 0 to 6 (SRD 5.1): 0 removes the Exhausted condition; level 6 is death (advisory). One `cond` line in the log. */
    setExhaustion(id, n) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] }; n = Math.max(0, Math.min(6, n | 0));
      const had = Number.isInteger(c.exhaustion) ? c.exhaustion : cleanConds(c.conditions).some(x => x.toLowerCase() === 'exhausted') ? 1 : 0; if (had === n) return { ok: true, level: n };
      const conds = toggleCond(cleanConds(c.conditions), 'Exhausted', n > 0); const patch = { conditions: conds }; if (n > 0) patch.exhaustion = n;
      const r = this.edit(id, patch); if (!r.ok) return r; if (n === 0 && find(id).exhaustion !== undefined) delete find(id).exhaustion;
      this.event(id, 'cond', n ? `Exhaustion level ${n}` : 'Exhaustion cleared', { name: 'Exhausted', on: n > 0, level: n }); return { ok: true, level: n };
    },
    /** The slot level a cast of `spellLevel` would spend (the lowest free one at or above it), or null. Spends nothing. */
    peekSlot(id, spellLevel, at) { const c = find(id); return c && hasSlots(c) ? (at >= spellLevel && at <= 9 && slotsLeft(c)[at - 1] > 0 ? at : slotFor(c, spellLevel) || null) : null; },
    /** Sorcery points (SRD 5.1 Flexible Casting): 'slot' makes a slot of `level` (1-5) for 2/3/5/6/7 points; 'points' burns a free slot for its level in points. */
    convertSorcery(id, how, level) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] }; const p = poolsOf(c).find(x => x.id === 'sorcery'); if (!p) return { ok: false, errors: ['No sorcery points'] };
      const COST = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 }; if (!COST[level]) return { ok: false, errors: ['Levels 1 to 5'] };
      if (how === 'slot') { if (p.left < COST[level]) return { ok: false, errors: [`Needs ${COST[level]} sorcery points`] }; if (!(slotsUsed(c)[level - 1] > 0)) return { ok: false, errors: [`No spent level ${level} slot to refill`] };
        const a = this.setPoolUsed(id, 'sorcery', p.used + COST[level]); if (!a.ok) return a; return this.setSlotsUsed(id, level, slotsUsed(find(id))[level - 1] - 1, `Created (${COST[level]} sorcery points)`); }
      if (how === 'points') { const max = slotMax(c)[level - 1]; if (!(max > 0) || slotsUsed(c)[level - 1] >= max) return { ok: false, errors: [`No free level ${level} slot`] };
        const a = this.setSlotsUsed(id, level, slotsUsed(c)[level - 1] + 1, `Burned (${level} sorcery points)`); if (!a.ok) return a; return this.setPoolUsed(id, 'sorcery', Math.max(0, p.used - level)); }
      return { ok: false, errors: ['slot or points'] };
    },
    /** Start concentrating on a spell (ends the previous one); name '' ends it. The switch is `active['conc:<spell>']`. Returns the spell that ended, if any. */
    setConcentration(id, name) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const act = { ...(c.active || {}) }, prev = Object.keys(act).find(k => k.startsWith('conc:')); if (prev) delete act[prev];
      const key = name ? 'conc:' + String(name).slice(0, 34) : null; if (key) act[key] = true;
      const r = this.edit(id, { active: act }); if (!r.ok) return r;
      const ended = prev && prev !== key ? prev.slice(5) : null;
      if (key && key !== prev) this.event(id, 'conc', `Concentrating on ${name}${ended ? ` (${ended} ended)` : ''}`, { spell: name, ended });
      else if (!key && prev) this.event(id, 'conc', `Concentration on ${prev.slice(5)} ended`, { ended: prev.slice(5) });
      return { ok: true, ended };
    },
    /** Spend or give back a class resource (Rage, Ki, Second Wind...): set `used` (clamped to 0..max); one `pool` line in the log. */
    setPoolUsed(id, pool, used) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] }; const p = poolsOf(c).find(x => x.id === pool); if (!p) return { ok: false, errors: ['No such resource'] };
      const n = Math.max(0, Math.min(p.max, used | 0)); if (n === p.used) return { ok: true, left: p.max - n };
      const next = { ...(c.pools || {}) }; if (n) next[pool] = n; else delete next[pool];
      const r = this.edit(id, { pools: Object.keys(next).length ? next : undefined }); if (!r.ok) return r;
      this.event(id, 'pool', `${n > p.used ? 'Spent' : 'Got back'} ${p.name}: ${p.max - n}${p.unit ? ' ' + p.unit : ''} of ${p.max} left`, { pool, from: p.used, to: n }); return { ok: true, left: p.max - n };
    },
    /** An innate spell's once-per-long-rest use (PD-324): spends the pool; `none` when it is already spent (the caller only warns). */
    castInnate(id, pool, name) { const c = find(id), p = c && poolsOf(c).find(x => x.id === pool); if (!p) return null; if (p.left < 1) return { ok: true, none: true, left: 0 }; const r = this.setPoolUsed(id, pool, p.used + 1); return r.ok ? { ok: true, left: p.left - 1 } : null; },
    /** Add XP (0 or more); one `xp` line in the log. */
    addXp(id, n) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      if (!Number.isInteger(n) || n < 0 || n > 9999999) return { ok: false, errors: ['XP must be a whole number, 0 or more'] };
      c.xp = (c.xp || 0) + n; this.event(id, 'xp', `+${n} XP (total ${c.xp})`, { n, total: c.xp }); return { ok: true, xp: c.xp };
    },
    /** Apply a level-up with the hit-die roll (null = average). Final once applied; one `level` line in the log. */
    levelUp(id, roll, asi) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const r = levelUp(c, roll); if (r.error) return { ok: false, errors: [r.error] };
      const a = asi && r.asi ? applyAsi(r.character, asi) : null; if (a && a.error) return { ok: false, errors: [a.error] };
      const need = ((SHEETS[c.system || '5e'] || SHEETS['5e']).xp || [])[r.level - 1]; const e = this.edit(id, { level: r.level, hp: r.character.hp, ...(a ? { stats: a.character.stats } : {}), ...(need !== undefined && (c.xp || 0) < need ? { xp: need } : {}) });   /* round 11: levelling up brings XP up to that level's threshold */ if (!e.ok) return e;
      this.event(id, 'level', `Level ${r.level}: +${r.gain} HP (${r.usedAverage ? 'average' : 'rolled ' + roll})${a ? ', ' + a.changes.join(' ') : r.asi ? ', ability score increase due' : ''}`, { level: r.level, gain: r.gain, roll: r.usedAverage ? null : roll }); return { ok: true, ...r };
    },
    /** Spell slots and rests (owner 2026-12-12). A slot is spent or given back one at a time; every change is one `slot` line in the log. Slots never block: with none left the caller only warns. */
    setSlotsUsed(id, level, used, why) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const max = slotMax(c)[level - 1]; if (!(level >= 1 && level <= 9) || !(max > 0)) return { ok: false, errors: ['No slots at that level'] };
      const u = { ...((c.slots && c.slots.used) || {}) }, n = Math.max(0, Math.min(max, used | 0)), from = slotsUsed(c)[level - 1]; if (n === from) return { ok: true, level, left: max - n };
      if (n) u[level] = n; else delete u[level];
      const r = this.edit(id, { slots: { ...(c.slots || {}), used: u } }); if (!r.ok) return r;
      this.event(id, 'slot', `${why || (n > from ? 'Spent' : 'Gave back')} a level ${level} slot (${max - n} of ${max} left)`, { level, from, to: n }); return { ok: true, level, left: max - n };
    },
    /** The slot a spell of this level would use, spent. null when none is left. */
    castSpell(id, spellLevel, name, at) {   // at: the slot level the player chose (only when one is free and not below the spell's level)
      const c = find(id); if (!c || !(spellLevel >= 1) || !hasSlots(c)) return null;
      const lv = at >= spellLevel && at <= 9 && slotsLeft(c)[at - 1] > 0 ? at : slotFor(c, spellLevel); if (!lv) return { none: true };
      const r = this.setSlotsUsed(id, lv, slotsUsed(c)[lv - 1] + 1, `Cast ${name || 'a spell'}: spent`); return r.ok ? { level: lv, left: r.left, upcast: lv > spellLevel } : null;
    },
    /** A rest. kind 'short' | 'long'. Returns a plain-words summary of what came back (the screen shows it and offers Undo from a snapshot). */
    rest(id, kind) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] }; const long = kind === 'long', bits = [], patch = {};
      if (hasSlots(c) && (long || casterKind(c) === 'pact') && slotsUsed(c).some(n => n)) { patch.slots = { ...(c.slots || {}), used: {} }; bits.push(casterKind(c) === 'pact' ? 'pact slots' : 'spell slots'); }
      if (long && c.hp && (c.hp.cur ?? c.hp.max) < c.hp.max) { const S = SHEETS[rulesOf(c)], n = S && S.nightHp ? S.nightHp(c) : Infinity, cur = Math.min(c.hp.max, (c.hp.cur ?? c.hp.max) + n); patch.hp = { max: c.hp.max, cur }; bits.push(n < Infinity ? `${cur - (c.hp.cur ?? c.hp.max)} HP` : 'HP'); }
      if (long && (c.hdUsed || 0) > 0) { const give = Math.max(1, Math.floor(levelOf(c) / 2)); patch.hdUsed = Math.max(0, c.hdUsed - give); bits.push(`${c.hdUsed - patch.hdUsed} hit dice`); }
      const its = (c.items || []).map(i => ((i.recharge === 'long' && long) || i.recharge === 'short') && Number.isInteger(i.usesMax) && (i.uses ?? i.usesMax) < i.usesMax ? { ...i, uses: i.usesMax } : i), nItems = its.filter((i, k) => i !== c.items[k]).length;
      if (nItems) { patch.items = its; bits.push(nItems === 1 ? '1 item' : nItems + ' items'); }
      if (Object.keys(c.active || {}).some(k => k.startsWith('up:'))) patch.active = Object.fromEntries(Object.entries(c.active).filter(([k]) => !k.startsWith('up:')));   // a remembered upcast does not survive a rest
      { const rp = restPools(c, kind); if (rp) { patch.pools = Object.keys(rp.pools).length ? rp.pools : undefined; bits.push(rp.restored.join(', ')); } }
      if (c.death) { delete c.death; bits.push('death saves'); }
      if (c.form) { patch.form = undefined; bits.push('own shape'); }
      const exLv = long && Number.isInteger(c.exhaustion) ? c.exhaustion : (long && cleanConds(c.conditions).some(x => x.toLowerCase() === 'exhausted') ? 1 : 0);
      if (Object.keys(patch).length) { const r = this.edit(id, patch); if (!r.ok) return r; }
      if (exLv) { this.setExhaustion(id, exLv - 1); bits.push('1 exhaustion level'); }
      const text = `${((SHEETS[rulesOf(c)] || {}).rests || {})[kind]?.[0] || (long ? 'Long rest' : 'Short rest')}: ${bits.length ? bits.join(', ') + ' back' : 'nothing to restore'}`; this.event(id, 'rest', text, { kind, restored: bits });
      return { ok: true, text, restored: bits };
    },
    /** Spend a hit die on a short rest: `roll` is the die result; heals roll + Con modifier (at least 1), never past max. */
    spendHitDie(id, roll) {
      const c = find(id); if (!c || !c.hp) return { ok: false, errors: ['No such character'] }; if (hitDiceLeft(c) <= 0) return { ok: false, errors: ['No hit dice left'] };
      const heal = Math.max(1, (roll | 0) + modOf(c, 'con')), cur = c.hp.cur ?? c.hp.max, to = Math.min(c.hp.max, cur + heal);
      const r = this.edit(id, { hdUsed: (c.hdUsed || 0) + 1, hp: { max: c.hp.max, cur: to } }); if (!r.ok) return r;
      this.event(id, 'rest', `Spent a hit die: healed ${to - cur} (${to}/${c.hp.max})`, { kind: 'hitdie', roll, from: cur }); return { ok: true, healed: to - cur };
    },
    /** What the table needs to offer Hit Dice on a short rest (PD-373): dice left (0 without a hit die), the die size, current and maximum HP. */
    hitDice(id) { const c = find(id); return c && c.hp ? { name: c.name, die: c.hitDie || 0, left: c.hitDie ? hitDiceLeft(c) : 0, cur: c.hp.cur ?? c.hp.max, max: c.hp.max } : null; },
    /** Items (stage 6). Every change goes through edit() so the whole character is validated; the bag-wide library remembers each saved item. */
    addItem(id, item) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const it = { id: 'i' + Date.now().toString(36) + (seq++).toString(36), name: String(item.name || '').trim(), type: item.type || 'generic', uses: item.uses === undefined ? null : item.uses, equipped: !!item.equipped, ...(item.recharge === 'short' || item.recharge === 'long' ? { recharge: item.recharge, ...(Number.isInteger(item.usesMax) ? { usesMax: item.usesMax } : {}) } : {}), ...(item.notes ? { notes: item.notes } : {}) };
      if (Number.isInteger(item.cost) && item.cost >= 0) it.cost = item.cost;   // list price in copper (economy)
      if (!it.name) return { ok: false, errors: ['An item needs a name'] };
      const r = this.edit(id, { items: [...(c.items || []), it] }); if (!r.ok) return r;
      getBag().itemLibrary = libraryAdd(getBag().itemLibrary, it); this.event(id, 'item', `Added ${it.name}`, { kind: 'add', item: it.id }); return { ok: true, item: it };
    },
    /** Money (v5.0 economy). Each op is one `coin` log line; the UI offers Undo with snapshot/restore. */
    coin(id, coin, n) {   // a manual change of one coin kind (loot, a tip, a fine): no change is made
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const r = addCoins(c.purse, coin, n); if (!r.ok) return { ok: false, errors: [r.error] };
      const e = this.edit(id, { purse: r.purse }); if (!e.ok) return e; this.event(id, 'coin', `${n >= 0 ? 'Gained' : 'Spent'} ${Math.abs(n)} ${coin}`, { kind: 'coin', coin, n }); return { ok: true, purse: r.purse };
    },
    swap(id, from, to, n) {   // exchange coins at the SRD rates
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const r = exchange(c.purse, from, to, n); if (!r.ok) return { ok: false, errors: [r.error] };
      const e = this.edit(id, { purse: r.purse }); if (!e.ok) return e; this.event(id, 'coin', `Exchanged ${n} ${from} for ${r.got} ${to}`, { kind: 'swap', from, to, n }); return { ok: true, purse: r.purse, got: r.got };
    },
    /** Buy an item: pays `cp` copper (change comes back), adds the item with its list price. free:true adds it without paying (found, gifted). */
    buy(id, item, cp, opts = {}) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      let purse = c.purse, paid = null;
      if (!opts.free) { const r = spend(c.purse, cp); if (!r.ok) return { ok: false, errors: [r.error] }; purse = r.purse; paid = r; }
      const a = this.addItem(id, { ...item, cost: cp }); if (!a.ok) return a;
      const e = this.edit(id, { purse }); if (!e.ok) return e;
      this.event(id, 'coin', opts.free ? `Took ${item.name} (free)` : `Bought ${item.name} for ${formatCopper(cp)}`, { kind: 'buy', item: a.item.id, cp }); return { ok: true, item: a.item, purse, paid };
    },
    /** Sell an item for half its list price (or `cp` if given); the item leaves the sheet and the coins arrive as gp, sp, cp. */
    sell(id, itemId, cp) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] };
      const it = (c.items || []).find(i => i.id === itemId); if (!it) return { ok: false, errors: ['No such item'] };
      const price = Number.isInteger(cp) ? cp : sellPrice(it.cost || 0), r = earn(c.purse, price); if (!r.ok) return { ok: false, errors: [r.error] };
      const e = this.edit(id, { items: c.items.filter(i => i.id !== itemId), purse: r.purse }); if (!e.ok) return e;
      this.event(id, 'coin', `Sold ${it.name} for ${formatCopper(price)}`, { kind: 'sell', cp: price }); return { ok: true, price, purse: r.purse };
    },
    /** PD-365: the table registers a guard here ({check(c, item, patch) -> {ok, why, commit}, dropped(id) -> ids}) so a weapon drawn or put away on the sheet during that character's fight follows the table's rule. The sheet never imports table code. */
    handGuard: null,
    setHandGuard(g) { this.handGuard = g || null; },
    editItem(id, itemId, patch) {
      let c = find(id); if (!c) return { ok: false, errors: ['No such character'] }; const cur = (c.items || []).find(i => i.id === itemId); if (!cur) return { ok: false, errors: ['No such item'] };
      const gate = this.handGuard && 'equipped' in patch && !!patch.equipped !== !!cur.equipped ? this.handGuard.check(c, cur, patch) : null;
      if (gate && gate.ok === false) return { ok: false, errors: [gate.why || 'Not now.'] };
      if (gate) c = find(id);   // the guard may have put carried things away: work on the sheet as it is now
      const next = { ...cur, ...patch }; if (patch.notes === '' || patch.notes === undefined && 'notes' in patch) delete next.notes; if (!next.recharge) { delete next.recharge; delete next.usesMax; }
      if (!String(next.name || '').trim()) return { ok: false, errors: ['An item needs a name'] };
      const r = this.edit(id, { items: c.items.map(i => i.id === itemId ? next : i) }); if (r.ok) { getBag().itemLibrary = libraryAdd(getBag().itemLibrary, next); save(); if (gate && gate.commit) gate.commit(); } return r;
    },
    removeItem(id, itemId) {
      const c = find(id); const cur = c && (c.items || []).find(i => i.id === itemId); if (!cur) return { ok: false, errors: ['No such item'] };
      const r = this.edit(id, { items: c.items.filter(i => i.id !== itemId) }); if (r.ok) this.event(id, 'item', `Removed ${cur.name}`, { kind: 'remove', item: itemId }); return r;
    },
    moveItem(id, itemId, dir) {
      const c = find(id); if (!c) return { ok: false, errors: ['No such character'] }; const items = [...(c.items || [])], i = items.findIndex(x => x.id === itemId), j = i + dir; if (i < 0 || j < 0 || j >= items.length) return { ok: false, errors: ['Cannot move there'] };
      [items[i], items[j]] = [items[j], items[i]]; return this.edit(id, { items });
    },
    /** One use of a consumable; one `item` log line that undoUse can reverse. */
    useItem(id, itemId) {
      const c = find(id); const cur = c && (c.items || []).find(i => i.id === itemId); if (!cur) return { ok: false, errors: ['No such item'] };
      const u = useItem(cur); if (u.error) return { ok: false, errors: [u.error] };
      const r = this.edit(id, { items: lessOne(c.items, itemId) }); if (!r.ok) return r; const at = c.items.indexOf(cur), gone = usedUp(u.item);   // MD-288: with its last use it is gone; the log line keeps it for Undo
      const hd = find(id).hp && healingDice(cur); let heal = null;   // no hit points on the sheet yet: nothing to heal
      if (hd) { let t = hd.mod; const rolls = []; for (let k = 0; k < hd.n; k++) { const v = 1 + Math.floor(Math.random() * hd.d); rolls.push(v); t += v; } t = Math.max(0, t); const c2 = find(id), from = c2.hp.cur ?? c2.hp.max, r2 = changeHp(c2, 'heal', t); if (!r2.error) { c2.hp = r2.hp; heal = { from, to: r2.hp.cur, total: t, rolls }; } }
      const e = this.event(id, 'item', `Used ${cur.name} (${cur.uses} → ${u.item.uses})` + (heal ? `, healed ${heal.total} (${hd.n}d${hd.d}${hd.mod ? (hd.mod > 0 ? '+' : '') + hd.mod : ''}: ${heal.rolls.join('+')}${hd.mod ? (hd.mod > 0 ? ' +' : ' ') + hd.mod : ''}) → ${heal.to}/${find(id).hp.max}` : ''), { kind: 'use', item: itemId, before: cur.uses, after: u.item.uses, ...(gone ? { gone: cur, at } : {}), ...(heal ? { heal } : {}) }); return { ok: true, entry: e, item: u.item, ...(heal ? { heal } : {}) };
    },
    undoUse(id, entryId) {
      const c = find(id); const e = c && (c.log || []).find(x => x.id === entryId); if (!e || !e.data || e.data.kind !== 'use' || e.undone) return { ok: false, errors: ['Nothing to undo'] };
      const had = c.items || [], cur = had.find(i => i.id === e.data.item), { gone, at } = e.data; if (!cur && !gone) return { ok: false, errors: ['The item is gone'] };
      const patch = { items: cur ? had.map(i => i.id === cur.id ? { ...i, uses: e.data.before } : i) : [...had.slice(0, at), gone, ...had.slice(at)], log: c.log.map(x => x.id === entryId ? { ...x, undone: true } : x) };
      if (e.data.heal) patch.hp = { ...c.hp, cur: e.data.heal.from };
      const r = this.edit(id, patch); return r;
    },
    /** Undo a use, or the latest HP change; the line stays in the log, flagged undone. */
    undo(id, entryId) {
      const c = find(id); const e = c && (c.log || []).find(x => x.id === entryId); if (!e || e.undone || !e.data) return { ok: false, errors: ['Nothing to undo'] };
      if (e.type === 'item' && e.data.kind === 'use') return this.undoUse(id, entryId);
      if (e.type === 'hp' && Number.isInteger(e.data.from)) {
        const latest = [...c.log].reverse().find(x => x.type === 'hp' && !x.undone); if (!latest || latest.id !== entryId) return { ok: false, errors: ['Only the latest HP change can be undone'] };
        return this.edit(id, { hp: { max: c.hp.max, cur: e.data.from }, log: c.log.map(x => x.id === entryId ? { ...x, undone: true } : x) });
      }
      return { ok: false, errors: ['Nothing to undo'] };
    },
    /** A free-text line from "+ Event". */
    note(id, text) { const t = String(text || '').trim(); if (!t) return { ok: false, errors: ['Write something first'] }; return this.event(id, 'note', t) ? { ok: true } : { ok: false, errors: ['No such character'] }; },
    /** The one writer of character log lines. Newest last; the oldest fall off past the cap. */
    event(id, type, text, data) {
      const c = find(id); if (!c) return null;
      const e = { id: 'e' + Date.now().toString(36) + (seq++).toString(36), t: Date.now(), type, text: String(text).slice(0, 500), ...(data !== undefined ? { data } : {}) };
      c.log = trimLog([...(c.log || []), e]); save(); return e;
    },
  };
}

const initials = c => (c.class ? c.class[0] : c.name[0] || '?').toUpperCase();
const hue = id => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

/** Mount the tab into `root`. Returns {render, ops, view}. */
/** 'AC 18 = Chain mail 16, Shield +2' (or '... (set by hand)') for the pill's tooltip. */
const acWhy = a => `AC ${a.ac}${a.typed ? ' (set by hand)' : ' = ' + a.parts.map((p, i) => i ? `${p.src} ${p.value >= 0 ? '+' : ''}${p.value}` : `${p.src} ${p.value}`).join(', ')}`;
export function mountCharacters({ root, getBag, save, el, slug, uniqueId, uniqueName, setTitle, rollRow = () => false, castSpell = () => false, rollDie = () => false, rollNotation = () => false, packRef = null, designThumb = () => null, rollDesign = () => null, editDesign = () => {}, selected = () => null, select = () => {}, lookups = () => [], openLookup = () => {}, docked = () => false, undock = () => {}, rng = Math.random, confirmDelete = n => confirm(`Delete ${n}?`), listView = null, sheetTop = null, resume = () => false }) {   // PD-476: play.html draws its own list, and adds a short head to the sheet
  const ops = makeCharOps({ getBag, save, slug, uniqueId, uniqueName });
  const view = { mode: 'list', id: null };
  const go = (mode, id = null) => { if (id && resume(mode, id)) return;   /* MD-45: a form left half typed comes back */ if (mode !== 'sheet' && docked()) undock(); if (id !== view.id) { view.sub = 'sheet'; view.editItem = null; view.panel = null; view.lvSpells = null; } if (mode !== 'sheet') view.panel = null; if (mode !== 'create') view.cr = null; view.mode = mode; view.id = id; render(); for (let n = root; n; n = n.parentElement) if (n.scrollTop) n.scrollTop = 0; };   // PD-142.14.4.1.8: a new screen opens at its top
  const btn = (txt, cls, fn) => { const b = el('button', 'btn ' + (cls || ''), txt); b.type = 'button'; b.onclick = fn; return b; };
  const pill = (label, value, extra) => { const p = el('span', 'ch-q' + (extra ? ' ' + extra : '')); if (label) p.append(el('b', '', label)); p.append(document.createTextNode(value)); return p; };

  /* PD-142.14.24/.27: a character's dice design (chooser) and the one selected as the roller (Use) */
  const useLabel = c => selected() === c.id ? 'In use ✓' : 'Use';
  function useBtn(c, cls) { const b = btn(useLabel(c), (cls || '') + (selected() === c.id ? ' on' : ''), e => { select(selected() === c.id ? null : c.id); render(); }); b.classList.add('ch-use'); b.dataset.use = c.id; b.title = selected() === c.id ? 'Rolls are made as this character. Tap to stop.' : 'Roll as this character: their dice design goes on the mat and dock rolls are logged to them'; b.setAttribute('aria-pressed', selected() === c.id); return b; }
  function designPicker(current, onPick, { label = () => 'Dice', made = {}, beforeEdit = () => true } = {}) {
    const row = el('div', 'ch-designs'); row.id = 'chdesigns'; let cur = current || '';
    const box = el('div', 'ch-designbox'), acts = el('div', 'ch-designacts'); box.append(row, acts);
    const paintActs = () => { const roll = btn(made.id ? 'Roll again' : 'Roll random dice', '', () => { const id = rollDesign(label(), made.id); if (!id) return; made.id = cur = id; onPick(id); paint(); }); roll.dataset.act = 'rolldice'; roll.title = 'Make a random set of dice for this character'; acts.replaceChildren(roll);
      if (cur) { const ed = btn('Customize these dice', '', () => { const id = cur; if (beforeEdit()) editDesign(id); }); ed.dataset.act = 'editdice'; ed.title = 'Open these dice in the Design room'; acts.append(ed); } };
    const paint = () => { paintActs(); row.replaceChildren(); const none = el('button', 'ch-dz' + (!cur ? ' on' : ''), 'Default'); none.type = 'button'; none.dataset.d = ''; none.setAttribute('aria-pressed', !cur); none.onclick = () => { cur = ''; onPick(''); paint(); }; row.append(none);
      for (const d of getBag().designs) { const b = el('button', 'ch-dz' + (cur === d.id ? ' on' : '')); b.type = 'button'; b.dataset.d = d.id; b.title = d.name; b.setAttribute('aria-label', 'Dice design ' + d.name); b.setAttribute('aria-pressed', cur === d.id); const t = designThumb(d.id); if (t) b.append(t); b.append(el('small', '', d.name)); b.onclick = () => { cur = d.id; onPick(d.id); paint(); }; row.append(b); } };
    paint(); return box;
  }

  function quickPills(c) {
    const l1 = el('div', 'ch-qs'), l2 = el('div', 'ch-qs');
    if (c.hp) { const p = pill('HP', `${c.hp.cur ?? c.hp.max}/${c.hp.max}`, 'hp'); const f = el('i'); f.style.width = Math.max(0, Math.min(100, 100 * (c.hp.cur ?? c.hp.max) / c.hp.max)) + '%'; p.prepend(f); l1.append(p); }
    if (!c.system || c.system === '5e') { const a = acOf(c, packRef), p = pill('AC', a.ac); p.title = acWhy(a); l1.append(p); } else if (typeof c.ac === 'number') l1.append(pill('AC', c.ac));
    l1.append(pill('Init', signed(initiativeBonus(c))));
    l2.append(pill('Prof', signed(profOf(c))), pill('Perc', passivePerception(c)));
    if (levelUpReady(c)) l2.append(pill('XP', `level ${levelOf(c) + 1} ready`, 'on'));
    return [l1, l2];
  }

  function list() {
    const cs = ops.list().filter(c => !c.temporary); setTitle(`${cs.length} character${cs.length === 1 ? '' : 's'}`);
    const top = el('div', 'ch-top'), sysKeys = Object.keys(SHEETS).filter(k => !SHEETS[k].draft), sysSel = el('select'); sysSel.id = 'chsystem'; sysSel.setAttribute('aria-label', 'Rules system'); for (const k of sysKeys) sysSel.append(new Option(SHEETS[k].name, k));
    const add = () => { const id = ops.create('New character', sysSel.value || '5e'); go('create', id); };
    if (listView) return listView({ root, chars: cs, packRef, open: id => go('sheet', id), add, system: sysKeys.length > 1 ? sysSel : null });
    top.append(btn('+ Add character', 'pri', add)); if (sysKeys.length > 1) top.append(sysSel);
    const cards = cs.map(c => {
      const card = el('div', 'ch-card'); card.dataset.id = c.id; card.dataset.key = 'char:' + c.id; card.tabIndex = 0; card.setAttribute('role', 'button');
      let d = designThumb(c.design || null); if (d) d.classList.add('ch-dthumb'); else { d = el('div', 'ch-die', initials(c)); d.style.background = `radial-gradient(circle at 35% 30%, hsl(${hue(c.id)} 70% 75%), hsl(${hue(c.id)} 55% 40%) 70%)`; }
      const body = el('div', 'ch-body'), nm = el('div', 'ch-nm', c.name);
      nm.append(el('small', '', [c.species, c.class, `lvl ${levelOf(c)}`].filter(Boolean).join(' · ')));
      body.append(nm, ...quickPills(c));
      { const u = useBtn(c, 'ch-usec'); u.onclick = e => { e.stopPropagation(); select(selected() === c.id ? null : c.id); render(); }; u.onkeydown = e => e.stopPropagation(); card.append(d, body, u, el('span', 'ch-go', '›')); } card.onclick = () => go('sheet', c.id);
      card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go('sheet', c.id); } };
      return card;
    });
    root.replaceChildren(top, ...(cards.length ? cards : [el('p', 'ch-empty', 'No characters yet. Add one to keep stats, sheet rolls and traits in the bag.')]));
  }

  /** The character's dice chip beside its name in a heading (the dice are the character on the mat). */
  const withChip = (b, c) => { const d = designThumb(c.design || null); if (d) { d.classList.add('ch-barthumb'); const t = b.querySelector('.ch-t'); if (t) t.prepend(d); }
    if (mayKeep(c) && window.__pdTable) { const row = el('div', 'ch-keep'), k = btn('Keep in my bag', '', () => { if (keepCharacter(window.__pdTable, c.id)) { row.replaceChildren(el('span', '', `${c.name} is among your characters now.`)); row.setAttribute('role', 'status'); } }); k.setAttribute('aria-label', `Keep ${c.name} in my bag`); row.append(el('span', '', 'Made for this game, and gone with it.'), k); b.append(row); }   // MD-265
    return b; };
  function bar(title, back, sub, ...right) { const b = el('div', 'ch-bar'), bk = el('button', 'ch-back', '‹'); bk.type = 'button'; bk.setAttribute('aria-label', 'Back'); bk.onclick = back; const t = el('span', 'ch-t', title); if (sub) t.append(el('small', 'ch-tsub', sub)); b.append(bk, t, ...right); return b; }

  function sheet(c) {
    setTitle(c.name);
    const wrap = el('div', 'ch-sheet'), game = !!sheetTop, later = [];   // the game's sheet: one HP, the head over every tab, the rest under the tabs
    let head = null;
    if (game && !rulesetOf(c).known) {   // rules this version does not know: shown, and left exactly as it is
      wrap.append(charCard(c, { packRef })); root.replaceChildren(bar(c.name, () => go('list'), null), wrap); return; }
    {   // the character's most recent roll, big enough to read at a glance (the "Back to NAME" chip returns here)
      const e = [...(getBag().log || [])].reverse().find(x => x.character === c.id && !/ score · | hit die · /.test(String(x.set || '')));   // creator and level-up die throws are not sheet rolls (PD-142.14.4.1.2)
      if (e) { const chip = el('div', 'ch-last'); chip.id = 'chlast'; const head = el('div', 'ch-lastl');
        head.append(el('span', 'ch-lastn', String(e.set || e.label || e.notation).split(' · ')[0] + (e.quick ? ' ⚡' : '')), el('b', 'ch-lastt', String(e.total)));   // round 14: save-DC lines have a label, not a set name
        chip.append(head); const sub = [e.notation === 'DC' ? '' : e.notation, ...(e.notes || [])].filter(Boolean).join(' · '); if (sub) chip.append(el('small', 'ch-lasts', sub));
        const dtl = e.detail || (e.notation === 'DC' && e.items && e.items[0] && e.items[0].text) || ''; if (dtl) chip.append(el('small', 'ch-lastd', dtl));
        chip.title = 'Last roll for this character'; if (game) later.push(chip); else wrap.append(chip); }
    }
    {   // HP, AC and XP: tap HP or XP to change it (stage 5)
      const r = el('div', 'ch-qs ch-top2'), panel = el('div', 'ch-panel'); panel.hidden = true;
      const amt = el('input'); amt.type = 'number'; amt.min = 0; amt.inputMode = 'numeric'; amt.id = 'chamt'; amt.placeholder = 'amount';
      const msg = el('div', 'ch-hint'); const fresh = () => go('sheet', c.id);
      const open = (kind) => { panel.hidden = panel.dataset.k === kind && !panel.hidden ? true : false; panel.dataset.k = kind; view.panel = panel.hidden ? null : kind;   /* the panel stays open across a damage / heal / XP change so several can be entered in a row */ amt.value = ''; panel.replaceChildren(amt); if (!panel.hidden) setTimeout(() => amt.focus(), 0);   /* decision 3: amount first */
        const act = (t, cls, fn) => panel.append(btn(t, cls, () => { msg.textContent = ''; msg.remove(); const n = amt.value === '' ? NaN : +amt.value; const res = fn(n); if (res && !res.ok) { msg.textContent = res.errors.join('; '); panel.append(msg); } else if (!(res && res.stay)) fresh(); }));
        if (kind === 'hp') { act('Damage', '', n => { const r0 = ops.hp(c.id, 'damage', n); if (r0 && r0.relentless) showNote('Relentless Endurance: 1 HP instead of 0 (back after a long rest).'); if (r0 && r0.ok && r0.conc) showNote(`Concentrating on ${r0.conc.spell}: Constitution save DC ${r0.conc.dc} or it ends.`); return r0; }); { const hb = btn('Damage ½', '', () => 0); hb.remove(); }
          act((c.active && c.active.rage) ? 'Resist ½ (raging)' : 'Resist ½', '', n => { const r0 = Number.isFinite(n) && n >= 0 ? ops.hp(c.id, 'damage', Math.floor(n / 2)) : ops.hp(c.id, 'damage', n); if (r0 && r0.ok && r0.conc) showNote(`Concentrating on ${r0.conc.spell}: Constitution save DC ${r0.conc.dc} or it ends.`); return r0; }); panel.lastChild.title = 'Resistance: take half the damage, rounded down'; panel.lastChild.dataset.act = 'halve';
          act('Heal', '', n => ops.hp(c.id, 'heal', n));   /* decision 3: no highlighted default */ act('Set', '', n => ops.hp(c.id, 'set', n)); }
        else { act('Add XP', 'pri', n => ops.addXp(c.id, n)); if (levelOf(c) < SHEETS[c.system || '5e'].maxLevel) act('Level up…', levelUpReady(c) ? 'pri' : '', () => { view.lvRoll = undefined; go('levelup', c.id); return { ok: true, stay: true }; }); } };
      if (game) head = sheetTop(c, { ops, packRef, again: fresh, hp: () => open('hp'), xp: () => open('xp'), roll: (key, sit) => { const was = (ops.find(c.id) || c).active || {}; if (sit) { const n = { ...((ops.find(c.id) || c).active || {}) }; delete n.adv; delete n.dis; n[sit] = true; ops.edit(c.id, { active: n }); } if (rollRow(c.id, key, 'quick', () => { if (sit) ops.edit(c.id, { active: was }); }) && view.mode === 'sheet') render(); } });
      else { if (c.hp) { const p = pill('HP', `${c.hp.cur ?? c.hp.max} / ${c.hp.max}`, 'hp wide'); p.id = 'chhppill'; p.tabIndex = 0; p.setAttribute('role', 'button'); p.title = 'Tap to take damage or heal'; const f = el('i'); f.style.width = Math.max(0, Math.min(100, 100 * (c.hp.cur ?? c.hp.max) / c.hp.max)) + '%'; p.prepend(f); p.onclick = () => open('hp'); r.append(p); }
      const acr = (!c.system || c.system === '5e') ? acOf(c, packRef) : null;
      if (acr) { const p = pill('AC', acr.ac, 'wide2'); p.id = 'chacpill'; p.title = acWhy(acr); r.append(p); } else if (typeof c.ac === 'number') r.append(pill('AC', c.ac, 'wide2'));
      if (!c.system || c.system === '5e') { const sb = Number.isInteger(c.speed) ? { bonus: 0, parts: [] } : speedBonusOf(c, packRef), sp = pill('Speed', `${speedOf(c) + sb.bonus} ft`, 'wide2'); sp.id = 'chspeed'; sp.title = [c.moves, ...sb.parts.map(x => `${x.src} +${x.value} ft`), ...speedAdvice(c.conditions, c.exhaustion)].filter(Boolean).join(' · '); r.append(sp); if (c.moves) { const mv = pill('Other moves', c.moves, 'wide2'); mv.id = 'chmovespill'; r.append(mv); } }   // card .72
      const nx = xpForNext(c), xp = pill('XP', `${c.xp || 0}${nx ? ' / ' + nx : ''}`, levelUpReady(c) ? 'on wide2' : 'wide2'); xp.id = 'chxppill'; xp.tabIndex = 0; xp.setAttribute('role', 'button'); xp.title = 'Tap to add XP or level up'; xp.onclick = () => open('xp'); r.append(xp); }
      const note = h => { if (game) later.push(h); else wrap.append(h); }, { advice } = head || { advice: rulesetOf(c).head(c, packRef).advice };
      wrap.append(game ? head : r, panel);
      if (advice.armor) {   // slice 4: what the gear says that the number does not
        const h = el('div', 'ch-hint'); h.id = 'chacadv'; h.append(el('span', '', advice.armor.text + ' '));
        if (advice.armor.worked !== null) { const u = btn(`Use worked-out AC (${advice.armor.worked})`, '', () => { if (ops.edit(c.id, { ac: undefined }).ok) go('sheet', c.id); }); u.id = 'chacuse'; h.append(u); }
        note(h); }
      if (advice.other) { const h = el('div', 'ch-hint'); h.id = 'chspeedadv'; h.textContent = advice.other; note(h); } if (view.panel === 'hp' && c.hp || view.panel === 'xp') open(view.panel);
      {   // conditions (round 7: Frightened and Poisoned had nowhere to live): chips for the active ones, a palette to turn more on or off
        const cr = el('div', 'ch-conds'); cr.id = 'chconds'; const act = cleanConds(c.conditions);
        for (const n of act) { const ex = n.toLowerCase() === 'exhausted' ? (c.exhaustion || 1) : 0, ch = el('button', 'ch-chip trait', (ex ? `${n} ${ex}` : n) + ' ✕'); ch.type = 'button'; ch.dataset.cond = n; ch.setAttribute('aria-label', `${n}: tap to remove`); ch.onclick = () => { if (ex) ops.setExhaustion(c.id, 0); else ops.setCondition(c.id, n, false); fresh(); }; cr.append(ch); }
        const more = el('button', 'ch-chip', view.condOpen ? 'Done' : act.length ? '+' : '+ Condition'); more.type = 'button'; more.id = 'chcondmore'; more.setAttribute('aria-label', 'Conditions'); more.onclick = () => { view.condOpen = !view.condOpen; fresh(); }; cr.append(more);
        wrap.append(cr);
        if (view.condOpen) { const pal = el('div', 'ch-chips'); pal.id = 'chcondpal'; for (const n of CONDITIONS) { const on = act.some(x => x.toLowerCase() === n.toLowerCase()), lv = n === 'Exhausted' && on ? (c.exhaustion || 1) : 0, ch = el('button', 'ch-chip' + (on ? ' trait' : ''), lv ? `${n} ${lv}` : n); ch.type = 'button'; ch.dataset.cond = n; ch.setAttribute('aria-pressed', on); ch.onclick = () => { if (n === 'Exhausted') ops.setExhaustion(c.id, on ? (lv >= 6 ? 0 : lv + 1) : 1); else ops.setCondition(c.id, n, !on); fresh(); }; if (n === 'Exhausted') ch.title = 'Exhaustion levels 0 to 6: each tap raises it by one, past 6 clears it. A long rest lowers it by one.'; pal.append(ch); } wrap.append(pal); }
      }
      { const latest = (c.log || []).length && c.log[c.log.length - 1].type === 'hp' ? c.log[c.log.length - 1] : null;   // only while it is the newest thing in the log (a level-up makes it stale)   // PD-142.14.4.1.3: the last HP change can be undone right where it was made
        if (latest && !latest.undone && Number.isInteger(latest.data && latest.data.from)) { const u = el('div', 'ch-undo'); u.id = 'chhpundo'; u.append(el('span', '', latest.text), btn('Undo', '', () => { ops.undo(c.id, latest.id); fresh(); })); note(u); } } }
    if (view.sub === 'notes') { view.sub = 'log'; view.notesOpen = true; }   // the old Notes tab now lives under Notes & log
    const sub = view.sub || 'sheet', tabs = el('div', 'ch-subtabs'); tabs.setAttribute('role', 'tablist');
    for (const [k, t] of [['sheet', 'Sheet'], ...(hasSpellTab(c) ? [['spells', 'Spells']] : []), ['items', `Items${(c.items || []).length ? ' ' + c.items.length : ''}`], ['log', 'Notes & log']]) { const b = el('button', 'ch-subtab' + (sub === k ? ' on' : ''), t); b.type = 'button'; b.dataset.sub = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', sub === k); b.onclick = () => { view.sub = k; view.editItem = null; render(); }; tabs.append(b); }
    wrap.append(tabs);
    if (head && sub === 'sheet') wrap.append(head.body);
    if (sub !== 'sheet') { ({ items: itemsPanel, spells: spellsPanel, notes: notesPanel, log: logPanel })[sub](c, wrap); root.replaceChildren(withChip(bar(c.name, () => go('list'), [c.species, c.class].filter(Boolean).join(' ') + ` · level ${levelOf(c)}${c.temporary ? ' · temporary' : ''}`, useBtn(c), btn('Edit', '', () => go('edit', c.id))), c), wrap); return; }
    const stats = el('div', 'ch-stats');
    for (const a of ABILITIES) { const t = el('div', 'ch-stat'); t.dataset.ab = a; const v = c.stats && c.stats[a], bonus = v && typeof v === 'object' ? (v.bonus || 0) : 0;
      t.append(el('small', '', a), el('b', '', scoreOf(c, a)), el('u', '', bonus ? `${v.base}${signed(bonus)}` : ' '), el('i', '', signed(modOf(c, a)))); stats.append(t); }
    const chips = el('div', 'ch-chips');     chips.append(el('span', 'ch-chip', `Prof ${signed(profOf(c))}`));
    if (c.alignment) { const a = el('span', 'ch-chip', ALIGNMENT_NAMES[c.alignment]); a.title = ALIGNMENT_LINES[c.alignment]; chips.append(a); }
    const derived = featureIdsOf(c), traitIds = [...new Set([...(c.traits || []), ...derived.filter(id => TRAITS[id])])];   // slice 7: class, subclass, species and background features count without being picked
    for (const id of c.traits || []) { const tr = TRAITS[id]; const t = el('span', 'ch-chip trait', tr ? tr.name : id); if (tr) t.title = tr.summary; chips.append(t); }
    wrap.append(stats, chips);
    {   // PD-142.14.52: Advantage and Disadvantage for every character (they clear after one roll), plus the situational traits the character has (Rage)
      const act = c.active || {}, strip = el('div', 'ch-chips ch-sit'); strip.id = 'chsituation'; strip.append(el('span', 'ch-sitl', 'Situation:'));
      const tog = (id, label, title) => { const b = el('button', 'ch-chip' + (act[id] ? ' trait' : ''), label); b.type = 'button'; b.dataset.sit = id; b.setAttribute('aria-pressed', !!act[id]); b.title = title;
        b.onclick = () => { const n = { ...(c.active || {}) };
          if (n[id]) delete n[id]; else { n[id] = true;
            if (id === 'rage') { const rg = poolsOf(c).find(x => x.id === 'rage'); if (rg) { if (!rg.left) { showNote('No rages left until a long rest. (Switch it on anyway from Edit if the DM allows it.)'); return; } ops.setPoolUsed(c.id, 'rage', rg.used + 1); } } }   /* slice 8: raging spends one of the day's rages */
          if (ops.edit(c.id, { active: n }).ok) go('sheet', c.id); }; strip.append(b); };
      tog('adv', 'Advantage', 'Your next d20 roll is made with advantage (two dice, keep the higher), then this switches off'); tog('dis', 'Disadvantage', 'Your next d20 roll is made with disadvantage (two dice, keep the lower), then this switches off');
      if (c.form) { const f = c.form, b = el('button', 'ch-chip trait', `${f.name} form ${f.hp}/${f.max}: change back`); b.type = 'button'; b.dataset.sit = 'form'; b.title = `AC ${f.ac}, speed ${f.speed} ft. Tap to be yourself again.`; b.onclick = () => { if (ops.edit(c.id, { form: undefined }).ok) go('sheet', c.id); }; strip.append(b); }   // MD-52
      for (const id of traitIds) { const tr = TRAITS[id]; if (tr && tr.toggle) tog(id, tr.name, tr.summary + (id === 'reckless-attack' ? '' : ' Stays on until you switch it off.')); }
      for (const e of effectsOf(c)) if (e.kind === 'offer') tog('offer:' + e.id, e.label, `${e.src}: ${e.text || e.label}. Applies to your next roll only, then switches off.`);   // slice 7b: situational features the app cannot know (against poison, against being charmed)
      if (cleanConds(c.conditions).some(x => x.toLowerCase() === 'frightened')) tog('notinsight', 'Not in sight', 'Frightened: the source of your fear is out of sight for your next roll, so Frightened gives no disadvantage on it. Switches off after one roll.');
      for (const k of Object.keys(act)) if (k.startsWith('conc:')) tog(k, 'Concentrating: ' + k.slice(5), 'You are concentrating on ' + k.slice(5) + '. Casting another concentration spell ends it; damage asks for a Constitution save. Tap to end it.');
      for (const k of Object.keys(act)) if (k.startsWith('crit:')) tog(k, 'Critical: next damage ×2', 'A natural 20 on the attack: the next damage roll for it doubles its dice, then this switches off. Tap to cancel.');
      {   // JC-31: Bardic Inspiration held. Tap to cycle the die you were given: off, d6, d8, d10, d12, off. The next d20 roll adds it and it switches off.
        const cur = Object.keys(act).find(k => /^inspired:d\d+$/.test(k)), dice = ['d6', 'd8', 'd10', 'd12'], b = el('button', 'ch-chip' + (cur ? ' trait' : ''), cur ? `Inspired ${cur.slice(9)}` : 'Inspired'); b.type = 'button'; b.dataset.sit = 'inspired'; b.setAttribute('aria-pressed', !!cur);
        b.title = 'A bard gave you Bardic Inspiration: tap to set the die (d6 to d12). Your next attack, check or save adds it, then this switches off. Tap past d12 to clear it.';
        b.onclick = () => { const n = { ...(c.active || {}) }; if (cur) delete n[cur]; const nx = cur ? dice[dice.indexOf(cur.slice(9)) + 1] : 'd6'; if (nx) n['inspired:' + nx] = true; if (ops.edit(c.id, { active: n }).ok) go('sheet', c.id); }; strip.append(b); }
      for (const [id, sw] of Object.entries(SWITCHES)) tog(id, sw.name, sw.summary + (id === 'guidance' ? ' Switches off after one check.' : ' Stays on until you switch it off.'));   // received from someone else's spell: every sheet has them
      {   // playtest 2026-12-16: Bless, Bane, Guidance, Mage Armor and Inspired are things other people cast on you; they filled three rows of a phone. They hide behind one chip until one is switched on.
        const uni = [...strip.querySelectorAll('button[data-sit]')].filter(b => b.dataset.sit === 'inspired' || SWITCHES[b.dataset.sit]), idle = uni.filter(b => b.getAttribute('aria-pressed') !== 'true');
        if (idle.length) { for (const b of idle) b.classList.add('ch-sit-more'); const open = !!view.sitMore, mb = el('button', 'ch-chip ch-sitmore', open ? 'Fewer ▴' : `+ ${idle.length} from spells`); mb.type = 'button'; mb.id = 'chsitmore'; mb.setAttribute('aria-expanded', open);
          mb.title = 'Bless, Bane, Guidance, Mage Armor and Bardic Inspiration: tap when someone casts one on you'; mb.onclick = () => { view.sitMore = !view.sitMore; go('sheet', c.id); }; strip.append(mb); if (open) strip.classList.add('more-open'); } }
      wrap.append(strip);
    }
    {   // slice 7: what the class, subclass, species and background give, with the SRD text; the ones the app applies to your rolls say so
      const due = choicesDue(c); if (due.length) { const box = el('div', 'ch-hint ch-due'); box.id = 'chdue'; box.append(el('b', '', 'To decide'));
        const pick = (label, fn) => { const b = btn(label, '', () => { fn(); go('sheet', c.id); }); b.classList.add('ch-chip'); if (!game) b.style.minHeight = '34px'; return b; };
        const say = id => { const x = due.find(y => y.id === id); if (x) box.append(el('p', '', x.text)); return !!x; };   // each question over its own answers
        if (say('subclass')) { const row = el('div', 'ch-chips'); row.dataset.pick = 'subclass'; for (const s of subclassesFor(c.class)) { const b = pick(s.name, () => ops.edit(c.id, { subclass: s.name })); b.dataset.id = s.id; row.append(b); } box.append(row); }
        if (say('fighting-style')) { const row = el('div', 'ch-chips'); row.dataset.pick = 'fighting-style';   // slice 7c: one tap picks the style (it is a trait, so Edit can still change it)
          for (const [id, tr] of Object.entries(TRAITS)) if (/^style-/.test(id) && traitFits(tr, c)) { const b = pick(tr.name.replace(/^Fighting Style: /, ''), () => ops.edit(c.id, { traits: [...(c.traits || []), id] })); b.title = tr.summary; b.dataset.id = id; row.append(b); }
          box.append(row); }
        if (say('expertise')) { const row = el('div', 'ch-chips'); row.dataset.pick = 'expertise';   // tap a skill you are proficient in to double it
          for (const [sk, v] of Object.entries((c.proficient && c.proficient.skills) || {})) if (v === 1) { const b = pick(sk.replace(/\b\w/g, m => m.toUpperCase()), () => ops.edit(c.id, { proficient: { ...c.proficient, skills: { ...c.proficient.skills, [sk]: 2 } } })); b.dataset.skill = sk; row.append(b); }
          if (!row.childNodes.length) row.append(el('small', 'ch-hint', 'Tick your skill proficiencies in Edit first, then pick here.'));
          box.append(row); }
        wrap.append(box); }
      const fl = featureListOf(c); if (fl.length) { const d = el('details', 'ch-fold'); d.id = 'chfeatures'; const sm = el('summary', '', `Features (${fl.length})`); d.append(sm);
        for (const f of fl) { const row = el('div', 'ch-feat'); row.dataset.id = f.id; row.append(el('b', '', f.name), el('small', '', ` ${f.source}${f.applied ? ' · applied to your rolls' : ''}`), el('p', 'ch-hint', f.text)); d.append(row); } wrap.append(d); }
    }
    {   // owner 2026-12-12: spell slots (tap a pip to spend it, tap a spent one to give it back) and Rest (short or long, with an Undo bar)
      const box = el('div', 'ch-slots'), max = slotMax(c), used = slotsUsed(c); box.id = 'chslots';
      max.forEach((n, i) => { if (!n) return; const row = el('div', 'ch-slotrow'); row.append(el('span', 'ch-slotl', `${ownSpells(c) ? 'Rank' : 'Level'} ${i + 1}`));
        for (let k = 0; k < n; k++) { const spent = k >= n - used[i], b = el('button', 'ch-pip' + (spent ? ' spent' : '')); b.type = 'button'; b.dataset.lv = i + 1; b.setAttribute('aria-pressed', !spent); b.setAttribute('aria-label', `Level ${i + 1} slot ${k + 1} of ${n}: ${spent ? 'spent, tap to give back' : 'available, tap to spend'}`);
          b.onclick = () => { if (ops.setSlotsUsed(c.id, i + 1, used[i] + (spent ? -1 : 1)).ok) go('sheet', c.id); }; row.append(b); }
        row.append(el('small', 'ch-slotn', `${n - used[i]} / ${n}`)); box.append(row); });
      if (box.childNodes.length && ownSpells(c)) { const h = el('div', 'ch-hint', ownSpells(c)(c, slotsLeft(c)).map(s => `${s.name} (${s.level ? 'rank ' + s.level : 'cantrip'})`).join(', ')); h.id = 'chownspells'; box.append(h); }
      if (box.childNodes.length) { box.prepend(el('div', 'ch-lbl', casterKind(c) === 'pact' ? 'Pact slots (back on a short rest)' : 'Spell slots')); wrap.append(box); }
      {   // slice 8: class resources (Rage, Ki, Second Wind...): pips to spend, back on the rest their recharge names
        const pools = poolsOf(c); if (pools.length) {
          const pb = el('div', 'ch-slots ch-pools'); pb.id = 'chpools'; pb.append(el('div', 'ch-lbl', 'Class resources'));
          for (const p of pools) { const row = el('div', 'ch-slotrow'); row.dataset.pool = p.id; const l = el('span', 'ch-slotl', p.name); l.title = p.summary + (p.recharge === 'short' ? ' Back on a short or long rest.' : ' Back on a long rest.'); row.append(l);
            if (p.max <= 12) for (let k = 0; k < p.max; k++) { const spent = k >= p.max - p.used, b = el('button', 'ch-pip' + (spent ? ' spent' : '')); b.type = 'button'; b.setAttribute('aria-pressed', !spent); b.setAttribute('aria-label', `${p.name} ${k + 1} of ${p.max}: ${spent ? 'spent, tap to give back' : 'available, tap to spend'}`); b.onclick = () => { if (ops.setPoolUsed(c.id, p.id, p.used + (spent ? -1 : 1)).ok) go('sheet', c.id); }; row.append(b); }
            else for (const d of [-5, -1, 1, 5]) { const b = btn(`${d > 0 ? '+' : '−'}${Math.abs(d)}`, '', () => { if (ops.setPoolUsed(c.id, p.id, p.used - d).ok) go('sheet', c.id); }); b.className = 'btn ch-pooldelta'; b.title = d < 0 ? `Spend ${-d}` : `Get back ${d}`; row.append(b); }
            row.append(el('small', 'ch-slotn', `${p.left}${p.unit ? ' ' + p.unit : ''} / ${p.max}`)); pb.append(row); }
          if (pools.some(p => p.id === 'sorcery') && slotMax(c).some(n => n)) { const cv = el('div', 'ch-hint ch-conv'); cv.id = 'chconv'; cv.append(el('span', '', 'Flexible Casting: '));
            for (let lv = 1; lv <= 5; lv++) if (slotMax(c)[lv - 1]) { const mk = btn(`L${lv} slot ← ${[0, 2, 3, 5, 6, 7][lv]} pts`, '', () => { const r = ops.convertSorcery(c.id, 'slot', lv); if (r.ok) go('sheet', c.id); else showNote(r.errors.join('; ')); }), bn = btn(`L${lv} slot → ${lv} pts`, '', () => { const r = ops.convertSorcery(c.id, 'points', lv); if (r.ok) go('sheet', c.id); else showNote(r.errors.join('; ')); }); mk.className = bn.className = 'btn ch-convbtn'; mk.dataset.conv = `slot${lv}`; bn.dataset.conv = `points${lv}`; mk.title = 'Spend sorcery points to get a spent slot back'; bn.title = 'Burn a free slot for sorcery points'; cv.append(mk, bn); }
            pb.append(cv); }
          wrap.append(pb); } }
      const rr = el('div', 'ch-acts ch-restrow'); rr.id = 'chrest'; const rbox = el('div', 'ch-restbox'); rbox.id = 'chrestbox'; rbox.hidden = true;
      const close = () => { rbox.hidden = true; rbox.replaceChildren(); };
      const apply = (kind) => { const snap = ops.snapshot(c.id), r = ops.rest(c.id, kind); if (!r.ok) { rbox.replaceChildren(el('div', 'ch-errs', r.errors.join('; '))); return; } go('sheet', c.id); if (r.restored && r.restored.length) offerUndo(r.text + '.', () => { ops.restore(snap); go('sheet', c.id); }); else showNote(r.text + '.'); };   // round 14: a rest that restored nothing has nothing to undo
      const RW = (SHEETS[rulesOf(c)] || {}).rests || {}, openRest = kind => { const long = kind === 'long'; rbox.hidden = false; rbox.dataset.k = kind; rbox.replaceChildren(el('div', 'ch-hint', RW[kind] ? RW[kind][1] : long ? 'Long rest: spell slots, HP, half your hit dice (at least one) and items that come back on a rest. A long rest also lowers exhaustion by one level.' : (casterKind(c) === 'pact' ? 'Short rest: pact slots and items that come back on a short rest. You can also spend hit dice to heal.' : 'Short rest: items that come back on a short rest. You can also spend hit dice to heal.')));
        const row = el('div', 'ch-acts'); row.append(btn(RW[kind] ? 'Rest' : long ? 'Take a long rest' : 'Take a short rest', 'pri', () => apply(kind)));
        if (!long && c.hp && c.hitDie && hitDiceLeft(c) > 0) row.append(btn(`Spend a hit die (${hitDiceLeft(c)} left)`, '', () => { rollDie(c.id, c.hitDie, 'Short rest hit die', v => { ops.spendHitDie(c.id, v); go('sheet', c.id); }); }));
        row.append(btn('Cancel', '', close)); rbox.append(row); };
      const sb = btn(RW.short ? RW.short[0] : 'Short rest', '', () => openRest('short')), lb = btn(RW.long ? RW.long[0] : 'Long rest', '', () => openRest('long')); sb.id = 'chshort'; lb.id = 'chlong'; rr.append(sb, lb); wrap.append(rr, rbox);
    }
    const own = game ? [] : getBag().sets.filter(s => s.character === c.id);
    if (own.length) { wrap.append(el('div', 'ch-lbl', `${c.name}'s sets`)); for (const s of own) { const r = el('div', 'ch-row'); r.append(el('div', 'ch-grow', s.name)); wrap.append(r); } }
    wrap.append(el('div', 'ch-lbl', `From ${c.name}'s sheet`));
    const mkRow = r => {
      const row = el('div', 'ch-row go'); row.dataset.key = r.key; row.tabIndex = 0; row.setAttribute('role', 'button'); row.title = r.noRoll ? 'Post the DC to the roll log' : game ? 'Roll' : 'Set the dice out on the mat';
      const zap = el('button', 'ch-zap', '⚡'); zap.type = 'button'; zap.title = r.noRoll ? 'Post the DC to the roll log' : 'Quick roll'; if (r.noRoll) { zap.textContent = 'Log'; zap.classList.add('ch-logbtn'); } zap.setAttribute('aria-label', 'Quick roll ' + r.label);
      const d20row = !r.noRoll && ['ATTACK', 'CHECK', 'SAVE', 'SKILL', 'INIT'].includes(r.kind);
      const quickAs = sit => { const was = (ops.find(c.id) || c).active || {}; if (sit) { const n = { ...((ops.find(c.id) || c).active || {}) }; delete n.adv; delete n.dis; n[sit] = true; ops.edit(c.id, { active: n }); } if (rollRow(c.id, r.key, 'quick', () => { if (sit) ops.edit(c.id, { active: was }); }) && view.mode === 'sheet') render(); };
      let held = false, holdT = 0; const stopHold = () => { clearTimeout(holdT); };
      if (d20row) {   // audit 2 (PD-293): advantage from the quick-roll button itself: hold it (or Shift-click), Alt-click for disadvantage; no trip to the Situation chips
        zap.title += '. Hold for advantage (Shift-click on a computer), Alt-click for disadvantage.';
        zap.addEventListener('pointerdown', () => { held = false; stopHold(); holdT = setTimeout(() => { held = true; quickAs('adv'); }, 550); });
        for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) zap.addEventListener(ev, stopHold);
        zap.addEventListener('contextmenu', e => { if (held) e.preventDefault(); });
      }
      zap.onclick = e => { e.stopPropagation(); if (held) { held = false; return; } quickAs(d20row && e.shiftKey ? 'adv' : d20row && e.altKey ? 'dis' : null); };   // the last-roll chip follows a quick roll
      row.onclick = () => rollRow(c.id, r.key, r.noRoll ? 'quick' : 'mat'); row.onkeydown = e => { if (e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); rollRow(c.id, r.key, 'mat'); } };
      row.append(el('span', 'ch-tag ' + r.kind, r.kind), el('div', 'ch-grow', r.label), r.noRoll ? el('span', 'ch-bonus', 'DC ' + r.dc) : whyBonus(r), zap); return row; };
    // PD-142.14.32 / .42: Actions (weapon and spell rows) first, then initiative, then saves and skills that fold up (the choice is remembered on this device)
    const rolls = sheetRolls(c, packRef), isAct = r => ['ATTACK', 'DAMAGE', 'DC'].includes(r.kind);
    const FOLD = 'mostlydoomed.sheetFolded', folded = () => { try { return JSON.parse(localStorage.getItem(FOLD) || '{}'); } catch { return {}; } };
    const section = (id, title, rows) => { if (!rows.length) return; const fo = folded(), shut = !!fo[id], h = el('button', 'ch-fold', `${shut ? '▸' : '▾'} ${title} (${rows.length})`); h.type = 'button'; h.dataset.fold = id; h.setAttribute('aria-expanded', !shut);
      const body = el('div', 'ch-foldbody'); body.hidden = shut; for (const r of rows) body.append(mkRow(r));
      h.onclick = () => { const f = folded(); f[id] = !f[id]; try { localStorage.setItem(FOLD, JSON.stringify(f)); } catch {} body.hidden = !!f[id]; h.textContent = `${f[id] ? '▸' : '▾'} ${title} (${rows.length})`; h.setAttribute('aria-expanded', !f[id]); }; wrap.append(h, body); };
    const acts = rolls.filter(r => isAct(r) && !(head && head.attackKeys.includes(r.key)));   // the game's attacks have their two buttons above
    { const dstate = deathOf(c); if (atZeroHp(c) || c.death) {   // death saves: pips for successes and failures (tap one to set it by hand), the roll row, and the state in words
        const box = el('div', 'ch-death'); box.id = 'chdeath'; box.append(el('div', 'ch-lbl', 'Death saves'));
        const pips = (k, n, label) => { const r = el('div', 'ch-dpips'); r.dataset.k = k; r.append(el('span', 'ch-dl', label)); for (let i = 1; i <= 3; i++) { const b = el('button', 'ch-dpip' + (i <= n ? ' on' : ''), i <= n ? '●' : '○'); b.type = 'button'; b.dataset.n = i; b.setAttribute('aria-label', `${label} ${i}`); b.setAttribute('aria-pressed', i <= n);
            b.onclick = () => { const to = n === i ? i - 1 : i; ops.deathSet(c.id, k === 's' ? to : dstate.s, k === 'f' ? to : dstate.f, dstate.stable && k === 's'); go('sheet', c.id); }; r.append(b); } return r; };
        box.append(pips('s', dstate.s, 'Successes'), pips('f', dstate.f, 'Failures'));
        const st = el('div', 'ch-hint ch-dstate', dstate.dead ? 'Dead.' : dstate.stable ? 'Stable at 0 HP. Healing brings them back.' : atZeroHp(c) ? `At 0 HP: ${deathText(dstate)}. Three of either ends it.` : `${deathText(dstate)} (not at 0 HP; healing clears this)`); st.id = 'chdeathstate'; box.append(st);
        const dr = rolls.find(r => r.key === 'death'); if (dr) box.append(mkRow(dr)); wrap.append(box); } }
    {   // audit 2 (PD-285): Checks, Saves and Skills sit 1,700 px down a phone sheet, so a jump row opens the fold and scrolls to it
      const jumps = [['ability', 'Checks'], ['save', 'Saves'], ['skill', 'Skills']].filter(([id]) => rolls.some(r => ({ ability: 'CHECK', save: 'SAVE', skill: 'SKILL' })[id] === r.kind));
      if (jumps.length) { const js = el('div', 'ch-chips ch-sit ch-jump'); js.id = 'chjump'; js.append(el('span', 'ch-sitl', 'Jump to:'));
        for (const [id, label] of jumps) { const b = el('button', 'ch-chip', label); b.type = 'button'; b.dataset.jump = id; b.setAttribute('aria-label', 'Jump to ' + label);
          b.onclick = () => { const h = wrap.querySelector(`[data-fold="${id}"]`); if (!h) return; if (h.getAttribute('aria-expanded') === 'false') h.click(); if (h.scrollIntoView) h.scrollIntoView({ block: 'start' }); }; js.append(b); }
        wrap.append(js); } }
    if (acts.length) { const ca = castingAbility(c); wrap.append(el('div', 'ch-lbl', game ? 'Spells and other actions' : 'Actions')); if (acts.some(r => /spell|save DC/.test(r.label)) && ca) { const n = el('div', 'ch-hint', `Spellcasting ability: ${(ABILITY_NAMES[ca.ab] || ca.ab)} (${ca.from === 'set' ? 'set in Edit' : 'from the class'}). Change it in Edit.`); n.id = 'chcastnote'; wrap.append(n); } for (const r of acts) wrap.append(mkRow(r)); }
    for (const r of rolls.filter(r => r.kind === 'INIT')) wrap.append(mkRow(r));
    section('ability', 'Ability checks', rolls.filter(r => r.kind === 'CHECK'));
    section('save', 'Saving throws', rolls.filter(r => r.kind === 'SAVE' && r.key !== 'death'));
    section('skill', 'Skills', rolls.filter(r => r.kind === 'SKILL'));
    const topBar = withChip(bar(c.name, () => go('list'), [c.species, c.class].filter(Boolean).join(' ') + ` · level ${levelOf(c)}${c.temporary ? ' · temporary' : ''}`, useBtn(c), btn('Edit', '', () => go('edit', c.id))), c);
    const others = ops.list().filter(x => x.id !== c.id && !x.temporary);   // PD-451: temporary characters are not in the bag's lists
    const looks = lookups();
    if (others.length || looks.length) {   // sheet-pane stage 3: the name is a native <select> (the OS picker on a phone). Group "Play as" = the bag's characters (picking one is Use); "Open the bag" leaves for the roster. Look-up creatures join in stage 4.
      const t = topBar.querySelector('.ch-t'); t.classList.add('ch-switch'); t.append(el('span', 'ch-caret', ' ▾'));
      const sel = el('select', 'ch-pick'); sel.id = 'chchooser'; sel.setAttribute('aria-label', 'Switch character, now ' + c.name);
      const g1 = document.createElement('optgroup'); g1.label = 'Play as';
      for (const x of ops.list().filter(x => !x.temporary || x.id === c.id)) { const o = el('option', '', x.name); o.value = x.id; if (x.id === c.id) o.selected = true; g1.append(o); }
      if (looks.length) { const gl = document.createElement('optgroup'); gl.label = 'Look up'; for (const n of looks) { const o = el('option', '', n); o.value = 'k:' + n; gl.append(o); } sel.append(g1, gl); }
      const g2 = document.createElement('optgroup'); g2.label = 'More'; const ob = el('option', '', 'Open the bag…'); ob.value = '__bag'; if (game) ob.textContent = 'All my characters'; g2.append(ob);
      if (!looks.length) sel.append(g1); sel.append(g2); sel.onclick = e => e.stopPropagation();
      sel.onchange = () => { if (sel.value.startsWith('k:')) { const nm = sel.value.slice(2); sel.value = c.id; openLookup(nm); return; } if (sel.value === '__bag') { sel.value = c.id; go('list'); return; } select(sel.value); go('sheet', sel.value); };
      t.append(sel);
    }
    if (head) {   // what matters now comes first under the tabs: the last roll, death saves, what is still to decide; then what gets used up
      const body = head.body, q = id => wrap.querySelector(':scope > #' + id);
      body.prepend(...[q('chdeath'), ...later].filter(Boolean));
      body.append(...[q('chdue'), q('chslots'), q('chpools'), q('chrest'), q('chrestbox')].filter(Boolean));
    }
    root.replaceChildren(topBar, wrap);
  }


  /* ---- stage 7: Notes (alignment, backstory generator, notes) and the character Log ---- */
  function notesPanel(c, wrap, onLog) {
    const sv = patch => ops.edit(c.id, patch);
    wrap.append(el('div', 'ch-lbl', 'Alignment'));
    const grid = el('div', 'ch-align'), line = el('div', 'ch-hint'); grid.id = 'chalign'; line.id = 'chalignline';
    const paint = () => { line.textContent = c.alignment ? `${ALIGNMENT_NAMES[c.alignment]}: ${ALIGNMENT_LINES[c.alignment]}` : 'Tap a square. Tap it again to clear.'; for (const b of grid.children) { const on = b.dataset.a === c.alignment; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
    for (const a of ALIGNMENTS) { const b = el('button', 'ch-al', ALIGNMENT_NAMES[a]); b.type = 'button'; b.dataset.a = a; b.title = ALIGNMENT_LINES[a]; b.onclick = () => { const next = c.alignment === a ? undefined : a; const r = sv({ alignment: next ?? '' }); if (r.ok) { c.alignment = next || ''; paint(); } }; grid.append(b); }
    const rnd = btn('Random', '', () => { const a = pickAlignment(rng, null); const r = sv({ alignment: a }); if (r.ok) { c.alignment = a; paint(); } }); rnd.id = 'chalignrnd'; rnd.prepend(gi('dice'), ' '); wrap.append(grid, line, rnd); paint();
    wrap.append(el('div', 'ch-lbl', 'Backstory'));
    const bs = el('textarea'); bs.id = 'chbackstory'; bs.rows = 6; bs.maxLength = LIMITS.text; bs.value = c.backstory || ''; bs.placeholder = 'Where they came from'; bs.onkeydown = e => e.stopPropagation(); bs.onchange = () => sv({ backstory: bs.value });
    const gen = el('div', 'ch-gen'); gen.id = 'chgen'; gen.hidden = !view.gen; const locks = view.locks || (view.locks = {});
    const KEYS = [['origin', 'Origin'], ['e0', 'Event'], ['e1', 'Then'], ['motivation', 'Why'], ['quirk', 'Quirk']];
    const roll = () => { const keep = { ...(locks.origin ? { origin: view.gen.origin } : {}), ...(locks.motivation ? { motivation: view.gen.motivation } : {}), ...(locks.quirk ? { quirk: view.gen.quirk } : {}), events: [locks.e0 ? view.gen.events[0] : null, locks.e1 ? view.gen.events[1] : null] };
      view.gen = genBackstory(rng, c, keep); drawGen(); };
    const drawGen = () => { gen.replaceChildren(); gen.hidden = !view.gen; if (!view.gen) return; const g = view.gen, val = k => k === 'e0' ? g.events[0] : k === 'e1' ? g.events[1] : g[k];
      for (const [k, lab] of KEYS) { const row = el('label', 'ch-genrow'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!locks[k]; cb.dataset.k = k; cb.setAttribute('aria-label', 'Keep ' + lab); cb.onchange = () => { locks[k] = cb.checked; }; row.append(cb, el('b', '', lab), el('span', '', val(k))); gen.append(row); }
      const acts = el('div', 'ch-acts'), again = btn('Roll again', '', roll), use = btn('Use this', 'pri', () => { const t = renderBackstory(g, c.name); bs.value = bs.value.trim() ? bs.value.trim() + '\n\n' + t : t; const r = sv({ backstory: bs.value }); if (r.ok) { view.gen = null; view.locks = {}; drawGen(); } });
      again.id = 'chgenagain'; use.id = 'chgenuse'; acts.append(again, use); gen.append(acts); };
    const make = btn('Make up a backstory', '', () => { view.gen = null; view.locks = {}; Object.keys(locks).forEach(k => delete locks[k]); view.gen = genBackstory(rng, c); drawGen(); }); make.id = 'chgenbtn';
    wrap.append(bs, make, gen); drawGen();
    wrap.append(el('div', 'ch-lbl', 'Notes'));
    const nt = el('textarea'); nt.id = 'chnotes'; nt.rows = 8; nt.maxLength = LIMITS.text; nt.value = c.notes || ''; nt.placeholder = 'Anything else'; nt.onkeydown = e => e.stopPropagation(); nt.onchange = () => { const r = sv({ notes: nt.value }); if (r.ok && onLog) onLog(); }; wrap.append(nt);
  }
  const LOG_TYPES = [['all', 'All'], ['roll', 'Rolls'], ['hp', 'HP'], ['item', 'Items'], ['xp', 'XP'], ['level', 'Levels'], ['note', 'Notes']];
  function logPanel(c, wrap) {
    const f = view.logFilter || 'all', bar2 = el('div', 'ch-chips'); bar2.id = 'chlogfilter';
    const entriesBox = el('div', 'ch-logbox'); entriesBox.id = 'chloglist';
    /* Notes (alignment, backstory, the diary notes) fold above the log until needed (owner 2026-12-16). */
    const nb = el('details', 'ch-notesbox'); nb.id = 'chnotesbox'; nb.open = !!view.notesOpen; nb.ontoggle = () => { view.notesOpen = nb.open; };
    nb.append(el('summary', '', 'Notes: alignment, backstory, diary')); nb.firstChild.onclick = () => { if (!nb.open && docked()) { view.notesOpen = true; undock(); } };   // the log reads in the pane; opening Notes (typing) goes to the bag's keyboard room
    const nbody = el('div', 'ch-notesbody'); nb.append(nbody); notesPanel(c, nbody, () => paintEntries());
    for (const [k, t] of LOG_TYPES) { const b = el('button', 'ch-chip' + (f === k ? ' trait' : ''), t); b.type = 'button'; b.dataset.f = k; b.setAttribute('aria-pressed', f === k); b.onclick = () => { view.logFilter = k; render(); }; bar2.append(b); }
    const add = el('div', 'ch-evrow'), ev = el('input'); ev.type = 'text'; ev.id = 'chevtext'; ev.placeholder = 'Event: what happened?'; ev.maxLength = 300; ev.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') post.click(); };
    const post = btn('+ Event', '', () => { const r = ops.note(c.id, ev.value); if (r.ok) { view.logFilter = 'all'; render(); } else ev.classList.add('bad'); }); post.id = 'chevadd'; add.append(ev, post);
    wrap.append(nb, bar2, add, entriesBox);
    const paintEntries = () => {
      const cur = ops.find(c.id) || c; entriesBox.replaceChildren();
      const entries = [...(cur.log || [])].reverse().filter(e => f === 'all' || e.type === f);
      if (!entries.length) entriesBox.append(el('p', 'ch-empty', 'Nothing here yet.'));
      const latestHp = [...(cur.log || [])].reverse().find(x => x.type === 'hp' && !x.undone);
      for (const e of entries) {
        const row = el('div', 'ch-le ch-le-' + e.type + (e.undone ? ' undone' : '')), d = new Date(e.t), body = el('span', 'ch-grow');
        if (e.data && e.data.kind === 'diary') {   // Diary: "added…" with what was cut shown struck through
          body.append('Diary: '); if (e.data.add) body.append(`"${e.data.add}"`); if (e.data.add && e.data.del) body.append(' '); if (e.data.del) { const s2 = el('s', 'ch-diarydel', `"${e.data.del}"`); s2.title = 'Removed'; body.append(s2); }
        } else body.textContent = e.text;
        if (e.undone) body.append(' (undone)');
        row.append(el('small', 'ch-lt', `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`), el('span', 'ch-ltype', e.type), body);
        const canUndo = !e.undone && e.data && ((e.type === 'item' && e.data.kind === 'use') || (e.type === 'hp' && Number.isInteger(e.data.from) && latestHp && latestHp.id === e.id));
        if (canUndo) { const u = btn('Undo', '', () => { ops.undo(c.id, e.id); render(); }); u.className = 'btn lundo'; row.append(u); }
        entriesBox.append(row);
      }
    };
    paintEntries();
  }

  /** The number on a roll row, with its "why" (v5.0 effects): the title lists the parts, e.g. "Dexterity modifier +2, Jack of All Trades +1". */
  function whyBonus(r) { const b = el('span', 'ch-bonus', signed(r.bonus)); if (r.parts && r.parts.length) { b.title = r.parts.map(p => `${p.src} ${signed(p.value)}`).join(', '); b.dataset.parts = b.title; } return b; }
  /* v5.0 economy: coins, exchange and a store over the pack's priced weapons, armor and gear. Every change is one coin log line with Undo. */
  function pursePanel(c) {
    const box = el('div', 'ch-purse'); box.id = 'chpurse'; const q = c.purse || {}, total = COINS.reduce((t, k) => t + (q[k] || 0) * COIN_CP[k], 0);
    const undoable = (text, fn) => { const snap = ops.snapshot(c.id), r = fn(); if (!r.ok) { err.textContent = r.errors.join('; '); return r; } err.textContent = ''; render(); offerUndo(text, () => { ops.restore(snap); render(); }); return r; };
    const err = el('div', 'ch-errs'); err.id = 'chpurseerr';
    const row = el('div', 'ch-coins');
    for (const k of COINS) { const cell = el('label', 'ch-coin'); const inp = el('input'); inp.type = 'number'; inp.min = '0'; inp.step = '1'; inp.value = String(q[k] || 0); inp.id = 'chcoin-' + k; inp.setAttribute('aria-label', k + ' coins');
      inp.onchange = () => { const n = Math.floor(Number(inp.value)); if (!Number.isFinite(n) || n < 0) { inp.value = String(q[k] || 0); return; } const d = n - (q[k] || 0); if (d) undoable(`${d > 0 ? '+' : ''}${d} ${k}`, () => ops.coin(c.id, k, d)); };
      cell.append(inp, el('span', '', k)); row.append(cell); }
    const sum = el('div', 'ch-hint', `Purse: ${formatPurse(q)} (about ${formatCopper(total)})`); sum.id = 'chpursesum';
    const ex = el('div', 'ch-exch'); const mk = (id, v) => { const s = el('select'); s.id = id; for (const k of COINS) { const o = el('option', '', k); o.value = k; s.append(o); } s.value = v; return s; };
    const from = mk('chexfrom', 'gp'), to = mk('chexto', 'sp'), n = el('input'); n.type = 'number'; n.min = '1'; n.value = '1'; n.id = 'chexn'; n.setAttribute('aria-label', 'How many coins to exchange');
    ex.append(el('span', '', 'Exchange'), n, from, el('span', '', 'into'), to, btn('Swap', '', () => undoable(`Exchanged ${n.value} ${from.value}`, () => ops.swap(c.id, from.value, to.value, Math.floor(Number(n.value))))));
    const shop = el('details', 'ch-shop'); shop.id = 'chshop'; shop.append(el('summary', '', 'Store: buy from the standard price list'));
    const sq = el('input'); sq.type = 'search'; sq.id = 'chshopq'; sq.placeholder = 'Search weapons, armor, gear (rope, longsword, shield)'; const res = el('div', 'ch-shopres'); res.id = 'chshopres';
    const thing = it => { const i = { name: it.name, type: it.type, notes: it.weight ? `Weight ${it.weight}` : '' }, R = rulesetOf(c); return R.carried ? R.carried(i) : i; };   // MD-154
    const draw = () => { res.replaceChildren(); if (!packRef || !packRef.shop) return; const own = rulesetOf(c).shop, list = own ? own(sq.value, 8).map(w => ({ ...w, cost: formatCopper(w.cp) })) : packRef.shop(sq.value, 8); if (!list.length) { res.append(el('div', 'ch-hint', sq.value.trim() ? 'Nothing priced matches.' : 'Type to search.')); return; }
      for (const it of list) { const r = el('div', 'ch-shopitem'); r.dataset.name = it.name; const buy = btn('Buy', 'pri', () => undoable(`Bought ${it.name}`, () => ops.buy(c.id, thing(it), it.cp))); buy.disabled = it.cp > total; buy.title = buy.disabled ? 'Not enough coin' : `Pay ${it.cost}`;
        r.append(el('span', 'ch-grow', `${it.name} · ${it.cost}`), buy, btn('Take free', '', () => undoable(`Took ${it.name}`, () => ops.buy(c.id, thing(it), it.cp, { free: true })))); res.append(r); } };
    sq.value = view.shopQ || ''; shop.open = !!view.shopOpen; shop.ontoggle = () => { view.shopOpen = shop.open; };   // a buy or Undo redraws the tab: the store keeps its search and stays open
    sq.oninput = () => { view.shopQ = sq.value; draw(); }; draw(); shop.append(sq, res); box.append(sum, row, ex, shop, err); return box;
  }
  /* ---- stage 6: the Items subtab ---- */
  /* v5.0 spell list (S2, docs/design/spell-list.md): spells grouped by level with counters, the pack text unfolded one at a time, and a prepare box. Read-only apart from preparing. */
  const ownSpells = c => (SHEETS[c.system] || {}).spells || null;   // MD-141: rules with a list of their own: nothing to pick or prepare, the sheet names them
  function hasSpellTab(c) { return !ownSpells(c) && ( listedSpells(c).length > 0 || !!spellLimits(c) || slotMax(c).some(n => n)); }
  const ORD = ['Cantrips', '1st level', '2nd level', '3rd level', '4th level', '5th level', '6th level', '7th level', '8th level', '9th level'];
  function spellsPanel(c, wrap) {
    const sr = packRef && packRef.spell ? packRef.spell : null, lim = spellLimits(c), cab = castingAbility(c), ents = listedSpells(c), listed = new Set(ents.map(e => e.name.toLowerCase()));
    const rows = ents.map(e => ({ e, sp: sr ? sr(e.name) : null, own: !e.granted, granted: !!e.granted }));
    for (const it of c.items || []) { if (['shield', 'armor', 'melee', 'ranged', 'twohand'].includes(it.type) || /^\s*(scroll|wand|staff) of /i.test(it.name || '')) continue; const sp = sr ? sr(String(it.name || '').trim()) : null; if (sp && !listed.has(sp.name.toLowerCase())) rows.push({ e: { id: it.id, name: sp.name, mode: 'known' }, sp, own: false }); }   // older sheets: a spell carried as an item shows here too
    const lv = r => (r.sp && Number.isInteger(r.sp.level) ? r.sp.level : 0), isPrep = r => r.own && (r.e.mode === 'class' || r.e.mode === 'book') && lv(r) > 0;
    if (view.lvSpells) { const lb = el('div', 'ch-lvspells'); lb.id = 'chlvbanner'; const ul = el('ul', ''); for (const t of view.lvSpells.lines) ul.append(el('li', '', t)); lb.append(el('b', '', 'Level ' + view.lvSpells.level + ' spells'), ul); const dm = btn('Done', '', () => { view.lvSpells = null; render(); }); dm.id = 'chlvbannerdone'; lb.append(dm); wrap.append(lb); }
    const head = el('div', 'ch-spellhead'); head.id = 'chspellhead';
    if (cab) { const cm = modOf(c, cab.ab) + profOf(c); head.append(el('span', 'ch-chip', `${ABILITY_NAMES[cab.ab] || cab.ab} · DC ${8 + cm} · attack ${signed(cm)}`)); }
    const mx = slotMax(c), left = slotsLeft(c);
    for (let i = 0; i < 9; i++) if (mx[i]) { const row = el('span', 'ch-spellslot', `${i + 1}${['st', 'nd', 'rd'][i] || 'th'} `); row.append(el('span', 'ch-pips', '●'.repeat(left[i]) + '○'.repeat(mx[i] - left[i]))); row.title = `${left[i]} of ${mx[i]} level ${i + 1} slots left`; head.append(row); }
    wrap.append(head);
    const cant = rows.filter(r => lv(r) === 0).length, known = rows.filter(r => lv(r) > 0 && !isPrep(r) && r.e.mode !== 'always').length, prep = rows.filter(r => isPrep(r) && r.e.prepared).length, bits = []; let over = false;
    if (lim && lim.cantrips !== undefined) { bits.push(`Cantrips ${cant} of ${lim.cantrips}`); over = over || cant > lim.cantrips; }
    if (lim && lim.known !== undefined) { bits.push(`Spells known ${known} of ${lim.known}`); over = over || known > lim.known; }
    if (lim && lim.prepared !== undefined) { bits.push(`Prepared ${prep} of ${lim.prepared}`); over = over || prep > lim.prepared; }
    if (bits.length) { const h = el('div', 'ch-hint' + (over ? ' warn' : '')); h.id = 'chspellcount'; h.textContent = bits.join(' · ') + (over ? '. Over the class limit: check your list.' : '.'); wrap.append(h); }
    { const sc = subclassOf(c); if (sc && sc.id === 'circle-of-the-land') { const row = el('label', 'ch-terrain'), sel = el('select'); sel.id = 'chterrain'; sel.append(new Option('Choose a land…', '')); for (const [k, t] of Object.entries(TERRAINS)) sel.append(new Option(t.label, k)); sel.value = c.terrain || ''; sel.onchange = () => { if (ops.edit(c.id, { terrain: sel.value || undefined }).ok) render(); }; row.append(el('span', '', 'Circle land: '), sel); wrap.append(row); if (!c.terrain && levelOf(c) >= 3) wrap.append(el('div', 'ch-hint warn', 'Pick your land to get its circle spells (always prepared).')); } }   // PD-324: Circle of the Land terrain
    const klass = String(c.class || '').trim().toLowerCase(), topSlot = mx.reduce((m, n, i) => n ? i + 1 : m, 0);
    const setSpells = (next, msg) => { const prev = spellEntries(c); if (!ops.edit(c.id, { spells: next }).ok) return; if (msg) offerUndo(msg, () => { ops.edit(c.id, { spells: prev }); render(); }); render(); };
    const addBtn = btn(view.spellAdd ? 'Done adding' : '+ Add spells', 'pri', () => { view.spellAdd = !view.spellAdd; render(); }); addBtn.id = 'chspelladd'; wrap.append(addBtn);
    if (view.spellAdd && sr && packRef.spells) {
      const box = el('div', 'ch-spelladd'); box.id = 'chspellbox';
      const q = el('input'); q.type = 'text'; q.id = 'chspellq'; q.placeholder = 'Search spells'; q.value = view.spellQ || ''; q.setAttribute('aria-label', 'Search spells'); q.onkeydown = ev => ev.stopPropagation();
      const lvl = el('select'); lvl.id = 'chspelllvl'; lvl.setAttribute('aria-label', 'Spell level'); for (const [v, t] of [['all', 'Any level'], ...ORD.map((t, i) => [String(i), i ? t : 'Cantrips'])]) { const o = el('option', '', t); o.value = v; lvl.append(o); } lvl.value = view.spellLvl || 'all';
      const mk = (id, text, key, def) => { const l = el('label', 'ch-spellf'); const cb = el('input'); cb.type = 'checkbox'; cb.id = id; cb.checked = view[key] === undefined ? def : view[key]; cb.onchange = () => { view[key] = cb.checked; draw(); }; l.append(cb, el('span', '', text)); return l; };
      const res = el('div', 'ch-spellres'); res.id = 'chspellres';
      const have = new Set(rows.map(r => r.e.name.toLowerCase())), wide = expandedNames(c);
      const onList = sp => !klass || wide.has(sp.name.toLowerCase()) || (sp.classes || []).some(x => String(x).toLowerCase() === klass);
      const addSpell = sp => {
        const warn = [], item = (c.items || []).find(i => String(i.name || '').trim().toLowerCase() === sp.name.toLowerCase()), id = item ? item.id : 'sp-' + sp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const mode = sp.level === 0 ? 'known' : klass === 'wizard' ? 'book' : ['cleric', 'druid', 'paladin'].includes(klass) ? 'class' : 'known';
        if (!onList(sp)) { warn.push(`${sp.name} is not on the ${c.class} list (added anyway)`); }
        if (sp.level > 0 && sp.level > topSlot) warn.push(topSlot ? `no level ${sp.level} slots yet (your highest is ${topSlot})` : 'no spell slots yet');
        if (mode === 'book') warn.push('copying into a spellbook costs 50 gp and 2 hours per spell level, if the DM asks for it');
        setSpells([...spellEntries(c), { id, name: sp.name, mode }]); if (warn.length) showNote(warn.join('; ') + '.');
      };
      const draw = () => { view.spellQ = q.value; view.spellLvl = lvl.value; res.replaceChildren();
        const t = q.value.trim().toLowerCase(), cl = view.spellClass === undefined ? true : view.spellClass, now = !!view.spellNow;
        const list = packRef.spells().filter(sp => !have.has(sp.name.toLowerCase()) && (!t || sp.name.toLowerCase().includes(t)) && (lvl.value === 'all' || sp.level === +lvl.value) && (!cl || onList(sp)) && (!now || sp.level === 0 || sp.level <= topSlot)).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
        if (!list.length) res.append(el('p', 'ch-empty', 'No spells match.'));
        for (const sp of list.slice(0, 40)) { const r = el('div', 'ch-spellres-row'); r.dataset.name = sp.name; r.append(el('span', 'ch-grow', sp.name), el('small', '', sp.level ? `L${sp.level}` : 'Cantrip'), btn('Add', '', () => addSpell(sp))); res.append(r); }
        if (list.length > 40) res.append(el('small', 'ch-hint', `${list.length - 40} more: narrow the search.`)); };
      q.oninput = draw; lvl.onchange = draw;
      const fl = el('div', 'ch-spellfilters'); fl.append(mk('chspellclass', klass ? `${c.class} list` : 'Class list', 'spellClass', true), mk('chspellnow', 'Can cast now', 'spellNow', false));
      box.append(q, lvl, fl, res); wrap.append(box); draw();
    }
    if (!rows.length) wrap.append(el('p', 'ch-empty', 'No spells on this sheet yet.'));
    const open = view.spellOpen;
    for (let L = 0; L <= 9; L++) {
      const grp = rows.filter(r => lv(r) === L).sort((a, b) => a.e.name.localeCompare(b.e.name)); if (!grp.length) continue;
      const g = el('div', 'ch-spellgrp'); g.dataset.level = L; g.append(el('h4', '', ORD[L]));
      for (const r of grp) {
        const row = el('div', 'ch-spell' + (open === r.e.id ? ' open' : '')); row.dataset.id = r.e.id;
        const nm = el('button', 'ch-spellname', r.e.name); nm.type = 'button'; nm.setAttribute('aria-expanded', open === r.e.id); nm.onclick = () => { view.spellOpen = open === r.e.id ? null : r.e.id; render(); };
        row.append(nm);
        if (r.sp && r.sp.concentration) { const m = el('span', 'ch-mark', 'C'); m.title = 'Concentration'; row.append(m); }
        if (r.sp && r.sp.ritual) { const m = el('span', 'ch-mark', 'R'); m.title = 'Ritual'; row.append(m); }
        if (r.e.innate) { const ip = poolsOf(c).find(x => x.id === r.e.innate.pool), m = el('span', 'ch-mark', ip && !ip.left ? 'used' : '1/rest'); m.title = `Cast once per long rest, no slot, at level ${r.e.innate.level}`; row.append(m); }
        if (r.e.mode === 'always') { const m = el('span', 'ch-mark', 'always'); if (r.e.src) m.title = 'Always prepared: ' + r.e.src; row.append(m); }
        if (r.sp) {   // S4: Cast (slot choice only when it can matter), Ritual (no slot; class rules warn, never block)
          const avail = []; for (let L = Math.max(1, r.sp.level); L <= 9; L++) if (left[L - 1] > 0) avail.push(L);
          const notPrep = r.own && (r.e.mode === 'class' || r.e.mode === 'book') && !r.e.prepared && lv(r) > 0, pick = view.castPick === r.e.id;
          const inn = r.e.innate, ip = inn ? poolsOf(c).find(x => x.id === inn.pool) : null, choose = !inn && r.sp.level >= 1 && avail.length > 1 && (!!r.sp.higher || left[r.sp.level - 1] === 0), note = notPrep ? `${r.e.name} is not prepared (cast anyway).` : '';
          const cb = btn(inn ? (ip && ip.left ? 'Cast (innate)' : 'Cast (used)') : r.sp.level >= 1 && !avail.length && mx.some(n => n) ? 'Cast (no slot)' : 'Cast', 'ch-castbtn' + (notPrep ? ' dim' : ''), () => { if (choose) { view.castPick = pick ? null : r.e.id; render(); } else { view.castPick = null; castSpell(c.id, r.e.id, r.e.name, { note }); render(); } }); cb.dataset.act = 'spell-cast'; cb.title = notPrep ? 'Not prepared: it still casts, with a note in the log' : 'Cast it: spends a slot, sets concentration, rolls what it rolls'; row.append(cb);
          if (r.sp.ritual) { const ritOk = klass === 'wizard' || klass === 'bard' || ((klass === 'cleric' || klass === 'druid') && (r.e.prepared || r.e.mode === 'always')); const rb = btn('Ritual', 'ch-castbtn' + (ritOk ? '' : ' dim'), () => { view.castPick = null; castSpell(c.id, r.e.id, r.e.name, { ritual: true, note: ritOk ? '' : `${c.class || 'This class'} cannot normally cast rituals this way (the DM may allow it).` }); render(); }); rb.dataset.act = 'spell-ritual'; rb.title = 'Cast as a ritual: no slot, takes 10 minutes longer'; row.append(rb); }
          if (pick && choose) { const ch = el('div', 'ch-castpick'); ch.append(el('small', '', 'Cast at')); for (const L of avail) { const b = btn(`${L}${['st', 'nd', 'rd'][L - 1] || 'th'}`, 'ch-castbtn', () => { view.castPick = null; castSpell(c.id, r.e.id, r.e.name, { at: L, note }); render(); }); b.dataset.at = L; ch.append(b); } row.append(ch); } }
        if (isPrep(r)) { const lab = el('label', 'ch-prep'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!r.e.prepared; cb.setAttribute('aria-label', 'Prepared ' + r.e.name);
          cb.onchange = () => { const next = spellEntries(c).map(x => x.id === r.e.id ? { ...x, ...(cb.checked ? { prepared: true } : { prepared: undefined }) } : x).map(x => { if (x.prepared === undefined) { const { prepared, ...rest } = x; return rest; } return x; }); ops.edit(c.id, { spells: next }); render(); };
          lab.append(cb, el('span', '', 'Prepared')); row.append(lab); }
        if (open === r.e.id) { const d = el('div', 'ch-spelltext');
          if (r.granted) d.append(el('small', 'ch-hint', `Always prepared (${r.e.src}); it does not count against your limit.`));
          if (r.own) { const acts = el('div', 'ch-spellacts');
            if (r.e.mode !== 'known') { const ap = btn(r.e.mode === 'always' ? 'Always prepared: on' : 'Always prepared', '', () => setSpells(spellEntries(c).map(x => x.id === r.e.id ? { ...x, mode: x.mode === 'always' ? (klass === 'wizard' ? 'book' : 'class') : 'always' } : x))); ap.setAttribute('aria-pressed', r.e.mode === 'always'); ap.title = 'Domain, oath or racial spells are always prepared and do not count against the limit'; ap.dataset.act = 'spell-always'; acts.append(ap); }
            const rm = btn('Remove', '', () => setSpells(spellEntries(c).filter(x => x.id !== r.e.id), `Removed ${r.e.name} from the list.`)); rm.dataset.act = 'spell-remove'; acts.append(rm); d.append(acts); } if (r.sp) { const meta = [r.sp.school, r.sp.castingTime, r.sp.range, r.sp.components, r.sp.duration].filter(Boolean).join(' · '); d.append(el('small', '', meta), el('p', '', r.sp.text || '')); if (r.sp.higher) d.append(el('p', '', 'At higher levels: ' + r.sp.higher)); } else d.append(el('p', '', 'This spell is not in the loaded packs.')); row.append(d); }
        g.append(row);
      }
      wrap.append(g);
    }
    const foot = el('div', 'ch-hint'); foot.id = 'chspellfoot'; foot.append('Scrolls, wands and staffs live in '); const lk = el('button', 'linkbtn', 'Items'); lk.type = 'button'; lk.onclick = () => { view.sub = 'items'; render(); }; foot.append(lk, '.'); wrap.append(foot);
  }
  function itemsPanel(c, wrap) {
    const items = c.items || [], bagLib = () => getBag().itemLibrary || [];
    const note = el('div', 'ch-hint'); note.id = 'chitemnote';
    const lastUse = [...(c.log || [])].reverse().find(e => e.type === 'item' && e.data && e.data.kind === 'use');
    const undoRow = () => { if (lastUse && !lastUse.undone) { const u = el('div', 'ch-undo'); u.id = 'chundo'; u.append(el('span', '', lastUse.text), btn('Undo', '', () => { ops.undoUse(c.id, lastUse.id); render(); })); wrap.append(u); } };
    {   // slice 9: how many spells the class allows: a count and a warning, never a block (the spells are items the pack knows)
      const lim = spellLimits(c), sr = packRef && packRef.spell ? packRef.spell : null;
      if (lim && sr) { let cant = 0, lev = 0; const names = new Set([...items, ...spellEntries(c)].map(it => String(it.name || '').replace(/^\s*(scroll|wand|staff) of\s+/i, '').trim().toLowerCase())); for (const nm of names) { const sp = sr(nm); if (sp) { if (sp.level === 0) cant++; else lev++; } }
        const bits = []; if (lim.cantrips !== undefined) bits.push(`Cantrips ${cant} of ${lim.cantrips}`); if (lim.known !== undefined) bits.push(`Spells known ${lev} of ${lim.known}`); if (lim.prepared !== undefined) bits.push(`You can prepare ${lim.prepared} spells (your spellbook or list may hold more)`);
        const over = (lim.cantrips !== undefined && cant > lim.cantrips) || (lim.known !== undefined && lev > lim.known);
        if (cant || lev || lim.prepared !== undefined) { const h = el('div', 'ch-hint' + (over ? ' warn' : '')); h.id = 'chspelllim'; h.textContent = bits.join(' · ') + (over ? '. Over the class limit: check your list.' : '.'); wrap.append(h); } } }
    wrap.append(btn('+ Add item', 'pri', () => { if (docked()) undock(); view.editItem = 'new'; render(); })); wrap.lastChild.id = 'chitemadd';
    if (view.editItem) { wrap.append(itemForm(c, view.editItem === 'new' ? null : items.find(i => i.id === view.editItem))); }
    undoRow();
    if (!items.length && !view.editItem) wrap.append(el('p', 'ch-empty', 'No items yet. Add what this character carries.'));
    if (needsKit(c) && !view.editItem) { const kit = btn(`Give ${c.class} starting gear`, 'pri', () => { const snap = ops.snapshot(c.id), have = new Set(items.map(i => i.id)), add = startItems(c).filter(i => !have.has(i.id)), sp = (c.spells || []).length ? [] : startSpells(c); const r = ops.edit(c.id, { items: [...items, ...add], ...(sp.length ? { spells: sp } : {}) }); if (!r.ok) { note.textContent = r.errors.join('; '); return; } render(); offerUndo(`${c.name} has ${add.filter(i => i.equipped).map(i => i.name).join(', ')} ready${sp.length ? ', and spells' : ''}.`, () => { ops.restore(snap); render(); }); });
      kit.id = 'chkit'; kit.title = 'The usual weapons and armor for a new character of this class' + (startSpells(c).length && !(c.spells || []).length ? ', with cantrips and first-level spells' : ''); wrap.append(kit); }   // PD-444: for characters made before they came with gear
    const hv = packRef ? handsOf(c, packRef) : null;
    const load = packRef && rulesetOf(c).load, ld = load && load(c, packRef);   // MD-288: what it all weighs, where the rules count pounds
    if (ld && items.length) { const over = ld.has > ld.most, l = el('div', 'ch-hint' + (over ? ' warn' : ''), `Carries ${ld.has} of ${ld.most} lb` + (over ? '. That is too much: sell or leave something.' : '.')); l.id = 'chload'; wrap.append(l); }
    const same = i => i.equipped || i.attuned || view.editItem === i.id || view.handsFull === i.id ? i.id : JSON.stringify([i.name, i.type, i.uses, i.usesMax, i.recharge, i.notes, i.cost, i.ability]), stacks = new Map(); for (const i of items) stacks.set(same(i), (stacks.get(same(i)) || 0) + 1); const shown = new Set();
    items.forEach((it, idx) => {
      const k = same(it), n = stacks.get(k); if (shown.has(k)) return; shown.add(k);   // equal things are one line: its buttons act on one of them
      const row = el('div', 'ch-item' + (it.uses === 0 ? ' spent' : '') + (it.equipped ? ' eq' : '')); row.dataset.id = it.id;
      const ic = el('span', 'ch-ico'); ic.append(itemIcon(it.type)); ic.title = ITEM_LABELS[it.type] || 'Other';
      const main = el('div', 'ch-grow'); main.append(el('b', '', n > 1 ? `${it.name} ×${n}` : it.name), el('small', '', it.uses === null ? 'Durable' : `${it.uses} use${it.uses === 1 ? '' : 's'} left` + (it.recharge ? ` · back on a ${it.recharge} rest` + (it.usesMax ? ` (to ${it.usesMax})` : '') : ''))); { const lb = ld ? ld.of(it) : 0; if (lb) main.append(el('small', '', ` · ${lb} lb${n > 1 ? ' each' : ''}`)); } if (it.notes) main.append(el('small', 'ch-inotes', it.notes.split('\n')[0].slice(0, 80)));
      const eq = el('label', 'ch-eq'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = it.equipped; cb.setAttribute('aria-label', 'Equipped ' + it.name); cb.onchange = () => {
        if (cb.checked && packRef && handsOf(c, packRef, { equip: it.id }).carried.some(x => x.id === it.id)) { cb.checked = false; view.handsFull = it.id; render(); return; }   // PD-365: both hands are taken: offer to put something away instead of equipping into nothing
        const r = ops.editItem(c.id, it.id, { equipped: cb.checked }); if (!r.ok) showNote(r.errors.join(' ')); render(); }; eq.append(cb, el('span', '', 'Equipped'));
      row.append(ic, main, eq);
      if (packRef && hv && it.equipped) { const hs = hv.held.some(x => x.id === it.id) ? 'In hand' : hv.dropped.some(x => x.id === it.id) ? 'Dropped' : hv.carried.some(x => x.id === it.id) ? 'Carried, hands full' : ''; if (hs) { const b = el('small', 'ch-hand ' + (hs === 'In hand' ? 'on' : 'off'), hs); b.dataset.hand = hs === 'In hand' ? 'held' : hs === 'Dropped' ? 'dropped' : 'carried'; main.append(b); } }   // PD-365: which equipped things are in the two hands
      if (view.handsFull === it.id && hv) {   // PD-365: ticking Equipped with both hands taken
        const off = el('div', 'ch-handoffer'); off.setAttribute('role', 'group'); off.setAttribute('aria-label', 'Hands are full');
        off.append(el('span', '', 'Hands are full. Put away:'));
        for (const h of hv.held) off.append(btn(h.name, '', () => {
          const a = ops.editItem(c.id, h.id, { equipped: false }); if (!a.ok) { showNote(a.errors.join(' ')); return; }
          if (handsOf(ops.find(c.id), packRef, { equip: it.id }).carried.some(x => x.id === it.id)) { render(); return; }   // still no room (a two-handed weapon needs both hands)
          view.handsFull = null; const b = ops.editItem(c.id, it.id, { equipped: true }); if (!b.ok) showNote(b.errors.join(' ')); render(); }));
        off.append(btn('Cancel', 'small', () => { view.handsFull = null; render(); })); row.append(off); }
      { const mg = magicOf(it.name);   // slice 10: a magic item that needs attunement does nothing until it is equipped AND attuned (three at a time)
        if (mg && mg.attune) { const at = el('label', 'ch-eq ch-att'); const ab = el('input'); ab.type = 'checkbox'; ab.checked = !!it.attuned; ab.setAttribute('aria-label', 'Attuned ' + it.name);
          ab.onchange = () => { if (ab.checked && attunedCount(c) >= ATTUNE_MAX) { ab.checked = false; showNote(`You can be attuned to ${ATTUNE_MAX} items at once. Un-attune another first.`); return; } ops.editItem(c.id, it.id, { attuned: ab.checked ? true : undefined }); render(); };
          at.title = `Needs attunement (${mg.note}). Counts only while equipped and attuned.`; at.append(ab, el('span', '', 'Attuned')); row.append(at); }
        else if (mg) { main.append(el('small', 'ch-hint', ` ${mg.note}`)); } }
      if (it.uses !== null) { const use = btn(it.uses === 0 ? 'Empty' : 'Use', 'use', () => {}); use.disabled = it.uses === 0; use.className = 'btn use';
        let armed = false, timer = null; const disarm = () => { armed = false; use.textContent = 'Use'; use.classList.remove('armed'); cancel.hidden = true; clearTimeout(timer); };
        const cancel = btn('Cancel', '', disarm); cancel.hidden = true; cancel.className = 'btn cancel';
        use.onclick = () => { if (!armed) { armed = true; use.textContent = 'Confirm use'; use.classList.add('armed'); cancel.hidden = false; timer = setTimeout(disarm, 6000); return; } const r = ops.useItem(c.id, it.id); if (r.ok) render(); else note.textContent = r.errors.join('; '); };
        row.append(use, cancel); }
      const mv = el('span', 'ch-mv'); const up = btn('▲', '', () => { ops.moveItem(c.id, it.id, -1); render(); }), dn = btn('▼', '', () => { ops.moveItem(c.id, it.id, 1); render(); }); up.disabled = idx === 0; dn.disabled = idx === items.length - 1; up.setAttribute('aria-label', 'Move up'); dn.setAttribute('aria-label', 'Move down'); mv.append(up, dn);
      const ed = btn('Edit', '', () => { if (docked()) undock(); view.editItem = it.id; render(); }); ed.className = 'btn ied';
      { const wr = ['melee', 'ranged', 'twohand'].includes(it.type) && packRef && packRef.weapon ? packRef.weapon(it.name) : null;   // slice 5: a finesse weapon uses the better of Str and Dex unless the player picks
        if (wr && /finesse/i.test(wr.properties || '')) { const nxt = { '': 'str', str: 'dex', dex: undefined }, cur = it.ability || '', ab = btn(`Uses ${cur ? cur.toUpperCase() : 'best of Str/Dex'}`, '', () => { ops.editItem(c.id, it.id, { ability: nxt[cur] }); render(); }); ab.className = 'btn iab'; ab.title = 'Finesse: tap to choose Strength or Dexterity for this weapon, or the better of the two'; row.append(ab); } }
      if (it.cost) { const sl = btn(`Sell ${formatCopper(sellPrice(it.cost))}`, '', () => { const snap = ops.snapshot(c.id), r = ops.sell(c.id, it.id); if (r.ok) { render(); offerUndo(`Sold ${it.name} for ${formatCopper(r.price)}.`, () => { ops.restore(snap); render(); }); } }); sl.className = 'btn isell'; sl.title = 'Sell at half the list price'; row.append(mv, ed, sl); wrap.append(row); return; }
      row.append(mv, ed); wrap.append(row);
    });
    wrap.append(pursePanel(c));   /* playtest 2026-12-16: the items are what the tab is for; coins and the store come after them (the five coin boxes used to push the list off a phone) */
    wrap.append(note);
  }
  function itemForm(c, it) {
    const f = el('div', 'ch-iform'); f.id = 'chiform'; const draft = it ? { ...it } : { name: '', type: 'generic', uses: null, equipped: false, notes: '' };
    const name = el('input'); name.type = 'text'; name.id = 'chiname'; name.maxLength = LIMITS.itemName; name.value = draft.name; name.placeholder = 'Item name'; name.autocomplete = 'off'; name.onkeydown = e => e.stopPropagation();
    const hits = el('div', 'ch-hits'); hits.id = 'chihits';
    const typeRow = el('div', 'ch-types'), uses = el('input'), durable = el('input'), notes = el('textarea');
    const paintTypes = () => { typeRow.replaceChildren(); for (const t of Object.keys(ITEM_ICONS)) { const b = el('button', 'ch-type' + (draft.type === t ? ' on' : '')); b.type = 'button'; b.dataset.t = t; b.title = ITEM_LABELS[t]; b.setAttribute('aria-pressed', draft.type === t); b.append(itemIcon(t, 22), el('small', '', ITEM_LABELS[t])); b.onclick = () => { draft.type = t; if (!it && durable.checked && ['scroll', 'potion', 'food'].includes(t)) { durable.checked = false; uses.value = 1; sync(); }   /* round 9: a new scroll, potion or food is one use unless you say otherwise */ paintTypes(); }; typeRow.append(b); } };
    const sync = () => { uses.disabled = durable.checked; if (durable.checked) uses.value = ''; };
    uses.type = 'number'; uses.min = 0; uses.max = 9999; uses.id = 'chiuses'; uses.inputMode = 'numeric'; uses.value = draft.uses === null ? '' : draft.uses; uses.setAttribute('aria-label', 'Uses left');
    durable.type = 'checkbox'; durable.id = 'chidurable'; durable.checked = draft.uses === null; durable.onchange = sync;
    notes.id = 'chinotes'; notes.maxLength = LIMITS.itemNotes; notes.rows = 3; notes.value = draft.notes || ''; notes.placeholder = 'Notes'; notes.onkeydown = e => e.stopPropagation();
    name.oninput = () => { hits.replaceChildren(); if (it) return; for (const e of librarySearch(getBag().itemLibrary, name.value)) { const h = el('button', 'ch-hit'); h.type = 'button'; h.append(itemIcon(e.type, 18), el('span', '', e.name), el('small', '', e.uses === null ? 'durable' : e.uses + (e.uses === 1 ? ' use' : ' uses'))); h.onclick = () => { name.value = e.name; draft.type = e.type; uses.value = e.uses === null ? '' : e.uses; durable.checked = e.uses === null; notes.value = e.notes || ''; sync(); paintTypes(); hits.replaceChildren(); }; hits.append(h); } };
    paintTypes(); sync();
    const err = el('div', 'ch-errs'); err.setAttribute('role', 'alert');
    const save = btn('Save item', 'pri', () => { if (rcSel.value && (durable.checked || uses.value === '')) { err.textContent = 'To come back on a rest the item needs a number of uses: untick Durable and fill in Uses left (or set Comes back on a rest to Never).'; return; }   // round 14: it used to save as Durable and drop the rest setting
      const patch = { name: name.value.trim(), type: draft.type, uses: durable.checked || uses.value === '' ? null : +uses.value, notes: notes.value, equipped: eqBox.checked, recharge: rcSel.value, usesMax: rcSel.value ? (rcMax.value === '' ? (uses.value === '' ? undefined : +uses.value) : +rcMax.value) : undefined };
      const r = it ? ops.editItem(c.id, it.id, patch) : ops.addItem(c.id, patch); if (r.ok) { view.editItem = null; render(); } else err.textContent = r.errors.join('; '); }); save.id = 'chisave';
    const del = it ? btn('Remove', 'danger', () => { const snap = ops.snapshot(c.id), nm = it.name; ops.removeItem(c.id, it.id); view.editItem = null; render(); offerUndo(`${nm} removed.`, () => { const cur = ops.find(c.id); if (cur && snap) { const back = snap.c.items.find(x => x.id === it.id), at = snap.c.items.findIndex(x => x.id === it.id), items = cur.items.filter(x => x.id !== it.id); items.splice(Math.min(at, items.length), 0, back); ops.edit(c.id, { items }); render(); } }); }) : null; if (del) del.id = 'chidel';
    const lab = (t, n) => { const l = el('label', 'ch-field'); l.append(el('span', '', t), n); return l; };
    const durLab = el('label', 'ch-field'); durLab.append(el('span', '', 'Durable (no uses to count)'), durable);
    const eqBox = el('input'); eqBox.type = 'checkbox'; eqBox.id = 'chiequipped'; eqBox.checked = !!draft.equipped; const eqLab = el('label', 'ch-field'); eqLab.append(el('span', '', 'Equipped (weapons that are equipped get attack and damage rows)'), eqBox);
    const rcSel = el('select'); rcSel.id = 'chirecharge'; for (const [v, t] of [['', 'Never'], ['short', 'Short rest'], ['long', 'Long rest']]) rcSel.append(new Option(t, v)); rcSel.value = draft.recharge || '';
    const rcMax = el('input'); rcMax.type = 'number'; rcMax.min = 1; rcMax.max = 999; rcMax.id = 'chiusesmax'; rcMax.inputMode = 'numeric'; rcMax.placeholder = 'uses'; rcMax.value = draft.usesMax ?? ''; rcMax.setAttribute('aria-label', 'Uses it comes back to');
    const rcLab = el('label', 'ch-field rc'); rcLab.append(el('span', '', 'Comes back on a rest'), rcSel, el('span', 'ch-sub', 'back to'), rcMax);
    const acts = el('div', 'ch-acts'); acts.append(btn('Cancel', '', () => { view.editItem = null; render(); }), ...(del ? [del] : []), save);
    f.append(lab('Name', name), hits, el('div', 'ch-lbl', 'Type'), typeRow, lab('Uses left', uses), durLab, rcLab, eqLab, lab('Notes', notes), err, acts); return f;
  }

  const combo = (input, options, label) => { const cw = el('div', 'ch-combo'), pop = el('div', 'ch-pop'), arrow = el('button', 'ch-arrow', '\u25BE'); arrow.type = 'button'; arrow.setAttribute('aria-label', label); pop.hidden = true;
      input.parentNode.insertBefore(cw, input); cw.append(input, arrow, pop); input.placeholder = 'Pick or type'; input.autocomplete = 'off';
      for (const k of options) { const o = el('button', 'ch-opt', k); o.type = 'button'; o.onclick = () => { input.value = k; pop.hidden = true; input.dispatchEvent(new Event('change')); }; pop.append(o); }
      arrow.onclick = () => { pop.hidden = !pop.hidden; }; input.addEventListener('focus', () => { pop.hidden = true; }); };
  /* ---- stage 8: the creator ---- */
  function createScreen(c) {
    setTitle('New character');
    const sys = c.system || '5e', sh = SHEETS[sys] || SHEETS['5e'], AB = sh.abilities;
    const cr = view.cr || (view.cr = { design: '', name: '', species: '', cls: '', background: '', leaning: 'balanced', method: 'roll', scores: {}, auto: true, level: 1 });
    cr.gen = cr.gen || {};   // creator fields the app generated (not typed): the dice and Fill it all in replace these, never a typed value
    const lean = LEANINGS[cr.leaning] || LEANINGS.balanced, again = () => go('create', c.id);
    const w = el('div', 'ch-sheet ch-create');
    const cancel = () => { ops.remove(c.id); go('list'); };
    const text = (key, max, ph) => { const i = el('input'); i.type = 'text'; i.maxLength = max; i.value = cr[key]; i.placeholder = ph || ''; i.oninput = () => { cr[key] = i.value; delete cr.gen[key]; }; i.onkeydown = e => e.stopPropagation(); return i; };
    const line = (label, input, dice, id) => { const l = el('label', 'ch-field'), g = el('div', 'ch-rowdice'); if (id) input.id = id; g.append(input); l.append(el('span', '', label), g); w.append(l); return { g, input, dice: () => { const d = btn('', '', dice); d.append(gi('dice', 20)); d.className = 'btn dice'; d.setAttribute('aria-label', 'Random ' + label); if (id) d.id = id + '-dice'; g.append(d); } }; };
    const nameL = line('Name', text('name', LIMITS.name, 'Name'), () => { cr.name = randomName(rng, { species: cr.species }); cr.gen.name = true; again(); }, 'chcrname'); nameL.dice();
    const spL = line('Species', text('species', 40), () => { cr.species = randomOption(rng, 'species', sys); cr.gen.species = true; again(); }, 'chcrspecies'); combo(spL.input, sh.species || [], 'Standard species'); spL.dice();
    const clL = line('Class', text('cls', 40), () => { cr.cls = randomOption(rng, 'class', sys, lean); cr.gen.cls = true; again(); }, 'chcrclass'); combo(clL.input, Object.keys(sh.classes || {}), 'Standard classes'); clL.dice();
    const bgL = line('Background', text('background', 40), () => { cr.background = randomOption(rng, 'background', sys); cr.gen.background = true; again(); }, 'chcrbg'); combo(bgL.input, sh.backgrounds || [], 'Standard backgrounds'); bgL.dice();
    { const li = el('input'); li.type = 'number'; li.min = 1; li.max = sh.maxLevel || 20; li.value = cr.level || 1; li.id = 'chcrlevel'; li.inputMode = 'numeric'; li.onkeydown = e => e.stopPropagation(); li.oninput = () => { cr.level = Math.max(1, Math.min(sh.maxLevel || 20, Math.floor(+li.value) || 1)); }; line('Level', li); w.append(el('div', 'ch-hint', 'Starting XP is set to that level\'s threshold, and Max HP starts at what 5e gives for that level (the average per level). Change either in Edit.')); }
    { const l = el('div', 'ch-lbl', 'Dice design'); w.append(l, designPicker(cr.design, d => { cr.design = d; }, { label: () => `${cr.name.trim() || 'New character'}'s dice`, made: cr.made || (cr.made = {}) })); w.append(el('div', 'ch-hint', 'Default: no design of its own; the dice look like whatever is on the mat.')); }
    const ls = el('select'); ls.id = 'chcrlean'; for (const [k, v] of Object.entries(LEANINGS)) ls.append(new Option(v.label, k)); ls.value = cr.leaning; ls.onchange = () => { cr.leaning = ls.value; again(); };
    const lL = el('label', 'ch-field'); lL.append(el('span', '', 'Leaning'), ls); w.append(lL);
    const abbr = a => (ABILITY_NAMES[a] || a).slice(0, 3).toUpperCase(), rules = a => diceRule(lean, a);
    w.append(el('div', 'ch-hint', cr.leaning === 'balanced' ? 'No leaning: every score is 4d6, keep the best 3.' : `${lean.label}: ` + AB.map(a => `${abbr(a)} ${rules(a).notation}`).join(', ') + '. The rule is shown on each roll.'));
    // how to make the scores
    const METHODS = [['roll', 'Roll'], ['array', 'Standard array'], ['buy', 'Point buy'], ['type', 'Type them later']], mrow = el('div', 'ch-chips'); mrow.id = 'chcrmethods';
    for (const [k, t] of METHODS) { const b = el('button', 'ch-chip' + (cr.method === k ? ' trait' : ''), t); b.type = 'button'; b.dataset.m = k; b.setAttribute('aria-pressed', cr.method === k); b.onclick = () => { if (cr.method !== k) { cr.method = k; cr.scores = k === 'buy' ? Object.fromEntries(AB.map(a => [a, { total: 8 }])) : {}; } again(); }; mrow.append(b); }
    w.append(el('div', 'ch-lbl', 'Starting scores'), mrow);   // PD-142.14.49: the per-method hint follows
    { const H = { roll: 'Each score is thrown as dice; the rule is shown beside it (the classic is 4d6, drop the lowest die). "To the mat" throws real dice, ⚡ rolls instantly, ⇄ swaps a score with the next ability.',
        array: `Hand out ${STANDARD_ARRAY.join(', ')} once each, one per ability. Every character gets the same total; "Fill by leaning" puts the high ones where your leaning favours.`,
        buy: `Every score starts at ${POINT_BUY.min} and you spend ${POINT_BUY.budget} points raising them (up to ${POINT_BUY.max}). Each step costs 1 point up to 13, then 2 points per step (14 costs 7 in all, 15 costs 9).`,
        type: 'Scores stay at 10 for now; set them in Edit whenever you like (for example from a paper sheet).' };
      w.append(el('div', 'ch-hint', H[cr.method] || '')); }
    const val = a => cr.scores[a] ? cr.scores[a].total : null, panel = el('div', 'ch-scores'); panel.id = 'chcrscores';
    const setScore = (a, r) => { cr.scores[a] = r; again(); };
    const swap = (i) => { const a = AB[i], b = AB[i + 1], t = cr.scores[a]; if (cr.scores[b]) cr.scores[a] = cr.scores[b]; else delete cr.scores[a]; if (t) cr.scores[b] = t; else delete cr.scores[b]; again(); };
    AB.forEach((a, i) => {
      const row = el('div', 'ch-scorerow'); row.dataset.ab = a; row.append(el('b', '', abbr(a)));
      if (cr.method === 'roll') {
        const rl = rules(a); row.append(el('span', 'ch-rule', rl.text), el('span', 'ch-sval', val(a) ?? '–'));
        if (cr.scores[a] && cr.scores[a].dice) row.title = cr.scores[a].dice.join(' ');
        const mat = btn(cr.scores[a] ? 'Throw again' : 'To the mat', '', () => rollNotation(c.id, rl.notation, `${ABILITY_NAMES[a]} score`, v => { cr.scores[a] = { total: v, rule: rl.notation }; go('create', c.id); })); mat.dataset.act = 'mat';
        const q = btn('⚡', '', () => { const r = rollScore(rng, rl); setScore(a, { ...r, rule: rl.notation }); }); q.dataset.act = 'quick'; q.setAttribute('aria-label', 'Quick roll ' + a); q.title = 'Quick roll';
        const sw = btn('⇄', '', () => swap(i)); sw.disabled = i === AB.length - 1; sw.title = 'Swap with the next ability'; sw.setAttribute('aria-label', 'Swap with the next ability'); row.append(mat, q, sw);
      } else if (cr.method === 'array') {
        const used = Object.entries(cr.scores).filter(([k]) => k !== a).map(([, v]) => v.total), sel = el('select'); sel.dataset.ab = a; sel.setAttribute('aria-label', `${ABILITY_NAMES[a]} score`); sel.append(new Option('–', ''));   // PD-142.14.4.1.5: named for screen readers and drivers
        const left = [...STANDARD_ARRAY]; for (const u of used) { const k = left.indexOf(u); if (k >= 0) left.splice(k, 1); } for (const v of [...new Set([...left, val(a)].filter(x => x))].sort((x, y) => y - x)) sel.append(new Option(v, v)); sel.value = val(a) ?? '';
        sel.onchange = () => { if (sel.value) cr.scores[a] = { total: +sel.value }; else delete cr.scores[a]; again(); }; row.append(sel);
      } else if (cr.method === 'buy') {
        const cur = val(a) || 8, total = pointBuyCost(Object.fromEntries(AB.map(x => [x, val(x) || 8]))), left = POINT_BUY.budget - total;
        const dn = btn('−', '', () => { cr.scores[a] = { total: cur - 1 }; again(); }), up = btn('+', '', () => { cr.scores[a] = { total: cur + 1 }; again(); }); dn.disabled = cur <= POINT_BUY.min; up.disabled = cur >= POINT_BUY.max || (POINT_BUY.cost[cur + 1] - POINT_BUY.cost[cur]) > left; dn.dataset.act = 'minus'; up.dataset.act = 'plus';
        row.append(el('span', 'ch-sval', cur), dn, up);
      } else row.append(el('span', 'ch-hint', 'Left at 10: set them in Edit.'));
      panel.append(row);
    });
    if (cr.method === 'buy') { const t = pointBuyCost(Object.fromEntries(AB.map(x => [x, val(x) || 8]))); panel.append(el('div', 'ch-hint', `${POINT_BUY.budget - t} of ${POINT_BUY.budget} points left`)); }
    w.append(panel);
    const tools = el('div', 'ch-acts');
    if (cr.method === 'roll') { const empty = AB.filter(a => !cr.scores[a]), part = empty.length > 0 && empty.length < AB.length;   // findings PD-142.14.4.1.1: with some scores already thrown, only the empty ones are rolled
      const all = btn(part ? 'Roll the rest ⚡' : 'Roll all six ⚡', '', () => { const todo = part ? empty : AB; if (!part) cr.scores = {}; for (const a of todo) { const rl = rules(a), r = rollScore(rng, rl); cr.scores[a] = { ...r, rule: rl.notation }; } again(); }); all.id = 'chcrall'; tools.append(all); }
    if (cr.method === 'array') { const by = btn('Fill by leaning', '', () => { const m = arrayByLeaning(lean, AB); cr.scores = Object.fromEntries(AB.map(a => [a, { total: m[a] }])); again(); }); by.id = 'chcrarray'; tools.append(by); }
    w.append(tools);
    const acRow = el('label', 'ch-field'), acIn = el('input'); acIn.type = 'number'; acIn.id = 'chcrac'; acIn.min = 0; acIn.max = 40; acIn.placeholder = 'optional'; acIn.value = cr.ac ?? ''; acIn.oninput = () => { cr.ac = acIn.value; }; acRow.append(el('span', '', 'Armor class'), acIn);
    const frRow = el('label', 'ch-field chk'), frBox = el('input'); frBox.type = 'checkbox'; frBox.id = 'chcrrules'; frBox.checked = !cr.freeform; const frNote = el('small', '', cr.freeform ? 'Off: any saves and skills can be chosen freely, and every trait is offered. Turn on to follow the class rules.' : 'Class saves are filled in for you and skills are limited to the class picks plus extras from the background. Turn off to choose any saves and skills freely.'); frBox.onchange = () => { cr.freeform = !frBox.checked; frNote.textContent = cr.freeform ? 'Off: any saves and skills can be chosen freely, and every trait is offered. Turn on to follow the class rules.' : 'Class saves are filled in for you and skills are limited to the class picks plus extras from the background. Turn off to choose any saves and skills freely.'; }; frRow.append(frBox, el('b', '', 'Standard rules'), frNote); w.append(acRow, frRow);
    const auto = el('label', 'ch-field'), ab = el('input'); ab.type = 'checkbox'; ab.id = 'chcrauto'; ab.checked = cr.auto; ab.onchange = () => { cr.auto = ab.checked; }; auto.append(el('span', '', 'Pick alignment, skills and spells for me'), ab); w.append(auto);
    const gear = el('label', 'ch-field'), gb = el('input'); gb.type = 'checkbox'; gb.id = 'chcrgear'; gb.checked = cr.gear !== false; gb.onchange = () => { cr.gear = gb.checked; }; gear.append(el('span', '', 'Starting weapons and armor for the class'), gb); w.append(gear);
    const err = el('div', 'ch-errs'); err.setAttribute('role', 'alert');
    const everything = btn('Fill it all in for me', '', () => { /* round 9: typed values stay; empty or generated ones are (re)generated, so pressing it again rerolls them */ const gen = (k, f) => { if (!cr[k].trim() || cr.gen[k]) { cr[k] = f(); cr.gen[k] = true; } }; gen('species', () => randomOption(rng, 'species', sys)); gen('name', () => randomName(rng, { species: cr.species })); gen('cls', () => randomOption(rng, 'class', sys, lean)); gen('background', () => randomOption(rng, 'background', sys)); cr.method = 'roll'; cr.scores = {}; for (const a of AB) { const rl = rules(a), r = rollScore(rng, rl); cr.scores[a] = { ...r, rule: rl.notation }; } cr.filled = 'Filled in: scores' + (cr.auto ? ', alignment and skills' : '') + ['name', 'species', 'class', 'background'].filter(k => cr.gen[k]).map(k => ', ' + k).join('') + '. Typed entries were kept; press again to roll the generated ones anew.'; again(); }); everything.id = 'chcrall-in';
    const finish = btn('Create', 'pri', () => {
      if (cr.method !== 'type' && AB.some(a => val(a) === null)) { err.textContent = `Give ${AB.filter(a => val(a) === null).map(a => ABILITY_NAMES[a]).join(', ')} a value, or choose "Type them later".`; return; }
      const scores = Object.fromEntries(AB.map(a => [a, cr.method === 'type' ? 10 : val(a)])), q = quickCharacter(rng, { system: sys, leaning: cr.leaning, name: cr.name.trim() || undefined, scores, alignment: cr.auto, skills: cr.auto, gear: false, spells: false, species: cr.species.trim(), background: cr.background.trim(), class: cr.cls.trim() || undefined });
      const patch = { ...q.patch, name: q.patch.name }; if (!cr.cls.trim()) { patch.class = q.patch.class; }
      { const t = new Set(patch.traits || []); for (const k of traitsForSpecies(patch.species)) t.add(k); if (t.size) patch.traits = [...t]; }   // a Halfling gets Halfling Lucky
      if (String(cr.ac ?? '').trim() !== '') patch.ac = +cr.ac; if (cr.freeform) patch.freeform = true; if (cr.design) patch.design = cr.design;
      if ((cr.level || 1) > 1) { patch.level = cr.level; patch.xp = (sh.xp || [])[cr.level - 1] || 0; } { const g = hpGuide({ ...c, ...patch }); if (g) patch.hp = { max: g.total, cur: g.total }; }   // round 10: Max HP starts at what 5e gives for the level (average per level); Edit changes it   // decision 7: a starting level sets XP to its threshold
      { const who = { ...c, ...patch }, items = cr.gear === false ? [] : startItems(who), spells = cr.auto ? startSpells(who) : []; if (items.length) patch.items = items; if (spells.length) patch.spells = spells; }   // PD-444
      const r = ops.edit(c.id, patch); if (!r.ok) { err.textContent = r.errors.join('; '); return; }
      ops.note(c.id, `Created: ${[patch.species, patch.class].filter(Boolean).join(' ')} (${lean.label}). ` + AB.map(a => `${abbr(a)} ${scores[a]}${cr.scores[a] && cr.scores[a].rule ? ' (' + cr.scores[a].rule + ')' : ''}`).join(', ')); go('sheet', c.id);
    }); finish.id = 'chcrfinish';
    const acts = el('div', 'ch-acts'); acts.append(btn('Cancel', '', cancel), everything, btn('Skip to the full form', '', () => { const p = {}; if (cr.name.trim()) p.name = cr.name.trim(); if (cr.species.trim()) p.species = cr.species.trim(); if (cr.cls.trim()) p.class = cr.cls.trim(); if (cr.background.trim()) p.background = cr.background.trim(); if (String(cr.ac ?? '').trim() !== '') p.ac = +cr.ac; if (cr.design) p.design = cr.design; if ((cr.level || 1) > 1) { p.level = cr.level; p.xp = (sh.xp || [])[cr.level - 1] || 0; } if (Object.keys(p).length) ops.edit(c.id, p); go('edit', c.id); })   /* PD-142.14.12: what was typed in the creator carries into the Edit form */, finish); acts.querySelectorAll('.btn')[2].id = 'chcrhand'; acts.querySelectorAll('.btn')[2].title = 'Skip the creator: open the full Edit form for this character, with what you have typed so far. Nothing is rolled or generated.';
    if (cr.filled) { const fh = el('div', 'ch-hint'); fh.id = 'chcrfilled'; fh.textContent = cr.filled; w.append(fh); }
    w.append(err, acts);
    const topActs = el('div', 'ch-acts ch-acts-top'); topActs.append(btn('Cancel', '', cancel), btn('Fill it all in for me', '', () => everything.click()), btn('Skip to the full form', '', () => acts.querySelectorAll('.btn')[2].click()), btn('Create', 'pri', () => finish.click()));   // owner 2026-12-12 (card .12): the creator's controls are at the top as well, like Edit; the buttons below are the same ones
    root.replaceChildren(bar('New character', cancel), topActs, w);
  }

  function edit(c) {
    setTitle('Edit ' + c.name);
    const f = el('div', 'ch-form'), errs = el('div', 'ch-errs'); errs.setAttribute('role', 'alert');
    const field = (label, input) => { const l = el('label', 'ch-field'); l.append(el('span', '', label), input); f.append(l); return input; };
    const num = (v, lo, hi, w) => { const i = el('input'); i.type = 'number'; i.min = lo; i.max = hi; i.inputMode = 'numeric'; if (v !== undefined && v !== null) i.value = v; if (w) i.className = w; return i; };
    const text = (v, max) => { const i = el('input'); i.type = 'text'; i.maxLength = max; i.value = v || ''; return i; };
    const name = field('Name', text(c.name, LIMITS.name)); name.id = 'chname';
    // Class: pick from the standard 5e list or write your own (a datalist); one class only for now (owner 2026-12-11)
    const sys = SHEETS[c.system || '5e'] || SHEETS['5e'], CLASS_DIE = Object.fromEntries(Object.entries(sys.classes || {}).map(([k, r]) => [k, r.die]));   // a system supplies its own classes, species and backgrounds
    const cls = field('Class', text(c.class, 40)); cls.id = 'chclass';
    // a styled list in the page's own look (a native datalist popup cannot be styled): the arrow opens it, a pick fills the field, typing still works
    // a styled list in the page's own look (a native datalist popup cannot be styled): the arrow opens it, a pick fills the field, typing still works
    // "Species" is the 2024 Player's Handbook's word for what earlier editions called race; write-in is always allowed
    const subOpts = subclassesFor(c.class).map(x => x.name), subclass = field('Subclass', text(c.subclass, 40)); subclass.id = 'chsubclass'; combo(subclass, subOpts, 'SRD subclass');
    const species = field('Species', text(c.species, 40)); species.id = 'chspecies'; combo(species, sys.species || [], 'Standard species');
    const background = field('Background', text(c.background, 40)); background.id = 'chbackground'; combo(background, sys.backgrounds || [], 'Standard backgrounds');
    combo(cls, Object.keys(CLASS_DIE), 'Standard classes');
    for (const [inp, id, make] of [[name, 'chname', () => randomName(rng, { species: species.value })], [species, 'chspecies', () => randomOption(rng, 'species', c.system || '5e')], [cls, 'chclass', () => randomOption(rng, 'class', c.system || '5e')], [background, 'chbackground', () => randomOption(rng, 'background', c.system || '5e')]]) {
      const d = btn('', '', () => { inp.value = make(); inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new Event('change')); }); d.append(gi('dice', 20)); d.className = 'btn dice'; d.id = id + '-dice'; d.setAttribute('aria-label', 'Random ' + id.slice(2)); inp.closest('label').append(d); }
    const lvl = field('Level', num(levelOf(c), 1, 20)); lvl.id = 'chlevel';
    const xpF = field('XP', num(c.xp || 0, 0, 9999999)); xpF.id = 'chxp';
    const spd = field('Speed (feet)', num(c.speed, 0, 120)); spd.id = 'chspeedin'; spd.placeholder = String(speedOf({ species: c.species })); const mvF = field('Other movement', text(c.moves, 120)); mvF.id = 'chmoves'; mvF.placeholder = 'fly 30, swim 20';
    const ac = field('Armor class', num(c.ac, 0, 40)); ac.id = 'chac';
    const hp = field('Max HP', num(c.hp && c.hp.max, 1, 9999)); hp.id = 'chhp';
    const castSel = el('select'); castSel.id = 'chcast'; castSel.append(new Option('From the class', '')); for (const a of ABILITIES) castSel.append(new Option(ABILITY_NAMES[a] || a, a)); castSel.value = c.castAbility || ''; field('Spellcasting ability', castSel);   // PD-142.14.15
    const slotIn = {}; { const row = el('div', 'ch-slotedit'), tbl = slotMax({ ...c, slots: undefined }); row.append(el('div', 'ch-lbl', 'Spell slots per level (blank: from the class)'));
      const g = el('div', 'ch-statgrid'); for (let l = 1; l <= 9; l++) { const cell = el('div', 'ch-sg'); cell.append(el('small', '', 'L' + l)); const inp = el('input'); inp.type = 'number'; inp.min = 0; inp.max = 9; inp.id = 'chsl-' + l; inp.inputMode = 'numeric'; inp.placeholder = String(tbl[l - 1] || 0); inp.value = c.slots && c.slots.max && Number.isInteger(c.slots.max[l]) ? c.slots.max[l] : ''; inp.setAttribute('aria-label', 'Level ' + l + ' slots'); slotIn[l] = inp; cell.append(inp); g.append(cell); }
      row.append(g); f.append(row); }
    const hpHint = el('div', 'ch-hint'); hpHint.id = 'chhphint'; f.append(hpHint);   // a typed max HP always wins; this only shows what 5e would give
    const showHint = () => { const g = hpGuide({ ...c, level: +lvl.value || 1, hitDie: hd.value ? +hd.value : undefined, stats: Object.fromEntries(ABILITIES.map(a => [a, { base: +(base[a] || { value: 10 }).value || 10, bonus: +((bonus[a] || { value: 0 }).value) || 0 }])) }); hpHint.textContent = g ? `5e would give ${g.total} (first level ${g.first}, then ${g.perLevel} a level on average). Your number is used as typed.` : 'Pick a hit die to see what 5e would give.'; };
    const hd = el('select'); hd.id = 'chhd'; hd.append(new Option('none', '')); for (const d of sys.hitDice || HIT_DICE) hd.append(new Option('d' + d, d)); hd.value = c.hitDie || (CLASS_DIE[c.class] ? String(CLASS_DIE[c.class]) : ''); field('Hit die', hd);   // round 10: a standard class opens with its hit die
    cls.addEventListener('change', () => { const d = CLASS_DIE[cls.value.trim()]; if (d) hd.value = String(d); });   // a standard class sets the hit die (owner 2026-12-11); a write-in class leaves it alone
    const grid = el('div', 'ch-statgrid'); const base = {}, bonus = {};
    for (const a of ABILITIES) { const v = c.stats && c.stats[a], b = typeof v === 'number' ? v : (v && v.base) || 10, x = v && typeof v === 'object' ? (v.bonus || 0) : 0;
      const cell = el('div', 'ch-sg'); cell.append(el('small', '', ABILITY_NAMES[a].slice(0, 3)));
      base[a] = num(b, 1, 40); base[a].id = 'chb-' + a; bonus[a] = num(x || '', -20, 20); bonus[a].id = 'chx-' + a; bonus[a].placeholder = '+0'; bonus[a].setAttribute('aria-label', a + ' bonus'); base[a].setAttribute('aria-label', a + ' base');
      cell.append(base[a], bonus[a]); grid.append(cell); }
    let design = c.design || ''; f.append(el('div', 'ch-lbl', 'Dice design'), designPicker(design, d => { design = d; }, { label: () => `${name.value.trim() || 'New character'}'s dice`, beforeEdit: () => { const b = [...root.querySelectorAll('button')].find(x => x.textContent === 'Save'); if (b) b.click(); return view.mode === 'sheet'; } }));
    f.append(el('div', 'ch-lbl', 'Scores: base, then optional bonus'), grid);
    const skills = { ...((c.proficient && c.proficient.skills) || {}) }, saves = new Set((c.proficient && c.proficient.saves) || []), traits = new Set(c.traits || []);
    const repaints = []; const chipRow = (title, items, on, tap, cls2) => { f.append(el('div', 'ch-lbl', title)); const row = el('div', 'ch-chips'); for (const it of items) { const ch = el('button', 'ch-chip'); ch.type = 'button'; ch.dataset.k = it.k; const paint = () => { const s = on(it.k); ch.className = 'ch-chip' + (s ? ' trait' : '') + (cls2 && cls2(it.k) ? ' locked' : ''); ch.textContent = (title === 'Traits' && s ? '✓ ' : '') + it.label + (s >= 2 ? ' (' + ((sh.rankNames || [])[s] || 'expert') + ')' : ''); ch.setAttribute('aria-pressed', !!s); }; ch.onclick = () => { const refused = tap(it.k) === false; repaints.forEach(r => r()); if (!refused) refreshRules(); }; paint(); repaints.push(paint); row.append(ch); } f.append(row); };
    const sh = SHEETS[c.system || '5e'];
    // Standard rules (owner 2026-12-11): for a standard class the saves come from the class and skills are limited (class picks plus background extras); the switch turns it all off for a free pick.
    const ruleRow = el('label', 'ch-field chk'); const ruleBox = el('input'); ruleBox.type = 'checkbox'; ruleBox.id = 'chrules'; ruleBox.checked = !c.freeform; const ruleSmall = el('small', '', c.freeform ? 'Off: any saves and skills can be chosen freely, and every trait is offered. Turn on to follow the class rules.' : 'Class saves are filled in for you and skills are limited to the class picks plus extras from the background. Turn off to choose any saves and skills freely.'); ruleBox.addEventListener('change', () => { ruleSmall.textContent = ruleBox.checked ? 'Class saves are filled in for you and skills are limited to the class picks plus extras from the background. Turn off to choose any saves and skills freely.' : 'Off: any saves and skills can be chosen freely, and every trait is offered. Turn on to follow the class rules.'; }); ruleRow.append(ruleBox, el('b', '', 'Standard rules'), ruleSmall);
    const ruleNote = el('div', 'ch-hint'); ruleNote.id = 'chrulenote'; f.append(ruleRow, ruleNote);
    const rules = () => (ruleBox.checked ? classRules(cls.value, c.system) : null);
    const refreshRules = () => { const r = rules(); ruleRow.hidden = !classRules(cls.value, c.system);
      if (!r) { ruleNote.textContent = classRules(cls.value, c.system) ? 'Off: pick any skills and saves.' : 'Write-in class: pick any skills and saves.'; return; }
      const rep = proficiencyReport(r, skills, [...saves]);
      ruleNote.textContent = `${cls.value.trim()}: ${rep.picked} of ${rep.limit} skills (${r.pick} from the class${r.skills ? ' list, shown bold' : ', any'}, ${r.extraSkills} from a background); saves ${r.saves.join(' and ')} come from the class, ${r.extraSaves} more from a race or feat.`; };
    const classSkill = k => { const r = rules(); return !!r && !!r.skills && r.skills.includes(k); };
    const applyClass = () => { const r = rules(); if (r) { const keep = [...saves].filter(a => !r.saves.includes(a)).slice(0, (r.extraSaves ?? 0)); saves.clear(); r.saves.forEach(a => saves.add(a)); keep.forEach(a => saves.add(a)); } repaints.forEach(q => q()); refreshRules(); };
    cls.addEventListener('change', applyClass); ruleBox.onchange = applyClass;
    if (ruleBox.checked && classRules(cls.value, c.system)) applyClass();   // round 9: a class typed in the creator (Fill in by hand) gets its class saves when Edit opens, not only after the class field changes
    chipRow('Proficient skills (tap again to raise the rank)', Object.keys(sh.skills).map(k => ({ k, label: k })), k => skills[k] || 0, k => { const n = ((skills[k] || 0) + 1) % (sh.rankNames ? sh.rankNames.length : 3), before = skills[k]; if (n) skills[k] = n; else delete skills[k]; const r = rules();
      if (r && n === 1 && proficiencyReport(r, skills, [...saves]).problems.some(p => /skills/.test(p))) { if (before) skills[k] = before; else delete skills[k]; ruleNote.textContent = `Not allowed: ${k} would break the ${cls.value.trim()} limits. Switch Standard rules off to pick freely.`; ruleNote.classList.add('warn'); setTimeout(() => ruleNote.classList.remove('warn'), 2500); return false; } },
      k => classSkill(k));
    chipRow('Saving throws', ABILITIES.map(k => ({ k, label: k })), k => saves.has(k), k => { const r = rules(); if (r && r.saves.includes(k)) return; if (saves.has(k)) { saves.delete(k); return; } if (r && [...saves].filter(a => !r.saves.includes(a)).length >= r.extraSaves) { ruleNote.textContent = `Only ${r.extraSaves} save beyond the class pair; untick the extra one first.`; return; } saves.add(k); },
      k => { const r = rules(); return !!r && r.saves.includes(k); });
    chipRow('Traits', Object.entries(TRAITS).filter(([k, t]) => c.freeform || traits.has(k) || traitFits(t, c)).map(([k, t]) => ({ k, label: t.name })), k => traits.has(k), k => { traits.has(k) ? traits.delete(k) : traits.add(k); });
    refreshRules(); showHint();
    for (const e of [lvl, hd, ...Object.values(base), ...Object.values(bonus)]) { e.addEventListener('input', showHint); e.addEventListener('change', showHint); }
    const build = () => { const c0 = ops.find(c.id) || c;   // HP and slots go on being used while the form is open
      const patch = { name: name.value.trim() || c.name, class: cls.value.trim() || undefined, subclass: subclass.value.trim() || undefined, species: species.value.trim() || undefined, background: background.value.trim() || undefined, level: +lvl.value || 1, xp: xpF.value === '' ? 0 : +xpF.value, ac: ac.value === '' ? undefined : +ac.value,
        hitDie: hd.value ? +hd.value : undefined, hp: hp.value === '' ? undefined : { max: +hp.value, cur: (c0.hp && c0.hp.cur !== undefined && c0.hp.cur < c0.hp.max) ? Math.min(c0.hp.cur, +hp.value) : +hp.value },
        stats: Object.fromEntries(ABILITIES.map(a => [a, +bonus[a].value ? { base: +base[a].value, bonus: +bonus[a].value } : { base: +base[a].value }])),
        proficient: { skills, saves: [...saves] }, traits: [...traits], freeform: ruleBox.checked ? undefined : true, design: design || undefined, castAbility: castSel.value || undefined, speed: spd.value === '' ? undefined : +spd.value, moves: mvF.value.trim() || undefined,
        slots: (() => { const mx = {}; for (let l = 1; l <= 9; l++) if (slotIn[l].value !== '') mx[l] = +slotIn[l].value; const cur = { ...(c0.slots || {}) }; if (Object.keys(mx).length) cur.max = mx; else delete cur.max; return Object.keys(cur).length ? cur : undefined; })() };
      if (ruleBox.checked && patch.species !== c.species) for (const k of traitsForSpecies(patch.species)) if (!patch.traits.includes(k)) patch.traits.push(k);   // changing species to Halfling adds Halfling Lucky (it can be switched off again)
      return patch; };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), was = structuredClone(c), first = build();
    const save1 = () => {
      const patch = build(), cur = ops.find(c.id) || c; for (const k of Object.keys(patch)) if (same(patch[k], first[k]) && !same(cur[k], was[k])) delete patch[k];   // MD-45: not touched here, changed elsewhere meanwhile (XP, a level): that stays
      const problems = []; if (!name.value.trim()) problems.push('Give the character a name.'); if (hp.value !== '' && !(+hp.value >= 1)) problems.push('Max HP must be 1 or more.');   // round 12: say it plainly, next to the Save the player just pressed
      if (problems.length) { errs.replaceChildren(...problems.map(e => el('div', '', e))); errs.scrollIntoView({ block: 'center' }); return; }
      const r = ops.edit(c.id, patch);
      if (!r.ok) { errs.replaceChildren(...r.errors.map(e => el('div', '', e))); errs.scrollIntoView({ block: 'center' }); return; }
      go('sheet', c.id);
    };
    // PD-142.14.46: Delete / Cancel / Save sit at the top beside the heading (controls default to the top); a sticky copy stays at the bottom for long scrolls.
    // PD-448 (owner, 2026-12-22): one question, one tap (it asked for the name to be typed before); an Undo bar follows.
    const openDelete = () => {
      let box = f.querySelector('#chdelbox'); if (box) { box.remove(); return; }
      box = el('div', 'ch-delbox'); box.id = 'chdelbox'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-label', `Really delete ${c.name}?`);
      const go1 = btn('Really delete', 'danger', () => { const snap = ops.snapshot(c.id), who = c.name; ops.remove(c.id); go('list'); offerUndo(`${who} deleted.`, () => { ops.restore(snap); go('sheet', snap.c.id); }); }); go1.id = 'chdelgo';
      const acts = el('div', 'ch-acts'); acts.append(btn('Keep', '', () => box.remove()), go1);
      box.append(el('div', 'ch-delwarn', `Really delete ${c.name}?`), acts); f.prepend(box); box.scrollIntoView({ block: 'nearest' }); go1.focus({ preventScroll: true });
    };
    const dels = [];
    const mkActs = top => {
      const del = btn('Delete', 'danger', openDelete);
      if (top) del.dataset.top = '1'; dels.push(del);
      const acts = el('div', top ? 'ch-acts ch-acts-top' : 'ch-acts'); acts.append(del, btn('Cancel', '', () => go('sheet', c.id)), btn('Save', 'pri', save1)); return acts;
    };
    f.append(errs, mkActs(false));
    root.replaceChildren(withChip(bar('Edit ' + c.name, () => go('sheet', c.id), null, mkActs(true)), c), f);
  }

  function levelupScreen(c) {
    setTitle('Level up ' + c.name);
    const w = el('div', 'ch-sheet'), d = c.hitDie, con = modOf(c, (SHEETS[c.system || '5e'] || SHEETS['5e']).hpAbility || 'con'), next = levelOf(c) + 1, guide = hpGuide(c);
    w.append(el('div', 'ch-lead', `Level ${levelOf(c)} → ${next}`));
    const flatHp = flatHpOf(c);
    if ((!flatHp && !((SHEETS[c.system || '5e'] || SHEETS['5e']).hitDice || HIT_DICE).includes(d)) || !c.hp) { w.append(el('div', 'ch-hint warn', 'Set a hit die and max HP in Edit first.')); root.replaceChildren(bar('Level up', () => go('sheet', c.id)), w); return; }
    const avg = flatHp || Math.floor(d / 2) + 1, gainOf = r => Math.max(1, r + con);
    if (flatHp) view.lvRoll = null;   // a fixed HP per level: nothing to roll
    w.append(el('div', 'ch-hint', flatHp ? `This system gives ${flatHp} HP per level plus the HP ability (${signed(con)}), at least 1.` : `Hit die d${d}, Con ${signed(con)}. HP gained is the die plus Con, at least 1. The roll is final once applied.`));
    const res = el('div', 'ch-result'); res.id = 'chlvres';
    const show = () => { const r = view.lvRoll; res.textContent = r === undefined ? 'No roll yet.' : r === null ? `Average: ${avg} ${signed(con)} = +${gainOf(avg)} HP (${c.hp.max} → ${c.hp.max + gainOf(avg)})` : `Rolled ${r}: ${r} ${signed(con)} = +${gainOf(r)} HP (${c.hp.max} → ${c.hp.max + gainOf(r)})`; apply.disabled = r === undefined; if (guideEl) { const gain = r === undefined ? null : gainOf(r === null ? avg : r); guideEl.textContent = `5e average max HP at level ${next} would be ${hpGuide({ ...c, level: next }).total}; ` + (gain === null ? `yours is ${c.hp.max} now.` : `yours will be ${c.hp.max + gain}.`); } };
    const mat = btn('To the mat', 'pri', () => { rollDie(c.id, d, `Level ${next} hit die`, v => { view.lvRoll = v; go('levelup', c.id); }); });
    mat.id = 'chlvmat'; mat.title = `Puts a d${d} on the mat; you roll it`; mat.textContent = `To the mat (you throw the d${d})`;
    const avgB = btn(`Take the average (${avg})`, '', () => { view.lvRoll = null; show(); }); avgB.id = 'chlvavg';
    const apply = btn('Apply level ' + next, 'pri', () => { const snap = ops.snapshot(c.id); const r = ops.levelUp(c.id, view.lvRoll === undefined ? NaN : view.lvRoll, isAsi && Object.values(picks).some(v => v) ? { ...picks } : null); if (r.ok) { view.lvRoll = undefined; view.asi = undefined; if (spellLines.length) { view.sub = 'spells'; view.lvSpells = { level: next, lines: spellLines }; } go('sheet', c.id); offerUndo(`Level ${next} applied.`, () => { ops.restore(snap); go('sheet', c.id); }); } else res.textContent = r.errors.join('; '); }); apply.id = 'chlvapply';
    const row = el('div', 'ch-acts'); if (!flatHp) row.append(mat, avgB); w.append(row, res);
    const sheetSys = SHEETS[c.system || '5e'], isAsi = (sheetSys.asiLevels || []).includes(next), picks = view.asi || (view.asi = {});
    if (isAsi) {
      const box = el('div', 'ch-asi'); box.id = 'chasi'; box.append(el('div', 'ch-hint', `Level ${next} brings an ability score increase: +2 to one score or +1 to two (20 at most). Leave it empty to take a feat instead and note it in Notes.`));
      const spent = () => Object.values(picks).reduce((n, v) => n + v, 0), draw = () => { grid.replaceChildren(); for (const k of sheetSys.abilities) {
        const base = scoreOf(c, k), row = el('div', 'ch-asirow'), n = picks[k] || 0, minus = btn('−', '', () => { picks[k] = Math.max(0, n - 1); draw(); }), plus = btn('+', '', () => { if (spent() < 2 && base + n < 20) { picks[k] = n + 1; draw(); } });
        minus.id = 'chasi-' + k + '-minus'; plus.id = 'chasi-' + k + '-plus'; minus.disabled = !n; plus.disabled = spent() >= 2 || base + n >= 20;
        row.append(el('span', 'ch-asik', (ABILITY_NAMES[k] || k.toUpperCase())), el('b', '', n ? `${base} → ${base + n}` : String(base)), minus, plus); grid.append(row); }
        box.querySelector('.ch-asileft').textContent = `${2 - spent()} point${2 - spent() === 1 ? '' : 's'} left`; };
      const grid = el('div', 'ch-asigrid'); box.append(el('div', 'ch-asileft'), grid); w.append(box); draw();
    }
    const spellLines = levelSpellLines(c);   // PD-322: what this level changes for spells (prompts only)
    if (spellLines.length) { const sb = el('div', 'ch-lvspells'); sb.id = 'chlvspells'; const ul = el('ul', ''); for (const t of spellLines) ul.append(el('li', '', t)); sb.append(el('b', '', 'Spells at level ' + next), ul); w.append(sb); }
    let guideEl = null; if (guide) { guideEl = el('div', 'ch-hint'); guideEl.id = 'chlvguide'; w.append(guideEl); }
    const acts = el('div', 'ch-acts'); acts.append(btn('Cancel', '', () => { view.lvRoll = undefined; view.asi = undefined; go('sheet', c.id); }), apply); w.append(acts); show();
    root.replaceChildren(bar('Level up', () => go('sheet', c.id)), w);
  }
  function render() {
    const c = view.id && ops.find(view.id);
    if (view.mode !== 'list' && !c) { view.mode = 'list'; view.id = null; }
    if (view.mode === 'list') list(); else if (view.mode === 'edit') edit(c); else if (view.mode === 'create') createScreen(c); else if (view.mode === 'levelup') levelupScreen(c); else sheet(c);
  }
  return { render, ops, view, go };
}
