/* PD-463: questions in one place (docs/design/table-panel-mobile.md, sections 1, 4 and 8). One at a time in the actions area, in one form: amber, "!", a line or two, the answers.
   Those that stop play come first, oldest first; the rest carry "Later", which puts them on the menu button. A view: the cards, their buttons and who may answer are the renderers'.
   A card says about itself: data-qk (its name), data-nonstop (play does not wait), data-status (waiting for somebody else), data-split (one question for each row), data-after (only something to look at or close: behind the others), and `qFull` (what its sheet shows). */
let seq = 0;
const seen = new Map();      // key -> when it first came: oldest first
const put = new Set();       // what this person said Later to, on this device
export const putOff = key => put.add(key);

const keyOf = n => { const d = n.dataset; return d.qk || (d.allow && 'allow:' + d.allow) || (d.asking && 'asking:' + d.asking) || (d.result && 'res:' + d.result) || (d.burst && 'burst:' + d.burst) || (d.key && 'key:' + d.key) || (d.ready && 'ready:' + d.ready) || n.textContent.slice(0, 80); };
const ROWS = ':scope > .prow, :scope > .tryrow';
/** A card with a row for each question becomes one card for each row, under the same heading and hooks. */
function split(card) {
  const rows = card.dataset.split === undefined ? [] : [...card.querySelectorAll(ROWS)];
  if (!rows.length) return [card];
  const head = [...card.children].filter(n => !rows.includes(n));
  const shell = (row, from) => { const c = card.cloneNode(false); c.append(...head.map(n => n.cloneNode(true)), from); for (const k of ['qk', 'nonstop', 'status']) if (row.dataset[k] !== undefined) c.dataset[k] = row.dataset[k]; return c; };
  return rows.map(row => { const c = shell(row, row); if (row.qFull) c.qFull = shell(row, row.qFull); return c; });
}
/** `nodes` in the order the table made them; `first` = the key whose countdown runs, which must be in view. Returns {queue: questions to show, notes: what asks nothing, later: what was put off}. */
export function sortQuestions(nodes, first = '') {
  const queue = [], notes = [], later = [], live = new Set();
  for (const node of nodes.filter(Boolean).flatMap(split)) {
    if (!node.querySelector || (!node.querySelector('button, input, select') && !(node.dataset && node.dataset.overkind))) { notes.push(node); continue; }
    const key = keyOf(node); live.add(key); if (!seen.has(key)) seen.set(key, ++seq);
    const stop = node.dataset.nonstop === undefined && node.dataset.status === undefined, status = node.dataset.status !== undefined;
    const q = { key, node, full: node.qFull || null, stop, status, rank: key === first ? 0 : stop ? 1 : status ? 2 : node.dataset.after === undefined ? 3 : 4, at: seen.get(key), text: textOf(node) };
    (!stop && !status && put.has(key) ? later : queue).push(q);
  }
  for (const k of seen.keys()) if (!live.has(k)) seen.delete(k);
  queue.sort((a, b) => a.rank - b.rank || a.at - b.at);
  return { queue, notes, later };
}
const lineOf = n => n.querySelector('.qline') || n.querySelector('h2 ~ .prow .nm, h2 ~ .tryrow .nm') || n.querySelector('.nm, span, h2, p') || n;
const textOf = n => [...lineOf(n).childNodes].map(c => c.textContent).join(' ').replace(/\s+/g, ' ').trim().slice(0, 90);

/** The first question in its one form. `more` = how many wait behind it. */
export function questionBox($, q, more, redraw) {
  const node = q.node, line = node.querySelector('.qline') || node.querySelector('h2') || lineOf(node), buttons = node.querySelectorAll('button').length;
  line.classList.add('qtext'); if (more) line.append($('span', { class: 'qmore' }, ` (${more} more)`));
  const box = $('div', { class: 'q', 'data-question': q.key, ...(q.stop ? { 'data-stops': '' } : {}) }, $('span', { class: 'aflag', 'aria-hidden': 'true' }, '!'), node);
  if (!q.stop && !q.status) {   // play does not wait, so there is always Later
    const b = $('button', { type: 'button', class: 'qlater', title: 'It waits in the menu', onclick: () => { putOff(q.key); redraw(); } }, 'Later');
    const rows = node.matches('.row, .prow, .askrow') ? [node] : [...node.querySelectorAll('.row, .prow')], row = rows.at(-1);
    if (buttons < 3 && row) row.append(b); else { b.classList.add('corner'); box.append(b); }
  }
  return box;
}

export const QUESTION_CSS = `
#tabledrawer .q{position:relative;margin:1px 0 3px;font-size:15px;line-height:18px}
#tabledrawer .q>.aflag{position:absolute;left:0;top:2px}
#tabledrawer .q .qtext{display:block;padding-left:36px;min-height:30px;margin:0;font-size:15px;line-height:18px;box-sizing:border-box}
#tabledrawer .q h2.qtext{padding-top:6px}#tabledrawer .q .qmore{font-weight:400;color:#e8dcb8}
#tabledrawer .q .card{margin:0;padding:0;border:0;background:none;box-shadow:none}
#tabledrawer .q .card p,#tabledrawer .q .st,#tabledrawer .q small{margin:1px 0;font-size:14px;line-height:17px}#tabledrawer .q .muted,#tabledrawer .q .st{color:#e3d9bd}
#tabledrawer .q .prow{border:0;padding:2px 0;flex-wrap:wrap;gap:6px}#tabledrawer .q .prow>.nm{flex:1 1 100%}
#tabledrawer .q .askrow,#tabledrawer .ascroll .q .row,#tabledrawer .q .tryrow{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 0}
#tabledrawer .q .tryrow>.nm,#tabledrawer .q .tryrow>.row,#tabledrawer .q .prow>.row{flex:1 1 100%}
#tabledrawer .home .q button{flex:1 1 0;min-width:64px;min-height:44px;margin:0;font-size:16px;border-radius:10px;padding:0 6px;line-height:1.15}#tabledrawer .home .q button small{display:block;font-size:13px}
#tabledrawer .home .q button.qlater{color:inherit}#tabledrawer .home .q button.qlater.corner{position:absolute;right:0;top:0;min-height:40px;min-width:56px}#tabledrawer .q:has(>.qlater.corner) .qtext{padding-right:64px}
#tabledrawer .q .rest-rows .prow,#tabledrawer .q [data-rest-row]{display:inline-flex;gap:4px;padding:0 8px 0 0}#tabledrawer .q [data-rest-row]>.nm{flex:0 0 auto}
#tabledrawer .htop .hico{position:relative}#tabledrawer .qbadge{position:absolute;right:-3px;top:-4px;min-width:19px;height:19px;border-radius:10px;background:#ffd166;color:#1a1405;font:700 13px/19px system-ui;font-style:normal}
#tabledrawer .home .qwaiting{width:100%;min-height:48px;margin-bottom:6px;text-align:left;padding:4px 10px;border-radius:10px;border:1px solid #c8963c;background:#4a390f;color:inherit}#tabledrawer .qwaiting small{display:block;font-size:14px}
#tabledrawer .q .asked,#tabledrawer .q .card:has(.qline)>h2,#tabledrawer .q .card:has(.qline)>.between{display:none}#tabledrawer .q [data-vote-q]{margin:0!important}
#tabledrawer .why{display:grid;grid-template-columns:1fr 1fr;gap:6px}#tabledrawer .why button{min-height:48px}`;
