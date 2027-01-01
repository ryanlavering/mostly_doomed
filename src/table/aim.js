/* PD-462: a tap aims, a button acts (docs/design/table-panel-mobile.md, section 4): the buttons for what is aimed at on the map, and the way to get there. No rules of its own:
   moving, doors, rewards, captives, showing and hiding are the map's, encpane's and attack's. `aim` is what mappane.js says is aimed at. */
import { mayOrder, order, spotOrders } from './orderspane.js';
import { distOf } from './range.js';
import { mayTarget } from './orders.js';
import { findWay, fullOf } from '../map/path.js';
import { isAlly } from './npc.js';
import { activeKey } from './encounter.js';
import { nameOf, plays } from './now.js';
import { takeOverOf, members, memberCard } from './partyrow.js';
import { lootDo, doorDo, condPick, searchDo, lookDo } from './encpane.js';
import { openBodies } from './bodies.js';
import { openFeats, lookWhy, lookVerb } from './feats.js';
import { mayProvoke } from './brawl.js';
import { askFirst } from './allowpane.js';
import { hpControl, openHp } from './hppane.js';
import { host } from './host.js';
import { dealers } from './tradepane.js';
import { openSheet } from './sheets.js';
import { houseRule } from './allow.js';
import { theBeast } from '../map/beasts.js';
import { buyers, shortOf, buyPet } from './petrun.js';
import { coinWords } from '../map/traders.js';

/** The cheapest way for `key` to a square within `cells` squares of `to` ({x, y, sz}) that `ok` accepts: {x, y, path, ft}, or null. */
export function approach(g, key, aim, to, cells = 1, ok = () => true) {
  const me = g.pos[key]; if (!me) return null; const sz = fullOf(me), far = to.sz || 1, others = aim.others(key), [diag, diagN] = aim.diag(key);
  let best = null;
  for (let y = to.y - cells - sz + 1; y < to.y + far + cells; y++) for (let x = to.x - cells - sz + 1; x < to.x + far + cells; x++) {
    if (x < 0 || y < 0 || x >= aim.map.w || y >= aim.map.h || !ok({ x, y })) continue;
    const r = findWay(aim.map, me, { x, y }, others, diag, diagN, undefined, distOf(g));
    if (r && r.path && r.path.length && (!best || r.ft < best.ft)) best = { x, y, path: r.path, ft: r.ft };
  }
  return best;
}

/** The Book at a monster's page (MD-123), or null where the DM keeps it shut. The DM reads all of it; a player what the house rule says. */
export const bookOf = (g, isDM, key = '') => { const pd = host(), rule = houseRule(g, 'lore'); return !pd || !pd.openBook || key && !isDM && rule === 'none' ? null : () => pd.openBook({ full: isDM || rule === 'all', ...(key ? { kind: 'monsters', name: key.slice(2).replace(/\s+\d+$/, '') } : {}) }); };
const first = n => n.split(' ')[0];
/** The buttons for what is aimed at, or null when the usual ones stand (nothing aimed, a foe aimed on your own turn, your own token). `mine`: this person acts for whoever is up. */
export function aimButtons({ t, g, me, isDM, $, aim, mine }) {
  if (!aim || g.halt) return null;
  const b = (label, onclick, attrs = {}) => $('button', Object.assign({ type: 'button', onclick }, attrs), label);
  const off = why => (why ? { disabled: '', title: why } : {});
  const let_go = (word = 'Cancel') => b(word, aim.clear);
  const q = aim.thing, able = mayOrder(g, isDM, me), say = d => () => { order(t, t.view().game, d); aim.clear(); };
  if (q && q.spot) return able ? [...spotOrders(t, g, q).map((o, i) => b(o.label, say(o.d), i ? {} : { class: 'primary' })), let_go()] : null;   // MD-59
  if (q) {
    const go = aim.dest && aim.dest.path ? b(`Go ${aim.dest.ft} ft`, aim.go) : null, k = aim.near;
    if (!k) {
      const who = aim.meant, way = who && aim.mayWalk(who) ? approach(g, who, aim, q) : null;
      return [way ? b('Walk to it', () => aim.walk(who, way), { class: 'primary', title: `${way.ft} ft` }) : null, let_go()];
    }
    if (q.door) { const r = doorDo(t, g, k, q.x, q.y, isDM); if (!r) return [go, let_go()];
      return [b(r.act === 'open' ? 'Open' : r.act === 'close' ? 'Close' : 'Unlock', () => { r.run(); aim.clear(); }, { class: 'primary', ...off(r.why) }), go, let_go()]; }
    if (q.body) { const x = openBodies(g).find(o => o.id === q.body); if (!x) return null; const r = searchDo(t, g, x, k, isDM);   // PD-469
      return [b('Search the body', () => { r.run(); aim.clear(); }, { class: 'primary', ...off(r.why) }), go, let_go()]; }
    if (q.feat) { const x = openFeats(g).find(o => o.id === q.feat); if (!x) return null; const can = [k, ...Object.keys(g.pos)].find(o => plays(g, o, me, { isDM }) === 'me' && lookWhy(g, x, o) === '') || k, r = lookDo(t, g, x, can, isDM);   // MD-24
      const deals = dealers(g, x, me, isDM).length;   // MD-32
      const pays = x.cp ? buyers(g, x, me, isDM) : [], payer = pays.find(o => !shortOf(x, o)) || pays[0];   // MD-253
      return [payer ? b(`Buy it, ${coinWords(x.cp)}`, () => { buyPet(t, x, payer); aim.clear(); }, { class: 'primary', ...off(shortOf(x, payer)) }) : null, deals ? b('Trade', () => { aim.clear(); openSheet('trade', x.id); }, { class: 'primary' }) : null, x.told ? null : b(lookVerb(x), () => { r.run(); aim.clear(); }, { ...(deals || payer ? {} : { class: 'primary' }), ...off(r.why) }), mayProvoke(g, x, can) ? b('Start a fight', () => { aim.clear(); askFirst(t, { type: 'attack', key: can, text: `${nameOf(g, can)}: start a fight with ${x.beast ? theBeast(x) : x.name}` }, () => t.submit('g/provoke', { id: x.id, key: can })); }) : null, go, let_go()]; }
    const l = (g.loot || []).find(x => x.id === q.loot); if (!l) return null;
    const act = lootDo(t, g, l, k, me, isDM), looking = (g.exams || []).some(x => x.item === l.id), dead = l.kind === 'npc' && l.ds && l.ds.st === 'dead';
    return [dead ? null : b(l.kind === 'npc' ? 'Free' : l.chest ? 'Open it' : 'Take it', () => { act.run(); aim.clear(); }, { class: 'primary', ...off(act.why) }),
      looking ? null : b('Examine', () => { t.submit('g/exam', { id: l.id, key: k }); aim.clear(); }), let_go()];
  }
  if (aim.hidden && aim.sel) { const k = aim.sel;
    return [b('Show to players', () => aim.show(k), { class: 'primary' }), k[0] === 'm' ? b('HP and more', () => openFoe(k)) : null, b('Move', () => aim.moveHint(k)), b('Close', aim.clear)]; }
  if (aim.dest) {
    if (!aim.dest.path && !aim.dest.dark) return null;
    const d = aim.danger;
    const spot = !isDM && able && g.enc && g.enc.phase === 'free' ? b('Explore here', say({ k: 'pin', x: aim.dest.x, y: aim.dest.y })) : null;   // MD-129: the party's call, where a tap walks their own hero
    return [b(`Go ${aim.dest.ft} ft`, aim.go, { class: 'primary' }), spot, d ? b(d.spent ? 'No action left' : 'Disengage', () => t.submit('g/act', { key: d.key, act: 'disengage', tell: true }), off(d.spent ? 'Disengage takes the action, and it is already used' : '')) : null, let_go()];
  }
  const k = aim.peek || aim.sel; if (!k || !g.pos[k]) return null;
  const up = g.enc && g.enc.phase === 'combat' ? activeKey(g) : '';
  if (mine && (k === up ? !(isDM && k[0] === 'm') : (k[0] === 'm') !== (up[0] === 'm'))) return null;   // your own turn: whoever is aimed at is the target; the DM's tap on the monster up is about the monster
  if (able && mayTarget(g, k) && !(!isDM && g.orders && g.orders.foe === k)) { const on = g.orders && g.orders.foe === k;   // MD-59
    return [b(on ? 'Leave it' : 'Target', say(on ? { k: 'off', what: 'foe' } : { k: 'foe', key: k }), { class: 'primary', title: on ? 'The party picks its own foes again' : 'The party goes for this one' }), b('HP and more', () => openFoe(k)), aim.sel ? b('Move', () => aim.moveHint(k)) : null, b('Close', aim.clear)]; }
  if (k[0] === 'm') return isDM ? [b('HP and more', () => openFoe(k), { class: 'primary' }), aim.sel && !isAlly(k) ? b('Hide', () => aim.hide(k), { 'aria-label': 'Hide token', title: 'Players no longer see it; it stays where it stands' }) : null, aim.sel ? b('Move', () => aim.moveHint(k)) : null, b('Close', aim.clear)] : [b('Close', aim.clear)];
  const m = members(g).find(x => x.key === k); if (!m) return null;
  const to = takeOverOf(g, isDM, k);
  return [b(`${first(m.name)}'s card`, () => openSheet('member', k), { class: 'primary' }), to ? b(to.label, () => t.submit('g/autoplay', { cid: k.slice(2), on: to.on }), { title: to.title }) : null, b('Close', aim.clear, { 'aria-label': `Stop looking at ${m.name}` })];
}

/* ---- the DM's card of a foe (a sheet) ---- */
export const openFoe = k => { openHp(k); openSheet('foe', k); };
/** HP, conditions, down or fled, off the map. A hidden one's numbers are changed on this device alone: nothing about it goes to the table. */
export function foeCard({ table: t, g, me, isDM, $, key, aim }) {
  if (!isDM || !key) return [];
  const name = nameOf(g, key), shown = !!g.pos[key], e = g.enc, down = !!(e && e.down && e.down[key]), fight = !!(e && e.phase === 'combat' && (e.order || []).includes(key));
  const row = (((host() || {}).bag || {}).init || {}).rows, r = (row || []).find(x => x.name === key.slice(2));
  let hp = [];
  if (shown) { const [btn, edit] = hpControl({ table: t, g, me, isDM, pd: host(), $ }, key); hp = [btn ? $('div', { class: 'row' }, btn) : null, edit]; }
  else if (r && r.hp) {
    const inp = $('input', { type: 'number', inputmode: 'numeric', min: '1', max: '999', placeholder: 'How much', 'aria-label': `Amount for ${name}`, 'data-keep': 'hp:' + key, style: 'width:7em' });
    const go = sign => { const n = Number(inp.value); if (!Number.isInteger(n) || n < 1 || n > 999) { inp.focus(); return; } inp.value = ''; r.hp.cur = Math.max(0, Math.min(r.hp.max, r.hp.cur + sign * n)); host().save(); t.emit('state'); };
    hp = [$('p', {}, `HP ${r.hp.cur}/${r.hp.max}`), $('div', { class: 'row', 'data-hpedit': key }, inp, $('button', { class: 'small', onclick: () => go(-1) }, 'Damage'), $('button', { class: 'small', onclick: () => go(1) }, 'Heal'))];
  }
  return [$('div', { class: 'card', 'data-foe': key }, $('h2', {}, name), r && r.ac ? $('p', { class: 'muted' }, `AC ${r.ac}${shown ? '' : ' · hidden from players'}`) : shown ? null : $('p', { class: 'muted' }, 'Hidden from players'), ...hp,
    $('div', { class: 'row' }, bookOf(g, isDM, key) ? $('button', { class: 'small', onclick: bookOf(g, isDM, key) }, 'Stat block') : null, shown && fight && !down ? condPick({ t, g, $ }, key) : null,
      shown && fight && !down ? $('button', { class: 'small', onclick: () => t.submit('g/down', { key, ...(r && r.hp && r.hp.cur > 0 ? { fled: true } : {}) }) }, 'Down / fled') : null,
      aim && aim.remove ? $('button', { class: 'small', 'aria-label': 'Remove token', onclick: () => aim.remove(key) }, 'Remove from the map') : null))];
}
