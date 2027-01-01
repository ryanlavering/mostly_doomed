/* MD-279: the diary (diary.js) as a scroll: parchment, names in an ink wash, clues under a seal, fights to open. Draws one block of it; the page around it is storyline.js. */
let asked = false;
/** The letters are fetched the first time the scroll is opened. */
export function letters() { if (asked || typeof document === 'undefined') return; asked = true; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../vendor/fonts/scroll.css', import.meta.url).href; document.head.append(l); }

const line = (d, w = 2.2) => `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SWORDS = line('<path d="M4 4l12 12M20 4L8 16M13 19l6-6M5 13l6 6M17 17l3 3M7 17l-3 3"/>', 2);
const SUM = { place: line('<path d="M12 21S5 14 5 9a7 7 0 0114 0c0 5-7 12-7 12z"/><circle cx="12" cy="9" r="2.3"/>'), fight: SWORDS, clue: line('<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>'), level: line('<path d="M12 3l2.8 6 6.2.7-4.6 4.3 1.3 6.5-5.7-3.3-5.7 3.3 1.3-6.5L3 9.7 9.2 9z"/>'), dead: line('<path d="M12 3a8 8 0 00-5 14v4h10v-4a8 8 0 00-5-14z"/><path d="M9 11h.01M15 11h.01"/>') };
const SEAL = '<svg aria-hidden="true" width="42" height="42" viewBox="0 0 42 42"><path d="M21 2c5 0 7 3 11 5s7 6 7 12-2 8-5 12-8 9-14 8-10-4-14-8-4-8-3-14 4-9 8-11 5-4 10-4z" fill="#a3241a"/><circle cx="21" cy="21" r="12" fill="none" stroke="#6f130c" stroke-width="2"/><path d="M15 16h12M15 21h12M15 26h7" stroke="#f3cfae" stroke-width="2" stroke-linecap="round"/></svg>';
const RULE = '<svg aria-hidden="true" width="150" height="12" viewBox="0 0 150 12"><path d="M4 6h54M92 6h54M66 6l9-5 9 5-9 5z" stroke="#a67c3d" stroke-width="1.5" fill="none"/></svg>';
const HEAD = { won: 'Won', fled: 'Fled', lost: 'Lost', on: 'Still fighting' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/** `open`: the fights that are open (by number), kept over a new drawing. `titled(clue)`: the title of a story that is over, if it may be told. */
export function blockEl($, b, { open, titled }) {
  const svg = (html, cls) => { const s = $('span', { class: cls }); s.innerHTML = html; return s; }, parts = p => p.map(x => typeof x === 'string' ? x : $('b', { class: `dy-${x[0]}` }, x[1]));
  const clue = c => $('div', {}, $('p', {}, titled(c), c.text), c.from || c.at ? $('small', {}, cap([c.from && `from ${c.from}`, c.at].filter(Boolean).join(', '))) : null);
  if (b.t === 'day') return $('div', { class: 'dyday', 'data-i': b.i }, $('h3', {}, b.title), b.sub ? $('small', {}, b.sub) : null, svg(RULE, 'dyrule'), b.sum.length ? $('p', { class: 'dysum' }, ...b.sum.map(([k, w]) => { const s = svg(SUM[k], `is-${k}`); s.append(w); return s; })) : null);
  if (b.t === 'p') return $('p', { class: `dyp${b.first ? ' first' : ''}`, 'data-i': b.i }, ...b.s.flatMap((s, n) => [n ? ' ' : null, $('span', { 'data-i': s.i }, ...parts(s.p))]).filter(Boolean));
  if (b.t === 'clue') return $('div', { class: `dyclue${b.end ? ' end' : ''}`, 'data-i': b.i, 'data-how': b.end ? 'end' : 'note' }, svg(SEAL, 'dyseal'), clue(b));
  if (b.t === 'known') return $('details', { class: 'dyknown', 'data-i': b.i }, $('summary', {}, $('span', {}, `What was known before: ${b.list.length} pieces of a story.`), $('u', {})), $('div', { class: 'dyin' }, ...b.list.map(clue)));
  if (b.t === 'death') return $('div', { class: 'dydeath', 'data-i': b.i }, $('b', {}, b.name), b.is ? $('span', {}, b.is) : null, $('small', {}, b.when));
  const inside = $('div', { class: 'dyin' }), fill = () => { if (!inside.childNodes.length) inside.append(...b.rounds.map(r => $('p', {}, $('b', {}, `Round ${r.r}. `), ...r.s.flatMap(s => [$('span', { 'data-i': s.i }, ...parts(s.p)), ' '])))); }, f = b.fight.f, was = open.has(f); if (was) fill();
  return $('details', { class: 'dyfight', 'data-i': b.i, 'data-fight': f, 'data-how': b.how, ...(was ? { open: '' } : {}), ontoggle: ev => { if (ev.target.open) { fill(); open.add(f); } else open.delete(f); } }, $('summary', {}, svg(SWORDS, 'dyswords'), $('span', {}, $('b', {}, HEAD[b.how]), ' ', b.tail), $('u', {})), inside);
}

const wash = c => `linear-gradient(transparent 58%,${c} 58%,${c} 94%,transparent 94%)`, S = '#tabledrawer .slbox.scroll .tlfull';
export const SCROLL_CSS = `
#tabledrawer .slbox.scroll .sldepth,#tabledrawer .slbox.scroll .slrow select,#tabledrawer .slbox:not(.scroll) .slrow [data-storylog]{display:none}#tabledrawer .slbox.scroll .slrow{margin-top:0}#tabledrawer .home .slbox.scroll .slrow>button:not(.slflag){flex:1;min-width:0}#tabledrawer .home .slrow [data-storylog]{min-height:44px;font-size:15px}
${S}{position:relative;max-width:620px;margin:20px auto 34px;padding:34px 22px 38px;background:#f0dfb6;color:#35240f;font:400 18px/1.5 Alegreya,Georgia,serif;box-shadow:inset 14px 0 14px -14px #8d6a32,inset -14px 0 14px -14px #8d6a32;width:calc(100% - 20px);box-sizing:border-box;overflow-wrap:anywhere}
${S}::before,${S}::after{content:'';position:absolute;left:-10px;right:-10px;height:28px;border-radius:14px;background:linear-gradient(#f3e2b9,#c9a669 70%,#a07c43);box-shadow:0 0 0 1px #5d3514}${S}::before{top:-10px}${S}::after{bottom:-14px}
${S} .muted,${S} small{color:#6b5230;font-size:15px;font-style:italic}${S} small{display:block}
${S} .dyday{text-align:center;margin:34px 0 14px}${S}>.dyday:first-child{margin-top:4px}${S} .dyday h3{margin:0;font:400 25px/1.15 'Uncial Antiqua',Georgia,serif;color:#8a1f16}${S} .dyrule{display:block;line-height:0;margin:6px 0 8px}
${S} .dysum{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 16px;margin:0;font-size:16px;color:#4b3517}${S} .dysum span{display:inline-flex;align-items:center;gap:5px;text-align:left}${S} .dysum svg{flex:none}${S} .is-place svg{color:#285428}${S} .is-fight svg,${S} .is-dead svg{color:#931d13}${S} .is-clue svg,${S} .is-level svg{color:#8a5a00}
${S} .dyp{margin:0 0 14px}${S} .dyp.first{display:flow-root}${S} .dyp.first::first-letter{float:left;font:400 52px/44px 'Uncial Antiqua',Georgia,serif;color:#8a1f16;padding:4px 8px 0 0}
${S} :is(.dy-who,.dy-place,.dy-foe,.dy-find){-webkit-box-decoration-break:clone;box-decoration-break:clone}${S} .dy-who{color:#1f4a86;background:${wash('#c3cfd3')}}${S} .dy-place{color:#285428;font-variant:small-caps;font-size:1.06em;background:${wash('#cdd6a0')}}${S} .dy-foe{color:#931d13;font-style:italic;background:${wash('#efbf9d')}}${S} .dy-find{color:#6b4100;background:${wash('#f2cd6d')}}
${S} .dyclue{display:flex;gap:12px;align-items:center;margin:4px -10px 18px;padding:12px 10px;background:#f8ecca;border:solid #b08d55;border-width:1px 0}${S} .dyclue p{margin:0;font-size:19px;line-height:1.3;font-weight:700}${S} .dyclue>div{min-width:0}${S} .dyseal{flex:none;line-height:0}${S} .dyclue.end{background:#ecd39b;border-width:2px 0}
${S} details{margin:0 0 16px}${S} summary{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;list-style:none;font-size:16px;line-height:1.3}${S} summary::-webkit-details-marker{display:none}${S} summary>span:not(.dyswords){flex:1;min-width:0}${S} .dyswords,${S} .dyfight summary b{color:#931d13}${S} .dyswords{line-height:0}
${S} summary u{flex:none;font-size:15px;text-underline-offset:3px}${S} summary u::before{content:'Show'}${S} .dyfight summary u::before{content:'Show the fight'}${S} details[open]>summary u::before{content:'Close'}
${S} .dyin{padding:10px 12px 4px;background:#e6d0a1;border-radius:3px;font-size:16px;line-height:1.4}${S} .dyin p{margin:0 0 8px}${S} .dyin .dy-who,${S} .dyin .dy-foe{background:none}${S} .dyknown .dyin>div{margin-bottom:12px}${S} .dyknown .dyin p{margin:0}
${S} .dydeath{display:grid;gap:2px;justify-items:center;text-align:center;margin:18px 0 20px;padding:14px 12px;border:4px double #5d3514;background:#e9d5a6}${S} .dydeath b{font:400 21px/1.2 'Uncial Antiqua',Georgia,serif;color:#5b1510}
${S} .slhere{background:#e3c27a;border-radius:3px;-webkit-box-decoration-break:clone;box-decoration-break:clone}${S} .dyday.slhere,${S} .dyfight.slhere{background:none}
${S}>.slmark{background-image:none;padding-right:0;position:relative}${S}>.dyclue.slmark{padding-right:10px}${S}>.slmark::after{content:'';position:absolute;right:-20px;top:0;width:15px;height:46px;background:#c0271a;clip-path:polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)}${S}>.dyclue.slmark::after{right:-10px}
#tabledrawer .home .slbox.scroll .slpage{background:#e6d0a1;color:#35240f;border:1px solid #b08d55}
`;
