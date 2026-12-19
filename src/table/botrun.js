/* PD-342 E5: the DM device plays bot turns. Reads the table state, asks bots.js for a plan, turns steps into ops and rolls.
   pd = window.__pd (bag, save, attacksOf, rollAttack, monsterInfo). Humans' characters are never edited here: a hit on one is a note for its player. */
import { plan } from './bots.js';
import { activeKey, isMonsterKey } from './encounter.js';

const rollDice = (expr, rng = Math.random) => { const m = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?\s*$/.exec(String(expr || '')); if (!m) return Math.max(1, Math.floor(+expr) || 1); let t = +(m[3] || '0').replace(/\s/g, ''); for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(rng() * +m[2]); return Math.max(0, t); };
const d20 = (rng = Math.random) => 1 + Math.floor(rng() * 20);
const baseName = n => String(n).replace(/\s+\d+$/, '');
const loose = {};   // hit points of monsters that have no tracker row
const SUPPORT = /cleric|druid|bard/i, RANGED = /ranger|wizard|sorcerer|warlock|rogue/i;

/** Is this the key of a token the DM device should play (a bot seat, or a monster when autoMonsters is on)? */
export const botKey = (g, k, autoMonsters) => isMonsterKey(k) ? !!autoMonsters : !!g.cards['bot:' + k.slice(2)];

/** What a bot knows about its own token, read from the DM's bag / the monster pack. */
export function meOf(g, key, pd) {
  if (isMonsterKey(key)) {
    const row = ((pd.bag.init || {}).rows || []).find(r => r.name === key.slice(2)), info = pd.monsterInfo(baseName(key.slice(2))) || {};
    const at = (info.attacks || []).filter(a => a.damage).map((a, i) => ({ key: 'm' + i, label: a.name, reach: a.reach || 5, ranged: !!a.ranged, range: a.ranged ? 60 : 0, bonus: a.toHit, dmg: a.damage }));
    return { key, hp: row && row.hp ? row.hp.cur : (loose[key] ?? 7), maxHp: row && row.hp ? row.hp.max : 7, speed: info.speed || 30, role: at.length && at.every(x => x.ranged) ? 'ranged' : 'melee', attacks: at.length ? at : [{ key: 'm0', label: 'Strike', reach: 5, bonus: 3, dmg: '1d6' }] };
  }
  const cid = key.slice(2), ch = (pd.bag.characters || []).find(c => c.id === cid), card = (g.cards['bot:' + cid] || {}).card || {};
  const at = (pd.attacksOf(cid) || []).map(a => ({ ...a, range: a.ranged ? 60 : 0 }));
  const cls = String(card.cls || (ch && ch.class) || ''), ranged = at.some(a => a.ranged);
  return { key, hp: ch && ch.hp ? ch.hp.cur : card.hp ? card.hp.cur : 10, maxHp: ch && ch.hp ? ch.hp.max : card.hp ? card.hp.max : 10, speed: card.speed || 30, role: RANGED.test(cls) && ranged ? 'ranged' : SUPPORT.test(cls) && ranged ? 'ranged' : 'melee', attacks: at.length ? at : [{ key: 'improv', label: 'Improvised attack', reach: 5, bonus: 4, dmg: '1d6+2' }] };
}

const hpFractions = (g, pd) => { const f = {}; for (const r of (pd.bag.init || {}).rows || []) if (r.hp && r.hp.max) f['m:' + r.name] = r.hp.cur / r.hp.max; for (const [id, c] of Object.entries(g.cards)) if (c.bot) { const ch = (pd.bag.characters || []).find(x => x.id === id.slice(4)); if (ch && ch.hp) f['c:' + id.slice(4)] = ch.hp.cur / ch.hp.max; } return f; };
const acOfKey = (g, k, pd) => { if (isMonsterKey(k)) { const r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); if (r && r.ac) return +r.ac; const i = pd.monsterInfo(baseName(k.slice(2))); return i && i.ac ? +i.ac : 12; } const c = Object.values(g.cards).find(x => x.card.cid === k.slice(2)); return c && c.card.ac != null ? +c.card.ac : 12; };

/** Apply damage to a target: a tracker row (monster) or a bot's own character; a human PC only gets a note. Returns {down, note}. */
function hurt(g, k, dmg, pd, t) {
  if (isMonsterKey(k)) { const r = ((pd.bag.init || {}).rows || []).find(x => x.name === k.slice(2)); if (r && r.hp) { r.hp.cur = Math.max(0, r.hp.cur - dmg); if (r.hp.cur <= 0) { r.dead = true; pd.save(); return { down: true }; } pd.save(); return { down: false }; } loose[k] = (loose[k] ?? 7) - dmg; return loose[k] <= 0 ? { down: true } : { down: false }; }   // no tracker row: a loose 7 hp (a goblin) keeps the fight honest
  const cid = k.slice(2), mine = g.cards['bot:' + cid], ch = (pd.bag.characters || []).find(c => c.id === cid);
  if (mine && ch && ch.hp) { ch.hp.cur = Math.max(0, ch.hp.cur - dmg); pd.save(); return { down: ch.hp.cur <= 0 }; }
  return { down: false, note: ` (that is ${dmg} damage: take it on the sheet)` };
}

/** Play one bot turn. Returns the list of notes for the DM strip. Safe to call once per turn (the caller guards). */
export function playTurn(t, g, key, pd, { rng = Math.random, say = () => {} } = {}) {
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
      const h = hurt(g, s.target, dmg, pd, t);
      say(`${name(key)} hits ${name(s.target)}${nat20 ? ' (critical)' : ''} for ${dmg}${h.note || ''}.`);
      if (h.down) t.submit('g/down', { key: s.target });
    } else if (s.t === 'endturn') t.submit('g/endturn', {});
  }
}

/** Called from the DM's poll: plays the active token's turn once if it is a bot's. `state` remembers the turn already played. */
export function tickBots(t, g, pd, state, opts = {}) {
  const k = activeKey(g);
  if (!k || !g.enc || g.enc.phase !== 'combat') { state.done = ''; return; }
  const id = `${g.enc.round}:${g.enc.turn}:${k}`;
  if (state.done === id || !botKey(g, k, opts.autoMonsters)) return;
  state.done = id;
  setTimeout(() => { try { playTurn(t, t.view().game, k, pd, opts); } catch (e) { console.warn('bot turn', e); t.submit('g/endturn', {}); } }, opts.delay ?? 700);   // a beat, so the table can see what happened
}
