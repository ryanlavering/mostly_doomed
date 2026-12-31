/* PD-432: a number that pops over a token when it is hurt (-4) or healed (+2), then drifts up like smoke. The DM's device sees every change of HP, whatever caused it
   (attack, spell, hand edit, potion, the player's own sheet), and tells the table how much and where; never the totals, and how much a monster heals only when the house rule says so (allow.js HEALS): else it is a plus sign without a number, or nothing. */
import { seen } from '../map/grid.js';
import { healRule } from './allow.js';
import { newsIn, after, setOnMiss, arrived } from '../map/motion.js';
import { goneFrom, lit } from '../map/walk.js';

/** HP of each token on the board, from what the DM's device holds: monster rows, the public cards of the characters, allies. */
export function hpNow(g, rows = []) {
  const out = {}, cards = Object.values(g.cards || {}).filter(c => !c.away);
  for (const k of Object.keys(g.pos || {})) {
    const hp = k[0] === 'm' ? (rows.find(r => r.name === k.slice(2)) || {}).hp : k[0] === 'c' ? (cards.find(c => c.card.cid === k.slice(2)) || { card: {} }).card.hp : ((g.npcs || {})[k] || {}).hp;
    if (hp && Number.isFinite(hp.cur)) out[k] = { cur: hp.cur, max: hp.max };
  }
  return out;
}
/** What changed since `was`. A token seen for the first time, or with another maximum (a new creature of the same name), says nothing. */
export const hpChanges = (was, now) => Object.entries(now).filter(([k, h]) => was[k] && was[k].max === h.max && was[k].cur !== h.cur).map(([k, h]) => ({ key: k, n: h.cur - was[k].cur }));

/** What the table may know of a change, or null: unless `rule` is 'number', the number of a monster's healing never leaves the DM's device. */
export const publicPop = (c, rule = 'sign') => c.key[0] !== 'm' || c.n < 0 || rule === 'number' ? c : rule === 'none' ? null : { key: c.key, up: true };

/** MD-101: the last blow. A monster that falls leaves the board in the same moment, so its number is told from its body: the whole blow when the log has it, else what it had left. */
export function lastBlows(was, g) {
  return (g.bodies || []).filter(b => !(g.pos || {})[b.key] && was[b.key] && was[b.key].cur > 0).map(b => {
    const e = [...(g.events || [])].reverse().find(x => x.t === b.key && x.n > 0 && ['hit', 'shot', 'crit', 'burn', 'save', 'hurt'].includes(x.k)); return { key: b.key, n: -Math.max(was[b.key].cur, e ? e.n : 0), x: b.x, y: b.y, sz: b.sz || 1 }; });
}
const kept = { room: null, hp: null, last: null };
const roomOf = t => String((t.meta && t.meta.roomId) || '');
const enter = t => { const r = roomOf(t); if (kept.room !== r) { kept.room = r; kept.hp = null; kept.last = null; } };
/** The DM's device: compare and tell. */
export function tickPops(t, g, pd) {
  enter(t); if (!g.enc) { kept.hp = null; return; }
  const now = hpNow(g, (((pd || {}).bag || {}).init || {}).rows || []), list = kept.hp ? hpChanges(kept.hp, now).map(c => publicPop(c, healRule(g))).filter(Boolean) : [];
  const fell = kept.hp ? lastBlows(kept.hp, g) : [];
  kept.hp = { ...(kept.hp || {}), ...now }; for (const f of fell) kept.hp[f.key] = { ...kept.hp[f.key], cur: 0 };   // a token off the board for a moment keeps its last number
  if (list.length || fell.length) t.submit('g/pop', { list: [...list.map(c => ({ ...c, x: g.pos[c.key].x, y: g.pos[c.key].y, sz: g.pos[c.key].sz || 1 })), ...fell] });
}
/** A device that is not the DM's: what it remembers goes stale, and would be told again as news if the role came back. */
export const forgetPops = () => { kept.hp = null; };
/** Every device: draw the ones that are new since it last looked. */
export function showPops(t, g, isDM) {
  enter(t); const all = g.pops || [], top = all.length ? all[all.length - 1].id : 0;
  if (kept.last === null) { kept.last = top; return; }
  const fresh = all.filter(p => p.id > kept.last); kept.last = Math.max(kept.last, top);
  const list = fresh.flatMap(p => p.list).filter(p => isDM || (g.map && seen(g.map, p)));
  setOnMiss(p => { const g1 = t.view().game; if (isDM || (g1.map && seen(g1.map, p))) badge({ ...p, miss: true }); });
  const come = p => { badge(p); arrived(p.key); }, later = p => { const wait = newsIn(t, g, p.key); if (wait) after(wait, () => come(p)); else come(p); };   // PD-455: the number comes with the blow, and after the token has arrived
  if (list.length) requestAnimationFrame(() => requestAnimationFrame(() => list.forEach(later)));   // after the board has been redrawn and scrolled back
}
const dice = { room: null, last: null };
/** What was rolled, over whoever rolled it: a die-shaped badge from the public events (attack: the total to hit; a check, a save against death, a roll from the sheet). A roller out of this viewer's sight shows none. */
export function rollBadges(events, last) {
  const at = events.findIndex(e => e.id === last), fresh = last === null || (at < 0 && last !== '') ? [] : events.slice(at + 1);
  return fresh.map(e => { if (e.k === 'save' || e.k === 'burn') return null;   // that roll is the target's, and `a` is the caster
    const n = ['roll', 'check', 'dsave'].includes(e.k) ? e.n : e.d; return e.a && Number.isInteger(n) ? { key: e.a, n, crit: e.k === 'crit' } : null; }).filter(Boolean);
}
export function showDice(t, g, all) {
  const r = roomOf(t), ev = g.events || []; if (dice.room !== r) { dice.room = r; dice.last = null; }
  const list = rollBadges(ev, dice.last); dice.last = ev.length ? ev[ev.length - 1].id : '';
  const gone = g.map ? goneFrom(g.map, g.pos, g) : null;
  const see = k => { const p = g.pos[k]; return p && (all || k[0] === 'c' || (g.map && lit(g.map, p.x, p.y, p.sz || 1, gone))); };
  const last = new Map(list.filter(x => see(x.key)).map(x => [x.key, x]));   // two at once from one hand: the latest
  if (last.size) requestAnimationFrame(() => requestAnimationFrame(() => last.forEach(x => { const p = g.pos[x.key]; badge({ ...x, x: p.x, y: p.y, sz: p.sz || 1, die: true }); })));
}
/** The badge lies in the map's own layer (.hpops, as large as the canvas), placed in hundredths of it: whatever moves or zooms the map moves the badge in the same moment, also where the phone scrolls by itself (MD-159; before, it was put after the map in every frame). What is out of view, or under an open sheet, hides it as it hides the map. */
function badge(p) {
  const cv = document.querySelector('#tabledrawer canvas[data-map]'), layer = cv && cv.offsetParent && cv.parentElement.querySelector('.hpops'); if (!layer) return;
  const w = +cv.dataset.w, h = +cv.dataset.h, d = document.createElement('div'); d.className = 'hpop ' + (p.die ? p.crit ? 'hex crit' : 'hex' : p.miss ? 'miss' : p.n < 0 ? 'hurt' : 'heal') + (p.y < 1 ? ' low' : ''); d.textContent = p.die ? String(p.n) : p.miss ? 'miss' : p.up ? '+' : (p.n > 0 ? '+' : '') + p.n; d.dataset.pop = p.key;
  d.style.left = (p.x + p.sz / 2) / w * 100 + '%'; d.style.top = (p.y + p.sz / 2) / h * 100 + '%'; d.style.setProperty('--tok', p.sz / w * 100 + 'cqw');
  layer.append(d); setTimeout(() => d.remove(), p.die ? 2300 : 1900);
}
/* the type is two fifths of the token's width, so that '-49' fits across it, but never too small to read nor so big that it hides the fight; the rest of the badge is in em */
/* never the class 'die' here: the table library has its own box of that name, which pulled the badge wide once it lay inside the table (MD-161) */
export const POP_CSS = '.mapscroll>canvas,.mapscroll>.hpops{grid-area:1/1}.hpops{position:relative;place-self:stretch;min-width:0;overflow:hidden;overflow:clip;pointer-events:none;container-type:inline-size}.hpop{position:absolute;white-space:nowrap;transform:translate(-50%,-50%);pointer-events:none;font:800 20px/1 system-ui,sans-serif;font-size:clamp(11px,calc(var(--tok)*.42),56px);color:#fff;padding:.2em .45em;border-radius:999px;border:.1em solid #fff;box-shadow:0 .1em .4em #0009;animation:hpop 1.8s ease-out forwards}.hpop.hurt{background:#c62f23}.hpop.heal{background:#23854a}.hpop.miss{background:#555c6b;font-weight:600}'
  + '.hpop.hex{margin-top:-1.7em;padding:0;width:2.3em;height:2.5em;line-height:2.5em;text-align:center;border:0;border-radius:0;box-shadow:none;background:#f2c14e;color:#1a1405;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);animation-duration:2.2s}.hpop.hex.low{margin-top:1.7em}.hpop.hex.crit{background:#fff}'
  + '@keyframes hpop{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}10%{opacity:1;transform:translate(-50%,-50%) scale(1.3)}20%,55%{opacity:1;transform:translate(-50%,-50%) scale(1);filter:blur(0)}100%{opacity:0;transform:translate(-50%,calc(-50% - 2.8em)) scale(1.5);filter:blur(.35em)}}'
  + '@media (prefers-reduced-motion:reduce){.hpop{animation:hpopstill 1.8s forwards}}@keyframes hpopstill{0%,70%{opacity:1}100%{opacity:0}}';
