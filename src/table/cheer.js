/* MD-99 (owner, 2026-12-25): "When characters level up, there should be a clear indication (woohoo!)". Every device sees it from the public card, however the level came: Full auto, a sheet, a level given by hand.
   A gold banner over the map for a few seconds, and the hero's cell in the party row shines. Nothing to tap, and nothing waits for it. */
import { giLabel } from '../art/icons.js';
import { LEADS } from './boss.js';
const SHOW_MS = 3600;
const st = { room: null, was: null, saves: null, boss: null, list: [], until: 0, box: null, timer: 0 };
/** {cid: {nm, lv}} of everybody at the table. */
export const levelsNow = g => Object.fromEntries(Object.values(g.cards || {}).filter(c => !c.away && c.card && c.card.cid).map(c => [c.card.cid, { nm: String(c.card.name || 'Somebody').split(' ')[0], lv: c.card.level || 1 }]));
/** Who has a higher level than before. Somebody new at the table is no news. */
export const risen = (was, now) => Object.entries(now).filter(([cid, x]) => was[cid] && x.lv > was[cid].lv).map(([cid, x]) => ({ cid, ...x }));
const names = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0];
/** 'Vex and Ursa reach level 2!' */
export function cheerWords(list) {
  const by = new Map(); for (const x of list) by.set(x.lv, [...(by.get(x.lv) || []), x.nm]);
  return [...by].map(([lv, l]) => `${names(l)} ${l.length > 1 ? 'reach' : 'reaches'} level ${lv}!`).join(' ');
}
/** MD-118 (owner, 2026-12-26): a party that was all down and got up on a 20 looked like a bug. {n, cid, nm} of the last such rescue. */
export const savedNow = g => ({ n: 0, ...((g.tally || {}).saved || {}) });
export const savedWords = x => `Everyone was down. ${String(x.nm || 'Somebody').split(' ')[0]} rolls a 20 and gets up!`;
/** MD-201 (owner, 2026-12-30: "I haven't really noticed the boss fights"): the last boss the party has seen, from the public log: {id, name}. */
export const bossSeen = g => { const e = (g.events || []).findLast(e => e.w === LEADS); return e ? { id: e.id, name: String(e.t || '').slice(2).replace(/ \d+$/, '') } : { id: '', name: '' }; };
/** Called with every redraw; true when somebody has just risen. `map` = the element the board lies in. */
export function cheer(t, g, map, $) {
  const room = String((t.meta && t.meta.roomId) || ''); if (st.room !== room) { Object.assign(st, { room, was: null, saves: null, boss: null, list: [], until: 0 }); if (st.box) st.box.remove(); }
  if (!t.view().ready) return false;
  const now = levelsNow(g), up = st.was ? risen(st.was, now) : [], at = Date.now(); st.was = { ...(st.was || {}), ...now };
  const s = savedNow(g), saved = st.saves !== null && s.n > st.saves; st.saves = s.n;
  const b = bossSeen(g), boss = st.boss !== null && !!b.id && b.id !== st.boss; st.boss = b.id || st.boss || '';
  const show = (title, words, grim = false) => {
    if (st.box) st.box.remove(); st.box = $('div', { class: `cheer${grim ? ' grim' : ''}`, role: 'status', 'data-cheer': '' }, $('b', {}, ...title), $('span', {}, words)); st.until = at + SHOW_MS;
    clearTimeout(st.timer); st.timer = setTimeout(() => { if (st.box) st.box.remove(); st.box = null; st.list = []; t.emit('state'); }, SHOW_MS);
  };
  if (saved) { st.list = [{ cid: s.cid }]; show(giLabel('d20', 'Natural 20!'), savedWords(s)); }
  else if (up.length) {
    st.list = [...(at < st.until ? st.list : []).filter(x => !up.some(y => y.cid === x.cid)), ...up].filter(x => x.lv);
    show(giLabel('star', 'Woohoo!'), cheerWords(st.list));
  }
  else if (boss) { st.list = []; show(giLabel('skull', 'A boss!'), `${b.name} ${LEADS}.`, true); }
  if (st.box && map && st.box.parentNode !== map) map.append(st.box);
  return saved || up.length > 0;
}
/** Is this one being cheered now? */
export const cheered = cid => Date.now() < st.until && st.list.some(x => x.cid === cid);
export const CHEER_CSS = `
#tabledrawer .cheer{position:absolute;z-index:3;left:50%;top:18%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 24px);box-sizing:border-box;padding:12px 20px;border-radius:14px;border:2px solid #ffd166;background:#2b2210f2;color:#ffe9b0;text-align:center;pointer-events:none;box-shadow:0 0 28px #ffd16688;animation:cheer 3.6s ease-out forwards}
#tabledrawer .cheer.grim{border-color:#ff7a6b;background:#2b1414f2;color:#ffd9d3;box-shadow:0 0 28px #ff7a6b66}#tabledrawer .cheer.grim b{color:#ff9a8c}
#tabledrawer .cheer b{display:block;font-size:24px;line-height:30px;color:#ffd166}#tabledrawer .cheer span{display:block;font-size:16px;line-height:21px}
#tabledrawer .home .mem.cheered{border:2px solid #ffd166;padding:1px 4px;box-shadow:0 0 12px #ffd166}
@keyframes cheer{0%{opacity:0;transform:translateX(-50%) scale(.5)}8%{opacity:1;transform:translateX(-50%) scale(1.12)}14%,85%{opacity:1;transform:translateX(-50%) scale(1)}100%{opacity:0;transform:translateX(-50%) translateY(-20px)}}
@media (prefers-reduced-motion:reduce){#tabledrawer .cheer{animation:none}}`;
