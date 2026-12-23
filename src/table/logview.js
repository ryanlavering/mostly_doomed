/* PD-459: the log under the board (docs/design/table-panel-mobile.md section 2): one event, one line: icon, who, what, to whom, number. Newest on top and large.
   A view over g.events (events.js); the home screen places logBox() where it likes. A blow's line waits for the blow on the board (motion.js). */
import { KINDS, shownEvents, lineParts, lineNumber, lineText, sideOf, dmNotes } from './events.js';
import { newsIn } from '../map/motion.js';

const names = new Map();   // a character that has left the party keeps its name in the lines it made
const namer = g => k => {
  if (!k) return ''; if (k[0] !== 'c') return k.slice(2);
  const c = Object.values(g.cards || {}).find(x => x.card && x.card.cid === k.slice(2)); if (c && c.card.name) names.set(k, c.card.name);
  return names.get(k) || '?';
};
/** On the one-line log a character goes by the first name, unless two share it; the full log and a screen reader say it all. */
const short = g => { const full = namer(g), first = n => n.split(' ')[0]; return k => { const n = full(k); if (!k || k[0] !== 'c') return n; return Object.values(g.cards || {}).filter(x => x.card && first(x.card.name || '') === first(n)).length > 1 ? n : first(n); }; };

const BLOWS = new Set(['hit', 'shot', 'crit', 'miss', 'burn', 'save', 'hurt', 'down', 'heal', 'dsave', 'up']);
const wait = { room: null, due: new Map(), timer: null, top: '' };
/** The events that may be told by now: those that were there when this device joined, and each later one once its blow has arrived; never one before an older one. */
function arrived(t, g) {
  const room = String((t.meta && t.meta.roomId) || ''), all = g.events || [], now = performance.now(), first = wait.room !== room;
  if (first) { wait.room = room; wait.due.clear(); wait.top = ''; }
  let prev = 0, next = 0;
  const out = all.filter(e => {
    if (!wait.due.has(e.id)) wait.due.set(e.id, first ? 0 : Math.max(prev, BLOWS.has(e.k) && e.t ? now + newsIn(t, g, e.t) : 0));
    const due = wait.due.get(e.id); prev = Math.max(prev, due); if (due <= now) return true;
    next = next ? Math.min(next, due) : due; return false;
  });
  clearTimeout(wait.timer); if (next) wait.timer = setTimeout(() => { try { t.emit('state'); } catch {} }, Math.ceil(next - now) + 20);
  return out;
}

function lineEl($, g, e, { cls = '', tag = 'button', onclick } = {}) {
  const name = namer(g), shown = tag === 'button' ? short(g) : name, num = lineNumber(e), words = lineParts(e).map(p => typeof p === 'string' ? p : p.key ? $('b', { class: p.key[0] === 'm' ? 'them' : 'us' }, shown(p.key)) : '');
  return $(tag, { class: `ev ${sideOf(e)} ${cls}`, 'data-ev': e.id, 'data-kind': e.k, ...(tag === 'button' ? { type: 'button', 'aria-label': lineText(e, name), onclick } : {}) },
    $('span', { class: 'ic', 'aria-hidden': 'true' }, (KINDS[e.k] || ['💬'])[0]), $('span', { class: 'tx' }, ...words), num ? $('span', { class: 'n ' + num.tone }, num.text) : null);
}
const rule = ($, r) => $('div', { class: 'rd' }, `Round ${r}`);
/** Lines, newest first, with a rule where a round begins and a hairline gap between turns. */
function lines($, g, list, each) {
  return list.flatMap((e, i) => { const p = list[i - 1]; return [p && p.r !== e.r && e.r ? rule($, e.r) : null, ...each(e, p && p.r === e.r && p.tn !== e.tn ? 'first' : '', i)].filter(Boolean); });
}

/** The box: `notes` (questions and words for this person alone) above the lines. Always the same height, so nothing around it moves. */
export function logBox({ t, g, $, notes = [] }) {
  const list = shownEvents(arrived(t, g)).slice(0, 30), top = list[0] ? list[0].id : '', fresh = !!wait.top && top !== wait.top; wait.top = top;
  const open = e => openLog(t, $, e.id), els = lines($, g, list, (e, cls, i) => [i ? lineEl($, g, e, { cls, onclick: () => open(e) }) : $('div', { class: 'now1' + (fresh ? ' new' : '') }, lineEl($, g, e, { onclick: () => open(e) }))]);
  if (full) full.draw();
  return $('section', { class: 'tlog', 'data-log': '', 'data-msgs': '', 'aria-label': 'Log' }, notes.length ? $('div', { class: 'tlnotes' }, ...notes) : null,
    $('div', { class: 'tllines', role: 'log', 'aria-label': 'What happened, newest first' }, ...(els.length ? els : [$('p', { class: 'muted' }, 'Nothing has happened yet.')])));
}

/* The full log: every event kept, moves included, with its dice; the DM also reads their own part. It lives beside the panel's content, which is rebuilt on every op. */
let full = null;
export function closeLog() { if (full) { full.box.remove(); full = null; } }
export function openLog(t, $, id) {
  closeLog();
  const host = document.getElementById('tabledrawer') || document.body, list = $('div', { class: 'tlall' }), shut = $('button', { type: 'button', class: 'tlx', 'aria-label': 'Close the log', onclick: closeLog }, '✕');
  const box = $('div', { class: 'tlfull', role: 'dialog', 'aria-label': 'What happened' }, $('div', { class: 'tlhead' }, $('h2', {}, 'What happened'), shut), list);
  box.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); closeLog(); } });
  const draw = () => {
    const v = t.view(), g = v.game, mine = v.me === (g.dm || v.host) ? dmNotes(t) : {}, top = list.scrollTop;
    const els = lines($, g, (g.events || []).slice().reverse(), (e, cls) => [$('div', { class: 'tlone' + (e.id === id ? ' on' : ''), 'data-full': e.id }, lineEl($, g, e, { cls, tag: 'div' }),
      e.x ? $('div', { class: 'tldice' }, e.x) : null, mine[e.id] ? $('div', { class: 'tlyou' }, $('b', {}, 'Only you: '), mine[e.id]) : null)]);
    list.replaceChildren(...(els.length ? els : [$('p', { class: 'muted' }, 'Nothing has happened yet.')])); list.scrollTop = top;
  };
  full = { box, draw }; host.append(box); draw();
  const at = list.querySelector('.tlone.on'); if (at) at.scrollIntoView({ block: 'nearest' }); shut.focus({ preventScroll: true });
}

export const LOG_CSS = `
#tabledrawer .tlog{height:150px;display:flex;flex-direction:column;overflow:hidden;margin:0 0 10px;font-size:15px;line-height:18px}
#tabledrawer .tlog:has(.resedit){height:auto}
/* a question or a refusal for this person must be seen wherever the box sits: it comes up from the foot of the panel, over the board's edge, and moves nothing above it */
#tabledrawer .tlog:has(.tlnotes button,.nownote){position:sticky;bottom:0;z-index:4;height:auto;max-height:min(60dvh,360px);background:var(--gt-bg);box-shadow:0 -6px 16px #000a}
#tabledrawer .tlog:has(.tlnotes button,.nownote) .tllines{flex:0 0 44px}
#tabledrawer .tlnotes{flex:0 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;font-size:.9rem;line-height:1.4}#tabledrawer .tlnotes p{margin:0 0 2px}
#tabledrawer .tllines{flex:1 1 0;min-height:0;overflow-y:auto;overscroll-behavior:contain}
#tabledrawer .ev{display:flex;align-items:center;gap:7px;width:100%;min-height:27px;padding:0 2px 0 5px;margin:0;border:0;border-left:4px solid #5a6273;border-radius:0;background:none;font:inherit;text-align:left;color:#c9cdd5;cursor:pointer}
#tabledrawer .tllines>.ev{height:27px}
#tabledrawer .ev.us{border-left-color:#5f9ff0}#tabledrawer .ev.them{border-left:4px double #ff5a4a}#tabledrawer .ev.dm{border-left-color:#ffd166}
#tabledrawer .ev .ic{flex:none;width:22px;height:22px;border-radius:6px;background:#2b3140;display:grid;place-items:center;font-size:13px;line-height:1}
#tabledrawer .ev .tx{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tabledrawer .ev b{font-weight:600}#tabledrawer .ev b.us{color:#9ecbff}#tabledrawer .ev b.them{color:#ff9f8f}
#tabledrawer .ev .n{flex:none;font-weight:800;font-size:16px;font-variant-numeric:tabular-nums}#tabledrawer .ev .n.dmg{color:#ff8f8f}#tabledrawer .ev .n.heal{color:#7fe3a4}#tabledrawer .ev .n.no{color:var(--gt-mut);font-weight:500;font-size:14px}
#tabledrawer .ev.first{margin-top:4px;box-shadow:0 -1px 0 #363c47}
#tabledrawer .now1{display:flex;align-items:center;min-height:42px;border-bottom:1px solid var(--gt-line)}
#tabledrawer .now1 .ev{min-height:40px;font-size:16px;color:var(--gt-fg)}#tabledrawer .now1 .ev .tx{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#tabledrawer .now1 .ev .ic{width:27px;height:27px;font-size:16px}#tabledrawer .now1 .ev .n{font-size:20px}#tabledrawer .now1 .ev .n.no{font-size:14px}
#tabledrawer .now1.new .ev{animation:tlarrive .3s ease-out}@keyframes tlarrive{from{background:#ffffff26;transform:translateY(-8px)}}
@media (prefers-reduced-motion:reduce){#tabledrawer .now1.new .ev{animation:none}}
#tabledrawer .rd{display:flex;align-items:center;gap:8px;height:20px;font-size:14px;line-height:20px;color:var(--gt-mut)}#tabledrawer .rd::before,#tabledrawer .rd::after{content:'';flex:1;height:1px;background:#4a5262}
#tabledrawer .tlfull{position:fixed;z-index:8;top:12%;right:0;bottom:0;width:100%;box-sizing:border-box;display:flex;flex-direction:column;background:var(--gt-bg);border-top:2px solid var(--gt-line);border-radius:14px 14px 0 0;box-shadow:0 -8px 24px #000a;padding:0 10px env(safe-area-inset-bottom,0px)}
@media (min-width:841px){#tabledrawer .tlfull{width:min(var(--tablew,420px),90vw)}}
#tabledrawer .tlhead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0}#tabledrawer .tlhead h2{margin:0;font-size:17px}#tabledrawer .tlhead .tlx{min-width:44px;min-height:44px}
#tabledrawer .tlall{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding-bottom:16px}
#tabledrawer .tlone{padding:2px 0}#tabledrawer .tlone.on{background:#ffd16618}#tabledrawer .tlone .ev{cursor:auto}#tabledrawer .tlone .ev .tx{white-space:normal}
#tabledrawer .tldice,#tabledrawer .tlyou{margin:0 0 2px 38px;font-size:14px;line-height:1.35;color:var(--gt-mut);overflow-wrap:anywhere}#tabledrawer .tlyou{color:#ffd166}
`;
