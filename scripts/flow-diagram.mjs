// PD-347: draws src/table/flow.js as one self-contained HTML page with inline SVG. Usage: node scripts/flow-diagram.mjs [out.html]
import { STAGES, STEPS } from '../src/table/flow.js';
import { writeFileSync } from 'node:fs';

const W = 214, H = 64, GX = 64, GY = 18, PAD = 24, TOP = 70;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const label = id => id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
const wrap = (s, n, lines) => { const w = s.split(' '), out = ['']; for (const x of w) { if ((out[out.length - 1] + ' ' + x).trim().length > n && out.length < lines) out.push(x); else out[out.length - 1] = (out[out.length - 1] + ' ' + x).trim(); }
  if (out.join(' ').length < s.length) out[out.length - 1] = out[out.length - 1].replace(/.{0,2}$/, '…'); return out; };
const ACTOR = { dm: 'DM', player: 'Player', any: 'Anyone', system: 'System' };

const pos = {};
STAGES.forEach((st, c) => {
  const main = STEPS.filter(s => s.stage === st.id && !s.any_time), any = STEPS.filter(s => s.stage === st.id && s.any_time);
  main.forEach((s, r) => { pos[s.id] = { c, x: PAD + c * (W + GX), y: TOP + r * (H + GY), r }; });
  any.forEach((s, r) => { pos[s.id] = { c, x: PAD + c * (W + GX), y: TOP + (main.length + 0.6 + r) * (H + GY), r: main.length + r, any: true }; });
});
const maxY = Math.max(...Object.values(pos).map(p => p.y)) + H;
const totalW = PAD * 2 + STAGES.length * W + (STAGES.length - 1) * GX, totalH = maxY + 110;

let edges = '', back = 0;
for (const s of STEPS) for (const t of s.then) {
  const a = pos[s.id], b = pos[t]; if (!a || !b) continue;
  let d, cls = 'edge';
  if (a.c < b.c) { const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2; d = `M${x1},${y1} C${x1 + GX * 0.7},${y1} ${x2 - GX * 0.7},${y2} ${x2},${y2}`; }
  else if (a.c === b.c) {
    if (b.r === a.r + 1) d = `M${a.x + W / 2},${a.y + H} L${b.x + W / 2},${b.y}`;
    else if (b.r > a.r) { const x = a.x + W, o = 22 + (b.r - a.r) * 3; d = `M${x},${a.y + H / 2} C${x + o},${a.y + H / 2} ${x + o},${b.y + H / 2} ${x},${b.y + H / 2}`; }
    else { const x = a.x, o = 22 + (a.r - b.r) * 3; d = `M${x},${a.y + H / 2} C${x - o},${a.y + H / 2} ${x - o},${b.y + H / 2} ${x},${b.y + H / 2}`; cls += ' back'; }
  } else {   // backwards across columns: out of the right edge, down the gutter, along the bottom lane, up the target's left gutter, in
    const k = back++, by = maxY + 30 + (k % 4) * 14, gx1 = a.x + W + 12 + (k % 3) * 5, gx2 = b.x - 12 - (k % 3) * 5, y1 = a.y + H / 2, y2 = b.y + H / 2;
    d = `M${a.x + W},${y1} L${gx1},${y1} L${gx1},${by} L${gx2},${by} L${gx2},${y2} L${b.x},${y2}`; cls += ' back';
  }
  edges += `<path class="${cls}" d="${d}" marker-end="url(#ar)"/>`;
}

let boxes = '', heads = '';
STAGES.forEach((st, c) => {
  const x = PAD + c * (W + GX);
  heads += `<text class="stage" x="${x}" y="30">${c + 1}. ${esc(st.title)}</text><text class="who" x="${x}" y="48">${esc(st.who === 'dm' ? 'DM' : 'everyone')}</text>`;
});
const anyY = Math.min(...STEPS.filter(s => s.any_time).map(s => pos[s.id].y));
heads += `<line class="sep" x1="${PAD}" x2="${totalW - PAD}" y1="${anyY - 12}" y2="${anyY - 12}"/><text class="who" x="${PAD}" y="${anyY - 18}">any time (no arrows)</text>`;
for (const s of STEPS) {
  const p = pos[s.id], d = wrap(s.does, 30, 2);
  boxes += `<g class="node ${s.status} actor-${s.actor}"><title>${esc(s.id)}: ${esc(s.does)}${s.ops.length ? ' [' + s.ops.join(', ') + ']' : ''}${s.note ? ' — ' + esc(s.note) : ''}</title>
<rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="8"/>
<text class="t" x="${p.x + 10}" y="${p.y + 19}">${esc(label(s.id))}</text>
<text class="a" x="${p.x + W - 10}" y="${p.y + 19}" text-anchor="end">${ACTOR[s.actor]}</text>
<text class="d" x="${p.x + 10}" y="${p.y + 36}">${esc(d[0])}</text>${d[1] ? `<text class="d" x="${p.x + 10}" y="${p.y + 49}">${esc(d[1])}</text>` : ''}</g>`;
}

// phone-sized overview: stages only
const ov = STAGES.map((st, i) => { const x = 8 + i * 112; return `<g><path class="chev" d="M${x},8 h96 l12,26 l-12,26 h-96 l12,-26 z"/><text class="ct" x="${x + 54}" y="30" text-anchor="middle">${esc(st.title.split(' ')[0])}</text><text class="cs" x="${x + 54}" y="46" text-anchor="middle">${esc(st.title.split(' ').slice(1).join(' ') || (st.who === 'dm' ? 'DM' : 'all'))}</text></g>`; }).join('');

const count = k => STEPS.filter(s => s.status === k).length;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Encounter flow graph</title>
<meta name="claude:search" content="A diagram of every step in a tabletop role-playing encounter, from arriving at the table to combat and aftermath, drawn as seven stage columns with arrows between steps. Boxes are coloured by whether the app builds each step, and tagged by who acts. Scroll sideways on a phone. Also called a flow chart or action sequence graph.">
<style>
:root{--fg:#1c1b1a;--bg:#fbfaf7;--mut:#6d6a63;--line:#8a867c;--card:#fff;--dm:#2f5fb3;--pl:#2b8a5e;--sy:#8a867c;--warn:#b7791f;--bad:#c0392b}
@media(prefers-color-scheme:dark){:root{--fg:#ece9e2;--bg:#171614;--mut:#a09b90;--line:#7d786c;--card:#222019;--dm:#7aa7ee;--pl:#5cc593;--sy:#a09b90;--warn:#e0a84a;--bad:#ef7a6c}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:20px 16px 48px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 8px}p{margin:6px 0;color:var(--mut)}
figure{margin:12px 0}figcaption{color:var(--mut);font-size:13px;margin-top:6px}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--card);padding:6px}
svg{display:block;color:var(--fg)}
.stage{font:600 15px system-ui;fill:var(--fg)}.who{font:12px system-ui;fill:var(--mut)}
.sep{stroke:var(--line);stroke-dasharray:3 5}
.node rect{fill:var(--card);stroke:var(--line);stroke-width:1.4}
.node .t{font:600 12.5px system-ui;fill:var(--fg)}.node .d{font:11px system-ui;fill:var(--mut)}.node .a{font:600 10px system-ui;fill:var(--sy)}
.actor-dm .a{fill:var(--dm)}.actor-player .a{fill:var(--pl)}
.actor-dm rect{stroke:var(--dm)}.actor-player rect{stroke:var(--pl)}
.actor-system rect{stroke:var(--sy);stroke-dasharray:1 0}
.partial rect{stroke-dasharray:6 3;fill:color-mix(in srgb,var(--warn) 14%,var(--card));stroke:var(--warn)}
.manual rect{stroke-dasharray:2 3;fill:color-mix(in srgb,var(--sy) 14%,var(--card))}
.missing rect{stroke-dasharray:6 3;stroke:var(--bad);fill:color-mix(in srgb,var(--bad) 12%,var(--card))}
.missing .t{fill:var(--bad)}
.edge{fill:none;stroke:var(--line);stroke-width:1.3}.edge.back{stroke-dasharray:5 4}
#ar path{fill:var(--line)}
.chev{fill:var(--card);stroke:var(--line);stroke-width:1.3}.ct{font:600 12px system-ui;fill:var(--fg)}.cs{font:11px system-ui;fill:var(--mut)}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;color:var(--mut);margin:10px 0}
.legend i{display:inline-block;width:22px;height:12px;border:1.5px solid var(--line);border-radius:4px;vertical-align:-2px;margin-right:6px}
ul{margin:6px 0;padding-left:20px;color:var(--mut)}li{margin:3px 0}b{color:var(--fg)}
</style></head><body><main>
<h1>The encounter as an action sequence graph</h1>
<p>${STEPS.length} steps in ${STAGES.length} stages, drawn from <code>src/table/flow.js</code> (regenerate with <code>node scripts/flow-diagram.mjs</code>). ${count('built')} built, ${count('partial')} partial, ${count('manual')} manual, ${count('missing')} missing.</p>

<figure><svg viewBox="0 0 ${8 + STAGES.length * 112 + 8} 68" width="100%" role="img" aria-label="The seven stages of an encounter in order: arrive, assemble party, set the scene, explore, initiative, combat, aftermath" style="max-width:820px">${ov}</svg>
<figcaption>The seven stages in order. Explore returns here from the fight report; combat loops turn by turn until every foe is down or fled.</figcaption></figure>

<div class="legend"><span><i style="border-color:var(--dm)"></i>DM acts</span><span><i style="border-color:var(--pl)"></i>Player acts (a bot plays a flagged seat)</span><span><i></i>Anyone / the system</span><span><i style="border-style:dashed;border-color:var(--warn)"></i>Partial</span><span><i style="border-style:dotted"></i>Manual (on the sheet)</span><span><i style="border-style:dashed;border-color:var(--bad)"></i>Missing</span><span>Dashed arrow = loops back</span></div>

<figure><div class="scroll"><svg viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="Every step of an encounter by stage, with arrows for what can follow what">
<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z"/></marker></defs>
${heads}${edges}${boxes}</svg></div>
<figcaption>Scroll sideways. Each box is one step: who may take it, and what it does. Hover (or long-press) a box for the table ops that record it. Arrows read "can be followed by".</figcaption></figure>

<h2>What the graph shows about the game</h2>
<ul>
<li><b>Missing:</b> ${STEPS.filter(s => s.status === 'missing').map(s => esc(label(s.id))).join(', ')}.</li>
<li><b>Partial:</b> ${STEPS.filter(s => s.status === 'partial').map(s => esc(label(s.id)) + ' (' + esc(s.note) + ')').join('; ')}.</li>
<li><b>Manual:</b> ${STEPS.filter(s => s.status === 'manual').map(s => esc(label(s.id)) + ' (' + esc(s.note) + ')').join('; ')}.</li>
<li><b>Two system triggers drive the table</b> without anyone pressing anything: a monster comes into view (Explore → Initiative), and the last foe goes down (Combat → Aftermath).</li>
<li><b>The DM does most of the setup, players do most of the turn.</b> Of ${STEPS.length} steps, ${STEPS.filter(s => s.actor === 'dm').length} are the DM's, ${STEPS.filter(s => s.actor === 'player').length} are a player's, ${STEPS.filter(s => s.actor === 'any').length} are anyone's, ${STEPS.filter(s => s.actor === 'system').length} are the system's.</li>
</ul>
</main></body></html>`;
writeFileSync(process.argv[2] || 'docs/design/encounter-flow.html', html);
console.log('wrote', process.argv[2] || 'docs/design/encounter-flow.html', Math.round(html.length / 1024) + ' KB');
