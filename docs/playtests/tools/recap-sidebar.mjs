// Renders the floating findings sidebar (todo / in progress / done, with the fix note) into a playtest recap page.
// Usage: node recap-sidebar.mjs <recap.html> <findings.json>   (rewrites the block between <!--FINDINGS--> and <!--/FINDINGS-->, and the CSS between /*FINDINGS-CSS*/ markers)
// Optional third argument: the session log (.md); its block between <!--FIXES--> and <!--/FIXES--> is rewritten with the same statuses.
// Workflow: when a fix lands, set its status/note in the JSON (and the card, and the log), rerun this, publish the page.
import fs from 'node:fs';
const [html, json, log] = process.argv.slice(2); if (!html || !json) { console.error('usage: recap-sidebar.mjs recap.html findings.json'); process.exit(2); }
const d = JSON.parse(fs.readFileSync(json, 'utf8')), esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const LAB = { todo: 'To do', in_progress: 'In progress', done: 'Done' }, ORDER = ['in_progress', 'todo', 'done'];
const count = s => d.items.filter(i => i.status === s).length;
let out = `<aside id="findings" aria-label="Findings status"><details open><summary><b>${esc(d.round)} findings</b><span class="fc"><i class="s-todo">${count('todo')}</i><i class="s-in_progress">${count('in_progress')}</i><i class="s-done">${count('done')}</i></span></summary>`;
out += `<div class="fkey"><span class="s-todo">to do</span><span class="s-in_progress">in progress</span><span class="s-done">done</span></div><div class="fscroll">`;
for (const st of ORDER) { const items = d.items.filter(i => i.status === st); if (!items.length) continue;
  out += `<h4 class="s-${st}">${LAB[st]} · ${items.length}</h4><ul>` + items.map(i => `<li class="s-${st}"><span class="fn">.${i.n}</span><span class="ft">${esc(i.title)}</span><small>${esc(i.sev)}</small>${i.note ? `<em>${esc(i.note)}</em>` : ''}</li>`).join('') + '</ul>'; }
out += `</div></details></aside>`;
const css = `/*FINDINGS-CSS*/
#findings{position:fixed;top:16px;right:16px;width:320px;max-height:calc(100vh - 32px);background:var(--surface);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.18);z-index:20;font:14px/1.35 var(--body);display:flex;flex-direction:column}
#findings details{display:flex;flex-direction:column;min-height:0}
#findings summary{cursor:pointer;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;list-style:none}
#findings summary::-webkit-details-marker{display:none}
#findings .fc i{font:600 12px var(--mono);font-style:normal;padding:2px 7px;border-radius:10px;margin-left:4px;color:#fff}
.s-todo{--sc:#7a8794}.s-in_progress{--sc:#b8860b}.s-done{--sc:#1f7a4a}
#findings .fc i,#findings .fkey span{background:var(--sc)}
#findings .fkey{display:flex;gap:6px;padding:0 12px 8px}#findings .fkey span{font:600 11px var(--mono);color:#fff;padding:1px 7px;border-radius:10px}
#findings .fscroll{overflow:auto;padding:0 12px 12px;min-height:0}
#findings h4{margin:10px 0 4px;font:700 12px var(--body);letter-spacing:.07em;text-transform:uppercase;color:var(--sc)}
#findings ul{list-style:none;margin:0;padding:0}
#findings li{border-left:3px solid var(--sc);padding:3px 0 3px 8px;margin:4px 0}
#findings .fn{font:600 12px var(--mono);color:var(--muted);margin-right:6px}
#findings li small{margin-left:6px;color:var(--muted);font-size:11px}
#findings li em{display:block;font-style:normal;color:var(--muted);font-size:13px}
#findings li.s-done .ft{text-decoration:line-through;text-decoration-color:var(--line)}
@media (min-width:1180px){body{padding-right:360px}}
@media (max-width:1179px){#findings{top:auto;bottom:0;right:0;left:0;width:auto;max-height:55vh;border-radius:8px 8px 0 0}#findings details:not([open]) .fscroll{display:none}body{padding-bottom:56px}}
/*/FINDINGS-CSS*/`;
let h = fs.readFileSync(html, 'utf8');
const blk = `<!--FINDINGS-->${out}<!--/FINDINGS-->`;
h = /<!--FINDINGS-->[\s\S]*?<!--\/FINDINGS-->/.test(h) ? h.replace(/<!--FINDINGS-->[\s\S]*?<!--\/FINDINGS-->/, () => blk) : h.replace('</body>', () => blk + '</body>');
h = /\/\*FINDINGS-CSS\*\/[\s\S]*?\/\*\/FINDINGS-CSS\*\//.test(h) ? h.replace(/\/\*FINDINGS-CSS\*\/[\s\S]*?\/\*\/FINDINGS-CSS\*\//, () => css) : h.replace('</style>', () => css + '</style>');
fs.writeFileSync(html, h); console.log('updated', html, ORDER.map(s => s + ' ' + count(s)).join(', '));

if (log) { const md = `<!--FIXES-->\n## Fix status\n${d.items.map(i => `- .${i.n} ${i.title}: **${LAB[i.status]}**${i.note ? ' (' + i.note + ')' : ''}`).join('\n')}\n<!--/FIXES-->`;
  let m = fs.readFileSync(log, 'utf8'); m = /<!--FIXES-->[\s\S]*?<!--\/FIXES-->/.test(m) ? m.replace(/<!--FIXES-->[\s\S]*?<!--\/FIXES-->/, () => md) : m.replace('## Not done / caveats', () => md + '\n\n## Not done / caveats'); fs.writeFileSync(log, m); console.log('updated', log); }
