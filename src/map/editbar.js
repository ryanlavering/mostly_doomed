/* PD-458: the screen of map edit mode (docs/design/table-panel-mobile.md, section 5): a top line, one row of tools, a drawn palette, the board, and a bottom line with undo, redo and Done.
   It draws and asks; what a tool does on the board is mappane.js. */
import { PAINT_SHAPES } from './shapes.js';
import { FEATURES } from './features.js';
import { PLACES } from './scenetables.js';
import { foldBar, swipe, FOLD_CSS } from '../table/fold.js';   // PD-467

/* [id, name, icon path] */
const TOOLS = [['brush', 'Brush', 'M4 20c3 0 5-1 5-4a3 3 0 0 0-4-2c-2 1 0 4-3 5M10 14L20 4M9 13l3 3'], ['line', 'Line', 'M5 19L19 5M3 19h4M17 5h4'], ['box', 'Box', 'M4 5h16v14H4z'], ['fill', 'Fill an area', 'M5 11l7-7 7 7-7 7zM5 11h14M20 15c1 2 1.5 3 0 4-1.5-1-1-2 0-4'],
  ['erase', 'Erase, back to floor', 'M8 19l-5-5 9-9 7 7-7 7zM8 9l7 7M8 19h13'], ['entry', 'Way in or out, or a thing to look over', 'M12 3h8v18h-8M3 12h11M10 8l4 4-4 4'], ['who', 'Characters and monsters', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-5 3-7 8-7s8 2 8 7'], ['whole', 'Whole map', 'M4 7h16M4 12h16M4 17h10']];
const BOXES = ['rect', 'rectfill', 'oval', 'ovalfill'];
/* [paint tool, name on the swatch, full name, swatch background]: the colours are the board's own (mappane.js) */
const PAL = [['o', 'Floor', 'Floor', '#2a2f3a'], ['s', 'Wall', 'Wall', '#0b0c0f'], ['d', 'Rough', 'Rough ground', 'repeating-linear-gradient(45deg,#5a4a2a 0 7px,#6d5a34 7px 9px)'], ['w', 'Water', 'Water', 'repeating-linear-gradient(0deg,#1f4f7a 0 8px,#2c6699 8px 10px)'],
  ['h', '½ cov', 'Half cover', 'linear-gradient(0deg,#33506b 50%,#2a2f3a 50%)'], ['t', '¾ cov', 'Three-quarters cover', 'linear-gradient(0deg,#2b4560 75%,#2a2f3a 75%)'], ['D', 'Door', 'Door', '#8a6a2a'], ['O', 'Open', 'Open door', '#3f6a45'], ['L', 'Lock', 'Locked door', '#9a3a3a'], ['secret', 'Secret', 'Secret door', '#2f2540'],
  ['hide', 'Dark', 'Dark: players do not see it', 'repeating-linear-gradient(135deg,#000 0 8px,#17191f 8px 12px)'], ['reveal', 'Light', 'Light: players see it', '#59616f']];
/** What the DM has in hand. Kept while the page is open. */
export const ui = { tool: 'brush', ink: 's', box: 1, who: 'place', mark: 'way', thing: 'tavern|0', sheet: null, lockAt: null, down: null, scroll: 0 };
export const resetBar = () => { ui.sheet = null; ui.lockAt = null; ui.down = null; };
/** The board's tool and shape for it: a paint tool, 'erase', 'entry', or 'place' | 'move' | 'remove'. */
export function boardTool() {
  if (ui.tool === 'entry') return [ui.mark === 'way' ? 'entry' : 'feat', 'free'];
  if (ui.tool === 'who') return [ui.who, 'free'];
  if (ui.tool === 'erase') return ['erase', 'free'];
  return [ui.ink, ui.tool === 'line' ? 'line' : ui.tool === 'box' ? BOXES[ui.box] : ui.tool === 'fill' ? 'fill' : 'free'];
}
export const isPaint = tool => !['entry', 'feat', 'place', 'move', 'remove'].includes(tool);
/** What the tool in hand does, for the bottom line. */
export function toolHelp({ placeKey = '', picked = '', from = null } = {}) {
  const ink = PAL.find(p => p[0] === ui.ink)[2].split(':')[0];
  if (ui.tool === 'erase') return 'Erase: drag to go back to floor';
  if (ui.tool === 'entry') return ui.mark === 'way' ? 'Tap a square to add a way in or out, a marker to remove it' : 'Tap a square to put it there, a star to remove it';
  if (ui.tool === 'who') return ui.who === 'remove' ? 'Tap a token to take it off (hidden ones too)' : ui.who === 'move' ? (picked ? `Tap where ${picked} goes` : 'Tap a token, then where it goes') : placeKey ? 'Tap a square to put the token there' : 'Pick a token, then tap a square';
  if (ui.ink === 'secret') return 'Secret door: tap a square';
  if (from) return `${ink}: now tap the other end`;
  return ui.tool === 'fill' ? `${ink}: tap an area to fill it` : ui.tool === 'line' ? `${ink}, line: drag from end to end` : ui.tool === 'box' ? `${ink}, ${PAINT_SHAPES.find(s => s[0] === BOXES[ui.box])[1].toLowerCase()}: drag. Tap Box again to change it` : `${ink}: drag to paint`;
}

const CSS = `#tabledrawer [data-editmap]{position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);z-index:8;display:flex;flex-direction:column;background:#241d10;color:#f2efe8;border-left:1px solid #c8963c;box-sizing:border-box}
@media (min-width:841px){#tabledrawer [data-editmap]{width:min(var(--tablew,420px),90vw)}}
#tabledrawer [data-editmap] button{box-sizing:border-box;margin:0;font:inherit;color:inherit;background:#33405e;border:1px solid #6b5a35;border-radius:8px;min-width:0;min-height:40px;cursor:pointer;padding:0 6px}
#tabledrawer [data-editmap] button:disabled{opacity:.4;cursor:default}
#tabledrawer .ehead{flex:none;padding:calc(6px + env(safe-area-inset-top,0px)) 10px 6px;min-height:46px;box-sizing:border-box;border-bottom:1px solid #6b5a35;line-height:1.25}
#tabledrawer .ehead b{display:block;font-size:16px}#tabledrawer .ehead span{display:block;font-size:13px;color:#d9d2c2}
#tabledrawer .eunfurl{flex:none}#tabledrawer .eunfurl.in{animation:eunfurl .22s ease-out}@keyframes eunfurl{from{clip-path:inset(0 0 100% 0);transform:translateY(-14px)}to{clip-path:inset(0)}}
#tabledrawer .etools{display:grid;grid-template-columns:repeat(8,minmax(0,1fr))}
#tabledrawer [data-editmap] .etools button{height:46px;padding:0;border:0;border-bottom:4px solid transparent;border-radius:0;background:none}
#tabledrawer .etools svg{width:24px;height:24px;display:block;margin:auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#tabledrawer [data-editmap] .etools button[aria-pressed=true]{background:#4a390f;border-bottom-color:#ffd166;color:#ffd166}
#tabledrawer .epal{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;padding:4px;height:100px;box-sizing:border-box;align-content:start;border-bottom:2px solid #c8963c}
#tabledrawer [data-editmap] .epal button{position:relative;height:44px;padding:0;font-size:14px;line-height:1;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000,0 1px 2px #000;overflow:hidden}
#tabledrawer [data-editmap] .epal button.gate{box-shadow:inset 0 0 0 4px #0000,inset 0 0 0 6px #d8b36a}
#tabledrawer [data-editmap] .epal button[aria-pressed=true]{outline:3px solid #ffd166;outline-offset:-1px;font-weight:700}
#tabledrawer .epal.ink button[aria-pressed=true]::after{content:'✓';position:absolute;right:2px;top:1px;width:16px;height:16px;border-radius:50%;background:#ffd166;color:#1a1405;font:700 13px/16px system-ui;text-shadow:none}
#tabledrawer .epal.opts{display:flex;flex-direction:column;gap:4px}#tabledrawer .epal .o{display:flex;gap:4px;height:44px;min-width:0}#tabledrawer [data-editmap] .epal.opts button{flex:1 1 0;font-size:15px;text-shadow:none}
#tabledrawer [data-editmap] .epal.opts button[aria-pressed=true]{background:#4a390f;color:#ffd166}#tabledrawer .epal.opts p{margin:0;padding:3px 6px;font-size:14px;color:#d9d2c2}
#tabledrawer [data-editmap] .epal select{flex:1 1 0;min-width:0;height:44px;min-height:40px;padding:0 6px}
#tabledrawer .emap{flex:1;min-height:0;position:relative;background:#000}#tabledrawer .emap .mapscroll{position:absolute;inset:0;overflow:auto;scrollbar-width:none}#tabledrawer .emap .mapscroll::-webkit-scrollbar{display:none}
#tabledrawer .ebar{flex:none;display:flex;gap:6px;align-items:center;padding:6px 6px calc(6px + env(safe-area-inset-bottom,0px));min-height:58px;box-sizing:border-box;border-top:2px solid #c8963c}
#tabledrawer .ehint{flex:1;min-width:0;height:44px;display:flex;align-items:center;gap:6px;font-size:14px;line-height:1.2;overflow:hidden}#tabledrawer .ehint span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}#tabledrawer .ehint input{width:4.5em;flex:none;min-height:40px}
#tabledrawer [data-editmap] .ebar button{flex:none;width:46px;height:46px;font-size:21px}#tabledrawer [data-editmap] .ebar button.done{width:74px;font-size:16px;font-weight:700;background:#6ea8fe;color:#0b1020;border-color:#6ea8fe}
#tabledrawer .esheet{position:absolute;left:0;right:0;bottom:0;z-index:2;max-height:68%;display:flex;flex-direction:column;background:var(--gt-card);border-top:1px solid #4a5468;border-radius:16px 16px 0 0;box-shadow:0 -8px 24px #000a}
#tabledrawer .esheet .head{flex:none;display:flex;align-items:center;padding:6px 6px 2px 12px}#tabledrawer .esheet h2{flex:1;margin:0;font-size:18px}#tabledrawer [data-editmap] .esheet .head button{width:44px;height:44px;background:none;border:0;font-size:22px}
#tabledrawer .esheet .body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 12px calc(12px + env(safe-area-inset-bottom,0px))}
#tabledrawer .esheet .row{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px;align-items:center}#tabledrawer .esheet select,#tabledrawer .esheet input[type=text]{flex:1 1 9em;width:auto;min-width:0;min-height:42px}#tabledrawer [data-editmap] .esheet button{min-height:44px;padding:0 12px}
#tabledrawer .esheet.down{visibility:hidden;pointer-events:none}#tabledrawer [data-editmap] button.everveil{position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:0;background:#0005;z-index:1;margin:0}
#tabledrawer .esheet h3{margin:10px 0 4px;font-size:14px;color:var(--gt-mut)}#tabledrawer .esheet p{margin:0 0 8px}`;
function style() { if (typeof document === 'undefined' || document.getElementById('editbar-css')) return; const e = document.createElement('style'); e.id = 'editbar-css'; e.textContent = CSS + FOLD_CSS; document.head.append(e); }
const svg = inner => { const s = document.createElement('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`; return s.firstChild; };

/** The palette, or for the two tools that do not paint their choices, at the same height. `who` is the row of token pickers. */
/** The thing picked in the list: [name, what one sees, what it hides, where it stands]. */
/** [name, what one sees, what it hides], or null for a person, who is made up on the spot (MD-25). */
export const thingPicked = () => { if (ui.thing === 'who') return null; const [p, i] = ui.thing.split('|'); return (FEATURES[p] || FEATURES.tavern)[+i] || FEATURES.tavern[0]; };
function palette({ $, redo, who, entries, feats }) {
  if (ui.tool === 'who') return $('div', { class: 'epal opts', role: 'group', 'aria-label': 'Characters and monsters' }, ...who());
  if (ui.tool === 'entry') return $('div', { class: 'epal opts', role: 'group', 'aria-label': 'Ways and things' },
    $('div', { class: 'o' }, ...[['way', 'Ways in and out'], ['feat', 'Things']].map(([k, n]) => $('button', { type: 'button', 'data-mark': k, 'aria-pressed': String(ui.mark === k), onclick: () => { ui.mark = k; redo(true); } }, n))),
    ui.mark === 'way' ? $('div', { class: 'o' }, $('button', { onclick: () => { ui.sheet = 'ways'; redo(); } }, `Names (${entries})`))
      : $('div', { class: 'o' }, $('select', { 'aria-label': 'Thing to put down', onchange: e => { ui.thing = e.target.value; redo(); } }, $('option', Object.assign({ value: 'who' }, ui.thing === 'who' ? { selected: '' } : {}), 'a person to talk to'), ...PLACES.map(p => $('optgroup', { label: p.name }, ...FEATURES[p.id].map((f, i) => $('option', Object.assign({ value: `${p.id}|${i}` }, ui.thing === `${p.id}|${i}` ? { selected: '' } : {}), f[0]))))), $('button', { style: 'flex:0 0 6.5em', onclick: () => { ui.sheet = 'feats'; redo(); } }, `List (${feats})`)));
  return $('div', { class: 'epal ink', role: 'group', 'aria-label': 'Palette' }, ...PAL.map(([k, short, full, bg]) => $('button', { type: 'button', class: 'DOL'.includes(k) ? 'gate' : '', 'data-ink': k, 'aria-label': full, title: full, 'aria-pressed': String(ui.ink === k && ui.tool !== 'erase'), style: `background:${bg}`,
    onclick: () => { ui.ink = k; ui.lockAt = null; if (ui.tool === 'erase') ui.tool = 'brush'; redo(true); } }, short)));
}

/** The whole edit screen. `o`: {$, redo(toolChanged), board, sub, hint, undo, redo2, done, can: {undo, redo}, who(), entries, sheet(name): {title, body[]}, lock: {at, value, set} | null} */
export function editView(o) {
  style(); const { $, redo } = o;
  const tools = $('div', { class: 'etools', role: 'toolbar', 'aria-label': 'Map tools' }, ...TOOLS.map(([k, name, path]) => {
    const oval = k === 'box' && ui.box > 1, label = k === 'box' ? `${name}, ${PAINT_SHAPES.find(s => s[0] === BOXES[ui.box])[1].toLowerCase()}` : name;
    const b = $('button', { type: 'button', 'data-tool': k, 'aria-label': label, title: label, ...(k === 'whole' ? { 'aria-expanded': String(ui.sheet === 'whole') } : { 'aria-pressed': String(ui.tool === k) }), onclick: () => {
      if (k === 'whole') { ui.sheet = ui.sheet ? null : 'whole'; return redo(); }
      if (k === 'box' && ui.tool === 'box') ui.box = (ui.box + 1) % BOXES.length; ui.tool = k; ui.sheet = ui.lockAt = null; redo(true); } });
    b.append(svg((oval ? '<ellipse cx="12" cy="12" rx="8" ry="7"/>' : `<path d="${path}"/>`) + (k === 'box' && ui.box % 2 ? '<path d="M8 9l7 7M8 13l3 3M12 9l4 4"/>' : '')));
    return b; }));
  const lock = o.lock;
  const sheet = ui.sheet ? o.sheet(ui.sheet) : null;
  /* PD-467: a tap on the map behind the sheet (or a swipe down on its head) folds it to a bar; the bar brings it back where it was */
  let veil = null, bar = null, box = null, head = null;
  if (sheet) {
    const down = ui.down === ui.sheet;
    head = $('div', { class: 'head' }, $('h2', {}, sheet.title), $('button', { type: 'button', 'aria-label': 'Close', onclick: () => { ui.sheet = ui.down = null; redo(); } }, '✕'));
    box = $('div', { class: 'esheet' + (down ? ' down' : ''), role: 'dialog', 'aria-label': sheet.title }, head, $('div', { class: 'body' }, ...sheet.body));
    const set = on => { const body = box.querySelector('.body'); if (on) ui.scroll = body.scrollTop; ui.down = on ? ui.sheet : null; redo(); };
    swipe(head, 1, () => set(true));
    if (down) { bar = foldBar($, 'data-folded'); bar.hidden = false; bar.label(sheet.title); bar.onclick = () => set(false); }
    else { veil = $('button', { type: 'button', class: 'everveil', 'aria-label': 'Look at the map', tabindex: '-1', onclick: () => set(true) }); if (ui.scroll) setTimeout(() => { box.querySelector('.body').scrollTop = ui.scroll; ui.scroll = 0; }, 0); }
  } else ui.down = null;
  return $('div', { 'data-editmap': '', 'data-board': '' },
    $('div', { class: 'ehead' }, $('b', {}, 'Editing the map'), $('span', {}, o.sub)),
    $('div', { class: 'eunfurl' + (o.since < 220 ? ' in' : ''), style: `animation-delay:-${Math.min(220, o.since | 0)}ms` }, tools, palette(o)),   // a redraw carries the unfurling on; it does not start it again
    $('div', { class: 'emap' }, o.board, veil),
    $('div', { class: 'ebar' },
      lock ? $('label', { class: 'ehint' }, `Door ${lock.at} DC `, $('input', { type: 'number', inputmode: 'numeric', min: '1', max: '30', 'aria-label': `Lock DC of the door at ${lock.at}`, 'data-keep': 'lockbar', placeholder: String(lock.map), value: lock.value, onchange: e => lock.set(e.target.value) }))
        : $('div', { class: 'ehint', role: 'status' }, $('span', {}, o.hint)),
      $('button', Object.assign({ type: 'button', 'aria-label': 'Undo edit', title: 'Undo edit', onclick: o.undo }, o.can.undo ? {} : { disabled: '' }), '↶'),
      $('button', Object.assign({ type: 'button', 'aria-label': 'Redo edit', title: 'Redo edit', onclick: o.redoEdit }, o.can.redo ? {} : { disabled: '' }), '↷'),
      $('button', { type: 'button', class: 'done', onclick: o.done }, 'Done')),
    bar, box);
}

/* Esc is Back, Ctrl+Z is Undo, while the edit screen is up */
if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
  const view = document.querySelector('#tabledrawer:not([hidden]) [data-editmap]'); if (!view || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
  const press = sel => { const b = view.querySelector(sel); if (b) { e.preventDefault(); b.click(); } };
  if (e.key === 'Escape') press('.esheet [aria-label="Close"]');
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') press(`.ebar [aria-label="${e.shiftKey ? 'Redo' : 'Undo'} edit"]`);
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') press('.ebar [aria-label="Redo edit"]');
});
