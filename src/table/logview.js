/* PD-459: the log under the board (docs/design/table-panel-mobile.md section 2): one event, one line: icon, who, what, to whom, number. Newest on top and large.
   A view over g.events (events.js); the home screen places logBox() where it likes. A blow's line waits for the blow on the board (motion.js). */
import { gi } from '../art/icons.js';
import { KINDS, shownEvents, lineParts, lineNumber, lineRoll, lineText, sideOf, dmNotes } from './events.js';
import { newsIn } from '../map/motion.js';
import { openSheet } from './sheets.js';
import { offerOf } from './undo.js';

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
  hear(out, first); clearTimeout(wait.timer); if (next) wait.timer = setTimeout(() => { try { t.emit('state'); } catch {} }, Math.ceil(next - now) + 20);
  return out;
}

function lineEl($, g, e, { cls = '', tag = 'button', onclick } = {}) {
  const name = namer(g), shown = tag === 'button' ? short(g) : name, roll = lineRoll(e), num = roll && !roll.say ? null : lineNumber(e), words = lineParts(e).map(p => typeof p === 'string' ? p : p.key ? $('b', { class: p.key[0] === 'm' ? 'them' : 'us' }, shown(p.key)) : '');
  return $(tag, { class: `ev ${sideOf(e)} ${cls}`, 'data-ev': e.id, 'data-kind': e.k, ...(tag === 'button' ? { type: 'button', 'aria-label': lineText(e, name), onclick } : {}) },
    $('span', { class: 'ic', 'aria-hidden': 'true' }, gi((KINDS[e.k] || ['talk'])[0])), $('span', { class: 'tx' }, ...words, tag === 'button' && e.x ? $('small', { class: 'dx' }, e.x) : null), roll ? $('span', { class: 'evroll', title: roll.say || `rolled ${roll.n}`, 'data-roll': String(roll.n) }, String(roll.n)) : null, num ? $('span', { class: 'n ' + num.tone }, num.text) : null);
}
const rule = ($, r) => $('div', { class: 'rd' }, `Round ${r}`);
/** Lines, newest first, with a rule where a round begins and a hairline gap between turns. */
function lines($, g, list, each) {
  return list.flatMap((e, i) => { const p = list[i - 1]; return [p && p.r !== e.r && e.r ? rule($, e.r) : null, ...each(e, p && p.r === e.r && p.tn !== e.tn ? 'first' : '', i)].filter(Boolean); });
}

/** The box. Its room is the home screen's, so nothing around it moves. */
export function logBox({ t, g, $ }) {
  const list = shownEvents(arrived(t, g).filter(e => !e.gone)).slice(0, 30), top = list[0] ? list[0].id : '', fresh = !!wait.top && top !== wait.top; wait.top = top;
  const offer = offerOf(t);   // PD-464: Undo on the newest line (the one in view); it names the step when that line is about something else
  const undo = () => $('button', { type: 'button', class: 'undo', 'data-undo': offer.id, 'aria-label': `Undo: ${offer.label}`, onclick: ev => { ev.target.disabled = true; offer.go(); } }, offer.anchor === top ? 'Undo' : `Undo ${offer.label}`);
  const open = e => openLog(t, $, e.id), els = lines($, g, list, (e, cls, i) => { const line = lineEl($, g, e, { cls, onclick: () => open(e) }), mine = offer && !i ? undo() : null; return [i ? line : $('div', { class: 'now1' + (fresh ? ' new' : '') }, line, mine)]; });
  if (offer && !list.length) els.push($('div', { class: 'now1' }, $('span', { class: 'muted ev' }, offer.label), undo()));
  return $('section', { class: 'tlog', 'data-log': '', 'data-msgs': '', 'aria-label': 'Log' },
    $('div', { class: 'tllines', role: 'log', 'aria-label': 'What happened, newest first' }, ...(els.length ? els : [$('p', { class: 'muted' }, 'Nothing has happened yet.')])));
}

/* The full log: every event kept, moves included, with its dice; the DM also reads their own part. It is the "What happened" sheet (PD-460). */
export const openLog = (t, $, id) => openSheet('log', id);
/* What this device has heard, longer than the table keeps it (events.js, the last 60); gone with the page. */
const HEARD = 400, heard = new Map();
function hear(all, first) { if (first) heard.clear(); for (const e of all) heard.set(e.id, e); while (heard.size > HEARD) heard.delete(heard.keys().next().value); }
/* While it is open the list stands still (owner, 2026-12-23: it jumped under the reader): what happens meanwhile is counted in the bar on top, and a tap brings it. */
let read = { node: null };
export function fullLog(t, $, id) {
  const room = String((t.meta && t.meta.roomId) || ''), all = arrived(t, t.view().game).length ? [...heard.values()] : [];
  if (!(read.node && read.node.isConnected && read.id === id && read.room === room)) {
    const list = $('div', { class: 'tlfull' }), more = $('button', { type: 'button', class: 'tlmore', onclick: () => { fill(); const b = read.node.closest('.sbody'); if (b) b.scrollTop = 0; } }), node = $('div', {}, $('div', { class: 'tlbar' }, $('span', { class: 'muted' }, 'Newest first'), more), list);
    const fill = () => { const l = [...heard.values()]; read.last = l.length ? l.at(-1).id : ''; more.hidden = true; list.replaceChildren(...fullLines(t, $, id, l)); };
    read = { node, id, room, more }; fill();
  }
  const at = all.findIndex(e => e.id === read.last), n = all.length - 1 - at; read.more.hidden = !n; const say = `${n} new ↑`; if (n && read.more.textContent !== say) read.more.textContent = say;
  return read.node;
}
function fullLines(t, $, id, list) {
  const v = t.view(), g = v.game, mine = v.me === (g.dm || v.host) ? dmNotes(t) : {};
  const els = lines($, g, list.slice().reverse(), (e, cls) => [$('div', { class: 'tlone' + (e.id === id ? ' on' : ''), 'data-full': e.id }, lineEl($, g, e, { cls: cls + (e.gone ? ' gone' : ''), tag: 'div' }),
    e.x ? $('div', { class: 'tldice' }, e.x) : null, mine[e.id] ? $('div', { class: 'tlyou' }, $('b', {}, 'Only you: '), mine[e.id]) : null)]);
  return els.length ? els : [$('p', { class: 'muted' }, 'Nothing has happened yet.')];
}

export const LOG_CSS = `
#tabledrawer .tlog{height:100%;display:flex;flex-direction:column;overflow:clip;margin:0;font-size:15px;line-height:18px}
#tabledrawer .tllines{flex:1 1 0;min-height:0;overflow:clip}
#tabledrawer .ev{display:flex;align-items:center;gap:7px;width:100%;min-height:27px;padding:0 2px 0 5px;margin:0;border:0;border-left:4px solid #5a6273;border-radius:0;background:none;font:inherit;text-align:left;color:#c9cdd5;cursor:pointer}
#tabledrawer .tllines>.ev{height:27px}
#tabledrawer .ev.us{border-left-color:#5f9ff0}#tabledrawer .ev.them{border-left:4px double #ff5a4a}#tabledrawer .ev.dm{border-left-color:#ffd166}
#tabledrawer .ev .ic{flex:none;width:22px;height:22px;border-radius:6px;background:#2b3140;display:grid;place-items:center;font-size:15px;line-height:1;color:#dfe3ea}
/* the colour says what sort of news it is */
#tabledrawer .ev:is([data-kind=hit],[data-kind=shot],[data-kind=crit],[data-kind=burn],[data-kind=save],[data-kind=hurt]) .ic{color:#ff9f8f}#tabledrawer .ev:is([data-kind=heal],[data-kind=up]) .ic{color:#7fe3a4}#tabledrawer .ev:is([data-kind=xp],[data-kind=loot],[data-kind=story]) .ic{color:#ffd166}#tabledrawer .ev:is([data-kind=spell],[data-kind=power],[data-kind=cond]) .ic{color:#cdb0ff}
#tabledrawer .ev .tx{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tabledrawer .ev b{font-weight:600}#tabledrawer .ev b.us{color:#9ecbff}#tabledrawer .ev b.them{color:#ff9f8f}
#tabledrawer .ev .n{flex:none;font-weight:800;font-size:16px;font-variant-numeric:tabular-nums}#tabledrawer .ev .n.dmg{color:#ff8f8f}#tabledrawer .ev .n.heal{color:#7fe3a4}#tabledrawer .ev .n.no{color:var(--gt-mut);font-weight:500;font-size:14px}
#tabledrawer .ev .evroll{flex:none;width:30px;height:24px;display:grid;place-items:center;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:#3b4a66;color:#fff;font-weight:700;font-size:14px;line-height:1;font-variant-numeric:tabular-nums}#tabledrawer .now1 .ev .evroll{width:34px;height:28px;font-size:16px}
#tabledrawer .ev .dx{display:none}
#tabledrawer .ev.first{margin-top:4px;box-shadow:0 -1px 0 #363c47}
#tabledrawer .now1 .ev{flex:1;min-width:0;width:auto}#tabledrawer .ev.gone .tx,#tabledrawer .ev.gone .n{text-decoration:line-through;opacity:.6}
#tabledrawer .home button.undo{flex:none;max-width:45%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:52px;min-height:40px;height:40px;margin:-6px 0;padding:0 6px;border:0;background:none;color:#a9cbff;text-decoration:underline;font-size:15px}
#tabledrawer .hmid.acting:has([data-undo]) .hact:not(.need),#tabledrawer .hmid.acting:has([data-undo]) .hact.low{max-height:107px}
#tabledrawer .now1{display:flex;align-items:center;min-height:42px;border-bottom:1px solid var(--gt-line)}
#tabledrawer .now1 .ev{min-height:40px;font-size:16px;color:var(--gt-fg)}#tabledrawer .now1 .ev .tx{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#tabledrawer .now1 .ev .ic{width:27px;height:27px;font-size:18px}#tabledrawer .now1 .ev .n{font-size:20px}#tabledrawer .now1 .ev .n.no{font-size:14px}
#tabledrawer .now1.new .ev{animation:tlarrive .3s ease-out}@keyframes tlarrive{from{background:#ffffff26;transform:translateY(-8px)}}
@media (prefers-reduced-motion:reduce){#tabledrawer .now1.new .ev{animation:none}}
#tabledrawer .rd{display:flex;align-items:center;gap:8px;height:20px;font-size:14px;line-height:20px;color:var(--gt-mut)}#tabledrawer .rd::before,#tabledrawer .rd::after{content:'';flex:1;height:1px;background:#4a5262}
#tabledrawer .tlbar{position:sticky;top:-2px;z-index:1;display:flex;align-items:center;justify-content:space-between;height:44px;background:var(--gt-card);border-bottom:1px solid var(--gt-line)}#tabledrawer .home .tlmore{min-height:40px;min-width:88px;border-radius:20px;border:1px solid #c8963c;background:#4a390f;color:inherit;font-size:15px}
#tabledrawer .tlone{padding:2px 0}#tabledrawer .tlone.on{background:#ffd16618}#tabledrawer .tlone .ev{cursor:auto}#tabledrawer .tlone .ev .tx{white-space:normal}
#tabledrawer .tldice,#tabledrawer .tlyou{margin:0 0 2px 38px;font-size:14px;line-height:1.35;color:var(--gt-mut);overflow-wrap:anywhere}#tabledrawer .tlyou{color:#ffd166}
/* with room to spare (a desktop, a tall phone out of a fight) each line has its dice in words under it, and long names are not cut */
#tabledrawer .tllines{container-type:size}
@container (min-height:220px){#tabledrawer .tllines .ev .dx{display:block;font-size:14px;line-height:17px;color:var(--gt-mut);font-weight:400}#tabledrawer .tllines>.ev{height:auto;min-height:27px;padding-top:2px;padding-bottom:2px}#tabledrawer .tllines .ev .tx,#tabledrawer .now1 .ev .tx{white-space:normal;display:block;overflow:visible}#tabledrawer .now1{padding:3px 0}}
`;
