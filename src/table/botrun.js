/* PD-342 E5: the DM device plays bot turns. Reads the table state, asks bots.js for a plan, turns steps into ops and rolls.
   pd = window.__pd (bag, save, attacksOf, rollAttack, monsterInfo). Humans' characters are never edited here: a hit on one is a note for its player. */
import { plan } from './bots.js';
import { newMem, freeMove } from './botfree.js';
import { activeKey, isMonsterKey } from './encounter.js';

const rollDice = (expr, rng = Math.random) => { const m = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?\s*$/.exec(String(expr || '')); if (!m) return Math.max(1, Math.floor(+expr) || 1); let t = +(m[3] || '0').replace(/\s/g, ''); for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(rng() * +m[2]); return Math.max(0, t); };
const d20 = (rng = Math.random) => 1 + Math.floor(rng() * 20);
const baseName = n => String(n).replace(/\s+\d+$/, '');
const loose = {}, fled = {}, healUses = {};   // loose: hp of monsters with no tracker row; fled: turns a monster has run; healUses: heals a support bot has used this fight   // hit points of monsters that have no tracker row
const SUPPORT = /cleric|druid|bard/i, RANGED = /ranger|wizard|sorcerer|warlock|rogue/i;

/** Is this the key of a token the DM device should play (a bot seat, or a monster when autoMonsters is on)? */
export const entryOf = (g, k) => Object.entries(g.cards).find(([, c]) => !c.away && c.card.cid === k.slice(2));
/** A bot plays a character when its party entry is flagged, on the device that holds it: the player's own (AFK), or the DM's for a seat with no player. */
export const botKey = (g, k, autoMonsters, me, isDM) => { if (isMonsterKey(k)) return !!autoMonsters && !!isDM; const e = entryOf(g, k); return !!e && !!e[1].bot && (e[0] === me || (e[1].seat && !!isDM)); };

/** What a bot knows about its own token, read from the DM's bag / the monster pack. */
export function meOf(g, key, pd) {
  if (isMonsterKey(key)) {
    const row = ((pd.bag.init || {}).rows || []).find(r => r.name === key.slice(2)), info = pd.monsterInfo(baseName(key.slice(2))) || {};
    const at = (info.attacks || []).filter(a => a.damage).map((a, i) => ({ key: 'm' + i, label: a.name, reach: a.reach || 5, ranged: !!a.ranged, range: a.ranged ? 60 : 0, bonus: a.toHit, dmg: a.damage }));
    return { key, hp: row && row.hp ? row.hp.cur : (loose[key] ?? 7), maxHp: row && row.hp ? row.hp.max : 7, speed: info.speed || 30, role: at.length && at.every(x => x.ranged) ? 'ranged' : 'melee', attacks: at.length ? at : [{ key: 'm0', label: 'Strike', reach: 5, bonus: 3, dmg: '1d6' }] };
  }
  const cid = key.slice(2), ch = (pd.bag.characters || []).find(c => c.id === cid), card = (entryOf(g, key) || [0, {}])[1].card || {};
  const at = (pd.attacksOf(cid) || []).map(a => ({ ...a, range: a.ranged ? 60 : 0 }));
  const cls = String(card.cls || (ch && ch.class) || ''), ranged = at.some(a => a.ranged);
  const supports = SUPPORT.test(cls) && (healUses[key] || 0) < 3;
  return { key, heal: supports ? { key: 'cure', range: 5 } : null, hp: ch && ch.hp ? ch.hp.cur : card.hp ? card.hp.cur : 10, maxHp: ch && ch.hp ? ch.hp.max : card.hp ? card.hp.max : 10, speed: card.speed || 30, stance: SUPPORT.test(cls) ? 'stick' : RANGED.test(cls) ? 'trail' : 'lead', role: SUPPORT.test(cls) ? 'support' : RANGED.test(cls) && ranged ? 'ranged' : 'melee', attacks: at.length ? at : [{ key: 'improv', label: 'Improvised attack', reach: 5, bonus: 4 + Math.floor(((card.level || 1) - 1) / 4), dmg: '1d8+2' }] };
}

const hpFractions = (g, pd) => { const f = {}; for (const r of (pd.bag.init || {}).rows || []) if (r.hp && r.hp.max) f['m:' + r.name] = r.hp.cur / r.hp.max; for (const c of Object.values(g.cards)) if (!c.away && c.card.hp && c.card.hp.max) f['c:' + c.card.cid] = c.card.hp.cur / c.card.hp.max; for (const c of Object.values(g.cards)) if (c.bot) { const ch = (pd.bag.characters || []).find(x => x.id === c.card.cid); if (ch && ch.hp) f['c:' + c.card.cid] = ch.hp.cur / ch.hp.max; } return f; };
const acOfKey = (g, k, pd) => { if (isMonsterKey(k)) { const r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); if (r && r.ac) return +r.ac; const i = pd.monsterInfo(baseName(k.slice(2))); return i && i.ac ? +i.ac : 12; } const c = Object.values(g.cards).find(x => x.card.cid === k.slice(2)); return c && c.card.ac != null ? +c.card.ac : 12; };

/** Apply damage to a target: a tracker row (monster) or a bot's own character; a human PC only gets a note. Returns {down, note}. */
function hurt(g, k, dmg, pd, t, isDM) {
  if (isMonsterKey(k) && !isDM) return { down: false, note: ' (the DM applies it)' };
  if (isMonsterKey(k)) { const r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); if (r && r.hp) { r.hp.cur = Math.max(0, r.hp.cur - dmg); if (r.hp.cur <= 0) { r.dead = true; pd.save(); return { down: true }; } pd.save(); return { down: false }; } loose[k] = (loose[k] ?? 7) - dmg; return loose[k] <= 0 ? { down: true } : { down: false }; }   // no tracker row: a loose 7 hp (a goblin) keeps the fight honest
  const cid = k.slice(2), mine = entryOf(g, k), ch = (pd.bag.characters || []).find(c => c.id === cid);
  if (mine && ch && ch.hp && (mine[1].seat ? isDM : mine[0] === t.view().me)) { ch.hp.cur = Math.max(0, ch.hp.cur - dmg); pd.save(); return { down: ch.hp.cur <= 0 }; }
  return { down: false, note: ` (that is ${dmg} damage: take it on the sheet)` };
}

/** Play one bot turn. Returns the list of notes for the DM strip. Safe to call once per turn (the caller guards). */
export function playTurn(t, g, key, pd, { rng = Math.random, say: say0 = () => {} } = {}) {
  const isDM = t.view().me === (g.dm || t.view().host), say = n => { say0(n); if (!isDM) { try { t.submit('g/roll', { roll: { label: n.slice(0, 60), notation: 'bot', total: 0, faces: [], detail: n.slice(0, 120) } }); } catch {} } };   // a player's bot reports in the roll feed: the DM keeps the tracker
  const me = meOf(g, key, pd), steps = plan(g, me, { hp: hpFractions(g, pd) }), name = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
  let pos = { ...g.pos[key] };
  for (const s of steps) {
    if (s.t === 'move') { t.submit('g/move', { key, from: { x: pos.x, y: pos.y }, path: s.path }); const l = s.path[s.path.length - 1]; pos = { ...pos, x: l.x, y: l.y }; }
    else if (s.t === 'dash' || s.t === 'disengage') t.submit('g/act', { key, act: s.t });
    else if (s.t === 'attack') {
      t.submit('g/eact', { key, act: 'action' });
      const at = me.attacks.find(a => a.key === s.attack) || me.attacks[0], ac = acOfKey(g, s.target, pd);
      let total, nat20 = false, nat1 = false, dmg;
      if (key[0] === 'c' && at.damageKey) { const r = pd.rollAttack(key.slice(2), at.key); total = r && r.ok ? r.total : d20(rng) + (at.bonus || 0); nat20 = r && r.nat20; nat1 = r && r.nat1; }
      else { const n = d20(rng); total = n + (at.bonus || 0); nat20 = n === 20; nat1 = n === 1; }
      const hit = nat20 || (!nat1 && total >= ac);
      if (!hit) { say(`${name(key)} attacks ${name(s.target)}: ${total} misses AC ${ac}.`); continue; }
      if (key[0] === 'c' && at.damageKey) { const r = pd.rollAttack(key.slice(2), at.damageKey); dmg = r && r.ok ? r.total : 1; } else dmg = rollDice(at.dmg, rng) * (nat20 ? 2 : 1);
      const h = hurt(g, s.target, dmg, pd, t, isDM);
      say(`${name(key)} hits ${name(s.target)}${nat20 ? ' (critical)' : ''} for ${dmg}${h.note || ''}.`);
      if (h.down && isDM) t.submit('g/down', { key: s.target });
    } else if (s.t === 'heal') {   // a stand-in for Cure Wounds: 1d8+2, three times a fight; applied to a character on this device, else announced
      t.submit('g/eact', { key, act: 'action' }); healUses[key] = (healUses[key] || 0) + 1;
      const amt = rollDice('1d8+2', rng), e = entryOf(g, s.target), ch = (pd.bag.characters || []).find(c => c.id === s.target.slice(2)), local = e && ch && ch.hp && (e[1].seat ? isDM : e[0] === t.view().me);
      if (local) { ch.hp.cur = Math.min(ch.hp.max, ch.hp.cur + amt); pd.save(); }
      say(`${name(key)} heals ${name(s.target)} for ${amt}${local ? '' : ' (they take it on their sheet)'}.`);
    } else if (s.t === 'endturn') t.submit('g/endturn', {});
  }
  fleeCheck(t, g, key, steps, say, isDM);
}

/** Called from the DM's poll: plays the active token's turn once if it is a bot's. `state` remembers the turn already played. */
/** After a monster's turn: one that has run for two turns leaves the map (fled), which can end the fight. */
function fleeCheck(t, g, key, steps, say, isDM) {
  if (!isMonsterKey(key) || !isDM) return;
  if (!steps.some(x => x.t === 'disengage')) { fled[key] = 0; return; }
  fled[key] = (fled[key] || 0) + 1;
  if (fled[key] >= 2) { t.submit('g/down', { key }); t.submit('g/unplace', { key }); say(`${key.slice(2)} flees.`); }
}

export function tickBots(t, g, pd, state, opts = {}) {
  if (g.enc && g.enc.phase === 'free') { tickFree(t, g, pd, state, opts); return; }
  const k = activeKey(g);
  if (!k || !g.enc || g.enc.phase !== 'combat') { state.done = ''; return; }
  const id = `${g.enc.round}:${g.enc.turn}:${k}`;
  const v = t.view(); if (state.done === id || !botKey(g, k, opts.autoMonsters, v.me, v.me === (g.dm || v.host))) return;
  state.done = id;
  setTimeout(() => { try { playTurn(t, t.view().game, k, pd, opts); } catch (e) { console.warn('bot turn', e); t.submit('g/endturn', {}); } }, opts.delay ?? 700);   // a beat, so the table can see what happened
}

/** Free movement: each bot-played character watches the party and queues a move when its private roll says it is time (see botfree.js). */
function tickFree(t, g, pd, state, opts) {
  const v = t.view(), isDM = v.me === (g.dm || v.host), free = state.free || (state.free = {}), rng = opts.rng || Math.random;
  for (const k of Object.keys(g.pos)) {
    if (k[0] !== 'c' || !botKey(g, k, false, v.me, isDM)) continue;
    const mem = free[k] || (free[k] = { mem: newMem(rng), busy: false });
    if (mem.busy) continue;
    const me = meOf(g, k, pd), path = freeMove(g, k, me, mem.mem, rng);   // observes, decides, and re-rolls its private initiative when it goes
    if (!path) continue;
    mem.busy = true;
    const wait = (opts.freeDelay ?? 400) + (20 - mem.mem.init) * 40 + Math.floor(rng() * 500);   // the (new) private roll also scatters who goes first
    setTimeout(() => { mem.busy = false; try { const cur = t.view().game; if (cur.enc && cur.enc.phase === 'free' && !cur.enc.queue.some(q => q.key === k)) t.submit('g/queue', { key: k, path }); } catch (e) { console.warn('free bot', e); } }, wait);
  }
}
