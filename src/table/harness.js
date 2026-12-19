/* PD-342 E5: a pure, seeded playthrough of one encounter through the real reducer with scripted bots in every seat and a scripted DM.
   Returns {ok, rounds, log, g}. Used by tests now; a Playwright run against the UI comes later. */
import { reduce } from '../../lib/game_table/src/reducer.js';
import { game } from './pd-game.js';
import { plan } from './bots.js';
import { activeKey, isMonsterKey } from './encounter.js';

const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
/** setup: {map: enc string, party: [{cid, name, x, y, hp, ac, speed, role, attacks, heal}], monsters: [{name, x, y, hp, ac, speed, attacks:[{key,reach,bonus,dmg}]}], seed} */
export function play(setup, {maxRounds = 20} = {}) {
  const R = rng(setup.seed || 1), ops = [], seqs = {}, log = []; let L = 0;
  const op = (a, k, d) => { const o = {a, s: seqs[a] = (seqs[a] || 0) + 1, l: ++L, k, d}; ops.push(o); return o; };
  const G = () => reduce(ops, game).game, d = n => 1 + Math.floor(R() * n);
  op('dm', 'create', {title: 'T', name: 'DM'});
  const who = {}, hp = {}, info = {};
  setup.party.forEach((p, i) => { const u = 'p' + i; op(u, 'join', {name: p.name}); op(u, 'g/card', {card: {cid: p.cid, name: p.name}}); who['c:' + p.cid] = u; hp['c:' + p.cid] = p.hp; info['c:' + p.cid] = {...p, max: p.hp, key: 'c:' + p.cid}; });
  setup.monsters.forEach(m => { hp['m:' + m.name] = m.hp; info['m:' + m.name] = {...m, max: m.hp, key: 'm:' + m.name}; });
  op('dm', 'g/map', {enc: setup.map});
  for (const p of setup.party) op('dm', 'g/place', {key: 'c:' + p.cid, x: p.x, y: p.y});
  for (const m of setup.monsters) op('dm', 'g/place', {key: 'm:' + m.name, x: m.x, y: m.y, sz: m.sz || 1});
  op('dm', 'g/enc', {});
  const say = s => log.push(s), actor = k => isMonsterKey(k) ? 'dm' : who[k];
  const frac = () => Object.fromEntries(Object.keys(hp).map(k => [k, hp[k] / info[k].max]));
  const apply = (k, step) => {
    const a = actor(k);
    if (step.t === 'move') op(a, 'g/move', {key: k, from: {x: G().pos[k].x, y: G().pos[k].y}, path: step.path});
    else if (step.t === 'dash' || step.t === 'disengage') op(a, 'g/act', {key: k, act: step.t});
    else if (step.t === 'attack') {
      op(a, 'g/eact', {key: k, act: 'action'});
      const me = info[k], at = me.attacks.find(x => x.key === step.attack) || me.attacks[0], tg = info[step.target], roll = d(20), hit = roll === 20 || (roll !== 1 && roll + at.bonus >= tg.ac);
      if (hit) { hp[step.target] -= at.dmg + (roll === 20 ? at.dmg : 0) + d(4) - 1; say(`${k} hits ${step.target} (${roll}) -> ${hp[step.target]}`); if (hp[step.target] <= 0) op('dm', 'g/down', {key: step.target}); } else say(`${k} misses ${step.target} (${roll})`);
    } else if (step.t === 'heal') { const t = step.target; hp[t] = Math.min(info[t].max, hp[t] + 2 + d(8)); op(a, 'g/eact', {key: k, act: 'action'}); say(`${k} heals ${t}`); }
  };
  let guard = 0;
  while (G().enc && G().enc.phase !== 'free' || guard === 0) {
    if (++guard > 400) return {ok: false, rounds: G().enc && G().enc.round, log, g: G(), why: 'guard'};
    const g = G(), e = g.enc;
    if (e.phase === 'rolling') { op('dm', 'g/init', {rolls: Object.keys(g.pos).filter(k => !isMonsterKey(k) || g.map.cells[g.pos[k].y * g.map.w + g.pos[k].x] !== 'u').map(k => ({key: k, total: d(20) + (info[k].init || 0)}))}); continue; }
    if (e.phase === 'free') {   // nothing in view: the DM brings the nearest unseen monster out by walking the party; here: release queued moves, else walk the first PC toward the monster
      const pc = setup.party[0], m = setup.monsters[0], k = 'c:' + pc.cid;
      if (!g.pos[k]) break;
      const step = plan({...g, pos: {...g.pos}}, {key: k, hp: 1, maxHp: 1, speed: 30, attacks: [{key: 'x', reach: 5}]});
      const mv = step.find(s => s.t === 'move');
      if (!mv) break;
      op(who[k], 'g/queue', {key: k, path: mv.path}); op('dm', 'g/qgo', {}); continue;
    }
    if (e.round > maxRounds) return {ok: false, rounds: e.round, log, g, why: 'rounds'};
    const k = activeKey(g), me = {...info[k], hp: hp[k], maxHp: info[k].max, key: k};
    for (const s of plan(g, me, {hp: frac()})) { if (s.t === 'endturn') break; apply(k, s); if (!G().enc || G().enc.phase !== 'combat') break; }
    if (G().enc && G().enc.phase === 'combat' && activeKey(G()) === k) op(actor(k), 'g/endturn', {});
    if (!G().enc || G().enc.phase === 'free') break;
  }
  const g = G(), rounds = Math.max(...ops.length ? [0] : [0]);
  return {ok: g.enc && g.enc.phase === 'free' && setup.monsters.every(m => hp['m:' + m.name] <= 0), log, g, hp, ops};
}
