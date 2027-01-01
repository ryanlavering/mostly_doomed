/* MD-263: the story so far: the whole account of the game, oldest first (docs/design/chronicle.md). How much is told is the depth's; what is told, the filter's. It stands still while it is read: what happens meanwhile is counted, and a tap brings it. */
import { account, newestRow } from './chronicle.js';
import { DEPTHS, FILTERS, tellAll, depthFor, rowFor, fightWords } from './account.js';
import { lineEl, nameKeys, keyName } from './logview.js';
import { momentOf } from './clock.js';
import { dmNotes } from './events.js';
import { diaryOf } from './diary.js';
import { blockEl, letters, SCROLL_CSS } from './scroll.js';
import { host } from './host.js';
import { gi } from '../art/icons.js';
import { openLine, titleOf } from './story.js';
import { momentPane, MOMENT_CSS } from './momentpane.js';
import { nextStep, stepMs, indexOf } from './moment.js';
import { toStory, fromStory, BIGGEST } from './storyfile.js';

const KEY = 'md.table.depth', MAP = 'md.table.storymap', PAGE = 200;
/* MD-284: the bookmark of this device in a game: {i: the row, set: placed by hand}. Until it is placed by hand it follows the reading. */
const DWELL_MS = 700, markKey = room => `md.table.bookmark.${room}`;
const bookmark = room => { try { const m = JSON.parse(localStorage.getItem(markKey(room))); return m && Number.isInteger(m.i) ? { i: m.i, set: m.set === true } : null; } catch { return null; } };
const RIBBON = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12v18l-6-5-6 5z"/></svg>';
const depthNow = () => { const i = DEPTHS.findIndex(([id]) => id === localStorage.getItem(KEY)); return Math.max(2, i + 1); };   // how much the log tells; the story itself is the scroll (MD-279), and always what is opened first
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
let at = { node: null };
export function storySheet(t, $, id) {
  const room = String((t.meta && t.meta.roomId) || '');
  if (!(at.node && at.node.isConnected && at.id === id && at.room === room)) at = make(t, $, id, room);
  at.count(); return at.node;
}
function make(t, $, id, room) {
  const me = { id, room, rows: [], stored: true, top: -1, depth: 1, want: '', from: 0, to: 0, open: new Set() };
  const list = $('div', { class: 'tlfull' }), out = $('p', { class: 'muted slout', hidden: '' }), more = $('button', { type: 'button', class: 'tlmore', title: 'To the newest line', onclick: () => load(true) });
  const depths = $('div', { class: 'sldepth', role: 'group', 'aria-label': 'How much is told' }, ...DEPTHS.map(([d, label], i) => $('button', { type: 'button', 'data-depth': d, onclick: () => turn(i + 1) }, label)));
  const turn = d => { stop(); try { if (d > 1) localStorage.setItem(KEY, DEPTHS[d - 1][0]); } catch {} me.depth = d; if (d === 1) me.want = want.value = ''; keep(draw); };
  const logBtn = $('button', { type: 'button', 'data-storylog': '', title: 'The log behind the story, line by line', onclick: () => turn(depthNow()) }, 'Log');
  const want = $('select', { 'data-storyfilter': '', 'aria-label': 'What to show', onchange: ev => { me.want = ev.target.value; ev.target.blur(); stay(); } });
  const body = () => me.node.closest('.sbody');
  /* Step 4: the map shows the line at the reading mark. The mark goes down the page with the scrolling, so the first line and the last are both reached; a tapped line holds it until the next scroll. */
  const pane = momentPane($, { token: k => { if (k === me.want || !k && me.want[1] !== ':') return; if (k && ![...want.options].some(o => o.value === k)) want.append($('option', { value: k }, keyName(t.view().game, k))); me.want = want.value = k; if (k && me.depth < 3) me.depth = 3; me.near = pane.i; draw(); me.near = undefined; goTo(pane.i); }, place: i => { me.near = i; draw(); me.near = undefined; goTo(i, 'start'); }, world: () => stop() });
  const game = () => me.src ? me.src.g : t.view().game;   // a story out of a file has its own world, and nobody of this table in it
  /* Step 5: played from the marked line on. A scroll, a tap on a line or the end stops it. */
  const SPEEDS = [1, 2, 4], playBtn = $('button', { type: 'button', 'data-storyplay': '', onclick: () => me.play ? stop() : start() }), fast = $('button', { type: 'button', 'data-storyspeed': '', title: 'How fast it plays', onclick: () => { me.speed = SPEEDS[(SPEEDS.indexOf(me.speed) + 1) % 3]; showPlay(); } });
  const showPlay = () => { playBtn.textContent = me.play ? '❚❚' : '▶'; playBtn.setAttribute('aria-label', me.play ? 'Stop playing' : 'Play from here'); fast.textContent = `${me.speed}×`; fast.setAttribute('aria-label', `Speed: ${me.speed} times`); }; me.speed = 1; showPlay(); pane.box.append($('div', { class: 'slplay' }, playBtn, fast));
  function stop() { if (!me.play) return; clearTimeout(me.play); me.play = 0; showPlay(); }
  function start() {
    if (!me.rows.length) return; let i = pane.i; if (nextStep(me.rows, i, pane.world) < 0) { if (pane.world) i = -1; else { let n = indexOf(me.rows, i); while (n > 0 && me.rows[n].k !== 'place') n--; i = me.rows[n].i - 1; } }   // at the end: this place once more, or the whole way
    me.play = 1; showPlay(); step(i);
  }
  function step(from) {
    if (!me.play || at !== me || !pane.box.isConnected || !pane.box.offsetParent && !pane.box.clientWidth) return stop(); const i = nextStep(me.rows, from, pane.world); if (i < 0) return stop();
    const ms = stepMs(me.rows[indexOf(me.rows, i)], pane.world) / me.speed; follow(i); pane.play(me.rows, i, game(), ms); me.play = setTimeout(step, ms, i);
  }
  /** The mark on the line for row `i`, and that line in sight. */
  function follow(i) {
    if (me.last !== undefined && i > me.last && me.to < me.count1) { me.near = i; draw(); me.near = undefined; } const all = lines(), n = all.filter(x => Number(x.dataset.i) <= i).at(-1) || all[0]; if (!n) return; me.hold = i; me.pick = Number(n.dataset.i); if (me.here !== n) mark(n);
    const r = n.getBoundingClientRect(), y1 = body().getBoundingClientRect().bottom; if (r.top < pane0() + 4 || r.bottom > y1 - 40) { bring(n, 'center'); bring(n, 'center'); } me.still = body().scrollTop;
  }
  const mark = n => { if (me.here) me.here.classList.remove('slhere'); me.here = n; n.classList.add('slhere'); };
  const mapped = () => { try { return localStorage.getItem(MAP) !== 'off'; } catch { return true; } };
  const mapBtn = $('button', { type: 'button', 'data-storymap': '', title: 'The map as it was at the line you read', onclick: () => { try { localStorage.setItem(MAP, mapped() ? 'off' : 'on'); } catch {} stop(); keep(showMap); look(); } }, 'Map');
  const showMap = () => { const on = mapped(); me.node.classList.toggle('mapped', on); pane.box.hidden = !on; mapBtn.setAttribute('aria-pressed', String(on)); };
  const lines = () => [...list.querySelectorAll('[data-i]')].filter(n => n.offsetParent), pane0 = () => bar.getBoundingClientRect().bottom;
  function look() {
    const b = body(); if (!b || me.play || !mapped() || !me.rows.length) return; const all = lines(); if (!all.length) return; const y0 = pane0(), y1 = b.getBoundingClientRect().bottom, room = b.scrollHeight - b.clientHeight, y = y0 + 6 + (y1 - y0 - 12) * (room > 1 ? Math.min(1, b.scrollTop / room) : 1);
    let n = me.pick !== undefined ? all.find(x => Number(x.dataset.i) === me.pick) || (me.hold !== undefined ? all.filter(x => Number(x.dataset.i) <= me.pick).at(-1) : null) : null; if (!n) { let lo = 0, hi = all.length - 1; n = all[0]; while (lo <= hi) { const m = (lo + hi) >> 1; if (all[m].getBoundingClientRect().top <= y) { n = all[m]; lo = m + 1; } else hi = m - 1; } }
    if (me.here !== n) mark(n);
    const last = room > 1 && b.scrollTop >= room - 1 || room <= 1, i = me.pick === undefined && last && n === all.at(-1) && me.to >= me.count1 && !me.want ? me.top : me.pick !== undefined && me.hold !== undefined ? me.hold : Number(n.dataset.i); pane.show(me.rows, i, game());   // at the very end: the latest there is
  }
  /* Only the page of the account moves: scrollIntoView would push the whole screen as well. */
  const bring = (n, block) => { const b = body(), y0 = pane0(), y1 = b.getBoundingClientRect().bottom, r = n.getBoundingClientRect(); b.scrollTop += r.top - (block === 'start' ? y0 + 6 : Math.max(y0 + 6, (y0 + y1 - r.height) / 2)); };
  const goTo = (i, block = 'center') => { me.reading = false; const n = lines().filter(x => Number(x.dataset.i) <= i).at(-1) || lines()[0]; if (!n) return; stop(); me.hold = undefined; bring(n, block); bring(n, block); me.pick = Number(n.dataset.i); me.still = body().scrollTop; look(); };
  let due = 0, dwell = 0; const later = () => { clearTimeout(dwell); dwell = setTimeout(read, DWELL_MS); const b = body(); if (b && me.still !== undefined && Math.abs(b.scrollTop - me.still) > 4) { stop(); me.pick = me.still = me.hold = undefined; } if (!due) due = requestAnimationFrame(() => { due = 0; look(); }); };
  list.addEventListener('click', ev => { const n = ev.target.closest('[data-i]'); if (!n || ev.target.closest('button')) return; stop(); me.hold = undefined; me.pick = Number(n.dataset.i); me.still = body().scrollTop; look(); });
  /* The row at the top of the page is still there after a change, or the nearest one before it. */
  const keep = fn => {
    const b = body(), y0 = b ? pane0() : 0, first = b && [...list.querySelectorAll('[data-i]')].find(n => n.offsetParent && n.getBoundingClientRect().bottom > y0 + 4), i = first ? Number(first.dataset.i) : -1, dy = first ? first.getBoundingClientRect().top : 0;
    if (i >= 0) me.near = i; fn(); me.near = undefined; if (i < 0) return;
    const now = [...list.querySelectorAll('[data-i]')].filter(n => n.offsetParent && Number(n.dataset.i) <= i).at(-1); if (now) b.scrollTop += now.getBoundingClientRect().top - dy;
  };
  /* Another filter: the same time in the story, as near as there is a line. */
  const stay = () => { const n = middle(), i = n ? Number(n.dataset.i) : undefined; stop(); me.reading = false; me.pick = me.hold = undefined; me.near = i; if (i === undefined) { me.from = 0; me.to = PAGE; } draw(); me.near = undefined; const to = i !== undefined && (lines().filter(x => Number(x.dataset.i) <= i).at(-1) || lines()[0]); if (to) { bring(to, 'center'); bring(to, 'center'); } };
  /* MD-284: the bookmark. What counts as read is the line in the middle of the page, or the last one at the very end, once the page has stood still for a moment, and only for who reads on from the bookmark (or from the start): a jump to somewhere else leaves it where it is. */
  const middle = () => { const b = body(), all = b ? lines() : []; if (!all.length) return null; if (b.scrollTop >= b.scrollHeight - b.clientHeight - 1 && me.to >= me.count1) return all.at(-1); const y = (pane0() + b.getBoundingClientRect().bottom) / 2; return all.filter(n => n.getBoundingClientRect().top <= y).at(-1) || all[0]; };
  const putMark = m => { try { if (m) localStorage.setItem(markKey(room), JSON.stringify(m)); else localStorage.removeItem(markKey(room)); } catch {} ribbon(); };
  function ribbon() { const m = me.src ? null : bookmark(room), n = m && [...list.children].filter(x => x.dataset.i !== undefined && Number(x.dataset.i) <= m.i).at(-1), on = n && (m.i <= me.last || me.to >= me.count1) ? n : null; if (me.flag !== on) { if (me.flag) me.flag.classList.remove('slmark'); if (on) on.classList.add('slmark'); me.flag = on; } }
  function read() {
    const b = body(); if (me.src || me.want || at !== me || !b || !list.offsetParent) return; const all = lines(); if (!all.length) return; const m = bookmark(room), y0 = pane0(), top = all.find(n => n.getBoundingClientRect().bottom > y0) || all[0];
    if (!me.reading) me.reading = m ? Number(top.dataset.i) <= m.i : !me.from && top === all[0]; if (!me.reading || m && m.set) return; const i = Number(middle().dataset.i); if (!m || i > m.i) putMark({ i, set: false });
  }
  const marks = $('div', { class: 'slmarks', hidden: '', role: 'group', 'aria-label': 'Bookmark' });
  const markBtn = $('button', { type: 'button', class: 'slflag', 'data-bookmark': '', 'aria-label': 'Bookmark', title: 'Bookmark', 'aria-expanded': 'false', onclick: () => markMenu(marks.hidden) }); markBtn.innerHTML = RIBBON;
  function markMenu(on) {
    marks.hidden = !on; markBtn.setAttribute('aria-expanded', String(on)); if (!on) return; const m = bookmark(room), b = (attr, text, run) => $('button', { type: 'button', [attr]: '', onclick: () => { markMenu(false); run(); } }, text);
    const chosen = me.pick !== undefined ? lines().find(n => Number(n.dataset.i) === me.pick) : null, spot = chosen || (mapped() && me.here && me.here.isConnected ? me.here : middle());
    marks.replaceChildren($('p', { class: 'muted' }, !m ? 'The bookmark follows your reading.' : m.set ? 'The bookmark stays where you put it.' : 'The bookmark follows your reading. Put it somewhere yourself and it stays there.'), ...[m ? b('data-gomark', 'Go to it', toMark) : null,
      spot ? b('data-putmark', chosen ? 'Put it at the chosen line' : 'Put it here', () => putMark({ i: Number(spot.dataset.i), set: true })) : null, m && m.set ? b('data-freemark', 'Follow my reading', () => { putMark({ i: m.i, set: false }); later(); }) : null].filter(Boolean));
  }
  function toMark() { const m = bookmark(room); if (!m) return; stop(); me.want = want.value = ''; me.near = m.i; draw(); me.near = undefined; goTo(m.i); me.pick = me.hold = undefined; me.reading = true; }
  const titled = (r, g) => { const s = r.how === 'end' && !me.src && ((g.story || {}).list || []).find(x => x.id === r.id && x.end && !x.drop); return s ? $('b', {}, `${titleOf(s)}. `) : null; };   // a story has its title once it is over
  function rowEl(r, g, notes) {
    if (r.k === 'story') return $('div', { class: `jnote slstory${r.how === 'end' ? ' jend' : ''}${r.i === me.on ? ' on' : ''}`, 'data-i': r.i, 'data-how': r.how }, $('p', {}, r.how === 'level' ? gi('star', 18) : null, titled(r, g), r.t), r.from || r.at ? $('small', {}, [r.from && cap(r.from), r.at].filter(Boolean).join(' · ')) : null);
    if (r.k === 'walk') return $('div', { class: 'slwalk', 'data-i': r.i }, `${keyName(g, r.w.key)} ${r.w.dash ? 'dashes' : 'walks'} ${(r.w.path.length - 1) * 5} ft`);
    const e = r.e, on = r.i === me.on, note = notes[e.id], line = lineEl($, g, e, { cls: e.gone ? 'gone' : '', tag: 'div' }), base = { class: 'tlone' + (on ? ' on' : ''), 'data-full': e.id, 'data-i': r.i };
    if (!e.x && !note) return $('div', base, line);
    return $('details', { ...base, ...(on || me.depth > 3 ? { open: '' } : {}) }, $('summary', {}, line), e.x ? $('div', { class: 'tldice' }, e.x) : null, note ? $('div', { class: 'tlyou' }, $('b', {}, 'Only you: '), note) : null);
  }
  /* MD-279: the shortest account is the party's diary. It is made once for the rows that were read. */
  function diary() {
    if (me.told && me.told.of === me.rows) return me.told.blocks; let kinds = new Set(); try { kinds = new Set(host().monsterPool().map(m => m.name)); } catch {}
    me.told = { of: me.rows, blocks: diaryOf(me.rows, { known: n => !kinds.size || kinds.has(n) }) }; return me.told.blocks;
  }
  function itemEl(x, prev, g, notes) {
    if (me.depth === 1) return [blockEl($, x, { open: me.open, titled: c => c.end ? titled({ how: 'end', id: c.id }, g) : null })];
    if (x.t === 'place') return [$('h3', { class: 'slplace', 'data-i': x.row.i }, x.row.name || 'Somewhere', x.row.c === undefined && !x.again ? null : $('small', {}, [x.again ? 'again' : '', x.row.c === undefined ? '' : momentOf(x.row.c)].filter(Boolean).join(', ')))];
    if (x.t === 'fight') {
      const w = fightWords(x.fight, k => keyName(g, k)), head = [gi('sword', 18), $('span', {}, $('b', {}, w.head), $('small', {}, w.tail))]; if (!x.closed) return [$('div', { class: 'slfight', 'data-i': x.fight.i, 'data-fight': x.fight.f }, ...head)];
      const inside = $('div', {}), fill = () => { if (!inside.childNodes.length) inside.append(...x.rows.map(r => rowEl(r, g, notes))); }, was = me.open.has(x.fight.f); if (was) fill();
      return [$('details', { class: 'slfold', 'data-i': x.fight.i, 'data-fight': x.fight.f, ...(was ? { open: '' } : {}), ontoggle: ev => { if (ev.target.open) { fill(); me.open.add(x.fight.f); } else me.open.delete(x.fight.f); } }, $('summary', { class: 'slfight' }, ...head), inside)];
    }
    const r = x.row, p = prev && prev.t === 'row' ? prev.row : null;
    return [r.r && me.depth > 2 && !(p && p.f === r.f && p.r === r.r) ? $('div', { class: 'rd' }, `Round ${r.r}`) : null, rowEl(r, g, notes)];
  }
  function draw() {
    const v = t.view(), g = game(), notes = !me.src && v.me === (g.dm || v.host) ? dmNotes(t) : {}, { items, out: n } = me.depth === 1 ? { items: diary(), out: 0 } : tellAll(me.rows, me.depth, me.want), first = x => x.i ?? (x.row || x.fight).i;
    me.node.classList.toggle('scroll', me.depth === 1); if (me.depth === 1) letters();
    for (const b of depths.children) b.setAttribute('aria-pressed', String(b.dataset.depth === DEPTHS[me.depth - 1][0]));
    // a long game is drawn a page at a time, around the row that was asked for, else at its end
    const mark = me.near !== undefined ? items.findLastIndex(x => first(x) <= me.near) : -1; if (mark >= 0) { me.from = Math.max(0, mark - PAGE / 2); me.to = Math.min(items.length, mark + PAGE); } else if (!me.to) { me.to = items.length; me.from = Math.max(0, me.to - PAGE); }
    me.count1 = items.length; me.to = Math.min(me.to, items.length); me.from = Math.min(me.from, me.to); me.last = me.to ? first(items[me.to - 1]) : undefined;
    const page = (label, attr, run) => $('button', { type: 'button', class: 'slpage', [attr]: '', onclick: () => keep(() => { const k = me.near; me.near = undefined; run(); draw(); me.near = k; }) }, label);
    list.replaceChildren(...[me.from ? page(`Earlier (${me.from})`, 'data-earlier', () => { me.from = Math.max(0, me.from - PAGE); }) : null, ...items.slice(me.from, me.to).flatMap((x, i) => itemEl(x, items[me.from + i - 1], g, notes)), me.to < items.length ? page(`Later (${items.length - me.to})`, 'data-later', () => { me.to = Math.min(items.length, me.to + PAGE); }) : null].filter(Boolean));
    if (!items.length) list.append($('p', { class: 'muted' }, me.want ? 'Nothing of that kind so far.' : 'Nothing has happened yet.'));
    const open = !me.src && me.to === items.length && ['', 'story'].includes(me.want) && openLine(g); if (open) list.append($('p', { class: 'muted', 'data-storyopenline': '' }, open));
    out.hidden = !n; out.textContent = `${n} other ${n === 1 ? 'line is' : 'lines are'} left out.`; me.flag = null; ribbon(); later();
  }
  async function load(end) {
    stop(); const r = me.src || await account(); if (at !== me) return; me.rows = r.rows; me.stored = r.stored; me.top = r.rows.length ? r.rows.at(-1).i : -1;
    const names = new Map(); for (const x of r.rows) if (x.who) for (const [cid, [n]] of Object.entries(x.who)) names.set('c:' + cid, n); nameKeys(names);
    want.replaceChildren(...FILTERS.map(([v, l]) => $('option', { value: v }, l)), ...(names.size ? [$('optgroup', { label: 'One of the heroes' }, ...[...names].map(([k, n]) => $('option', { value: k }, n)))] : [])); want.value = me.want;
    lossy.hidden = r.stored; const here = id && !end ? rowFor(r.rows, id) : null; if (here) { me.on = here.i; const d = depthFor(r.rows, id); if (d > 1 || me.depth > 1) me.depth = Math.max(me.depth, depthNow(), d); me.near = here.i; }
    const m = me.src || id || end ? null : bookmark(room); me.reading = !here && !end; if (m) me.near = m.i; else if (end) me.to = 0; else if (!here) { me.from = 0; me.to = PAGE; } draw(); me.near = undefined; me.count();
    showMap(); const b = body(); if (b && me.heard !== b) { me.heard = b; b.addEventListener('scroll', later, { passive: true }); } if (end) me.pick = me.hold = undefined; if (here) { me.pick = here.i; if (me.depth === 1) me.hold = here.i; }
    const on = list.querySelector('.tlone.on, .slstory.on') || (here && (me.depth === 1 || id[0] === '#') ? lines().filter(x => Number(x.dataset.i) <= me.on).at(-1) : null); if (on && !end) for (let k = 0; k < 2; k++) bring(on, on.matches('.slplace, .dyday, .dyp') ? 'start' : 'center');   // twice: the bar sticks only once it is scrolled
     else if (b && end) b.scrollTop = b.scrollHeight; else if (b && m) { const n = lines().filter(x => Number(x.dataset.i) <= m.i).at(-1); if (n) for (let k = 0; k < 2; k++) bring(n, 'center'); } else if (b) b.scrollTop = 0; if (here) me.still = b.scrollTop; look();
  }
  const lossy = $('p', { class: 'muted', hidden: '' }, 'This device cannot keep the story: it lasts until the page is closed.');
  /* A story as a file: this one out, another one in. What is read from a file is only shown, never put with this game's own. */
  const told = $('p', { class: 'muted', role: 'status', hidden: '' }), tell = x => { told.textContent = x; told.hidden = !x; }, pick = $('input', { type: 'file', accept: '.json,application/json', hidden: '', 'aria-label': 'A story file', onchange: async () => { const f = pick.files[0]; pick.value = ''; if (!f) return; const r = f.size > BIGGEST ? { error: 'That file is too big for a story.' } : fromStory(await f.text()); if (r.error) return tell(r.error); show({ rows: r.rows, stored: true, g: { cards: {}, world: r.world }, at: r.at }); } });
  const show = src => { tell(''); me.src = src; me.want = ''; me.near = me.hold = me.pick = undefined; me.open.clear(); reading.hidden = !src; outBtn.hidden = !!src; markMenu(false); markBtn.hidden = !!src; load(false); };
  const outBtn = $('button', { type: 'button', 'data-storysave': '', onclick: async () => { const { rows } = await account(), w = t.view().game.world, a = document.createElement('a'), url = URL.createObjectURL(new Blob([toStory({ rows, world: w })], { type: 'application/json' })); a.href = url; a.download = `mostly-doomed-story-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); tell('Saved. The names of the characters are in it; nothing the players did not see is.'); } }, 'Save as a file');
  const reading = $('div', { class: 'slread', hidden: '', 'data-storyread': '' }, $('span', {}, 'You are reading a story from a file.'), $('button', { type: 'button', onclick: () => show(null) }, 'Back to this game'));
  const files = $('div', {}, $('div', { class: 'slfile' }, outBtn, $('button', { type: 'button', 'data-storyopen': '', onclick: () => pick.click() }, 'Read one from a file'), pick), told);
  const bar = $('div', { class: 'slbar' }, depths, $('div', { class: 'slrow' }, logBtn, want, more, mapBtn, markBtn), marks, reading);
  me.node = $('div', { class: 'slbox' }, pane.box, bar, lossy, out, list, files);
  me.count = () => { const n = me.src || me.top < 0 ? 0 : newestRow() - me.top; const say = n > 0 ? 'New ↓' : 'Latest ↓'; more.classList.toggle('fresh', n > 0); if (more.textContent !== say) more.textContent = say; };
  at = me; load(false); return me;
}
export const STORYLINE_CSS = MOMENT_CSS + SCROLL_CSS + `
#tabledrawer .slbar{position:sticky;top:-2px;z-index:2;background:var(--gt-card);padding:4px 0 6px;border-bottom:1px solid var(--gt-line)}#tabledrawer .sldepth{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
#tabledrawer .home .sldepth button{min-height:44px;padding:0 2px;font-size:15px;border-radius:10px}#tabledrawer .home .sldepth [aria-pressed=true]{border-color:#ffd166;color:#ffd166}
#tabledrawer .slrow{display:flex;gap:6px;margin-top:6px}#tabledrawer .slrow select{flex:1;min-width:0;min-height:44px;font-size:16px}#tabledrawer .home .slrow .tlmore{min-height:44px}#tabledrawer .home .slrow .tlmore{padding:0 8px;min-width:78px;font-size:15px}#tabledrawer .home .slrow .tlmore:not(.fresh){background:none;color:inherit}
#tabledrawer .home .slrow .slflag{flex:none;width:44px;min-height:44px;padding:0;color:#ff7a66}#tabledrawer .home .slrow .slflag[hidden]{display:none}#tabledrawer .home .slrow .slflag svg{display:block;margin:auto}#tabledrawer .slmarks:not([hidden]){display:flex;flex-wrap:wrap;gap:6px;padding-top:6px}#tabledrawer .slmarks p{flex:1 0 100%;margin:0}#tabledrawer .home .slmarks button{min-height:44px;font-size:15px}
#tabledrawer .slbox .tlfull>.slmark{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 24'%3E%3Cpath d='M0 0h12v24l-6-6-6 6z' fill='%23ff5a45'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 2px top;background-size:12px 24px;padding-right:20px}
#tabledrawer .slplace{margin:20px 0 6px;font-size:18px;line-height:1.25;color:#ffd166}#tabledrawer .slplace small{display:block;font-size:14px;font-weight:400;color:var(--gt-mut)}
#tabledrawer .slfight{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 0;color:#ff9f8f}#tabledrawer .slfight>span{min-width:0}#tabledrawer .slfight b{color:var(--gt-fg)}#tabledrawer .slfight small{display:block;font-size:14px;color:var(--gt-mut)}
#tabledrawer summary.slfight{cursor:pointer;list-style:none}#tabledrawer summary.slfight::-webkit-details-marker{display:none}#tabledrawer summary.slfight::after{content:'▸';margin-left:auto;padding:0 8px;color:var(--gt-mut)}#tabledrawer details[open]>summary.slfight::after{content:'▾'}#tabledrawer .slfold>div{border-left:2px solid #4a5262;margin-left:9px;padding-left:4px}
#tabledrawer details.tlone>summary{cursor:pointer;list-style:none;min-height:36px;display:flex;align-items:center}#tabledrawer details.tlone>summary::-webkit-details-marker{display:none}#tabledrawer details.tlone:not([open]) .ev .tx::after{content:' …';color:var(--gt-mut)}
#tabledrawer .slwalk{margin-left:38px;font-size:14px;color:var(--gt-mut)}#tabledrawer .slstory{margin:8px 0}#tabledrawer .slstory.on{background:#ffd16618}#tabledrawer .slstory .gi{vertical-align:-3px;margin-right:4px;color:#ffd166}#tabledrawer .home .slpage{display:block;width:100%;min-height:44px;margin:6px 0}
#tabledrawer .home :not(:has(>.hworld))>.hbook{right:8px!important}#tabledrawer .home .hbook{position:absolute;right:58px;bottom:8px;width:44px;height:44px;padding:0;border-radius:50%;background:#1d2026e6;z-index:1}
`;
