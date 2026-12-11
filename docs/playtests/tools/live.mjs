// Live table viewer for agent playtests: a 2x2 grid of the four role browsers (DM, p1, p2, p3) plus a sidebar of live updates
// and commentary. Open the printed URL in any browser (a small window works well as a picture-in-picture view).
//   node live.mjs [port=8150]          serves the viewer; reads PT_DIR/events.jsonl and screenshots the role browsers over CDP
//   node live.mjs export > log.md      turns PT_DIR/events.jsonl into session-log markdown (rounds, play-log lines, findings, commentary)
// PT_DIR is the same folder pw.mjs uses. Roles/ports: dm 9301, p1 9302, p2 9303, p3 9304. Names: PT_NAMES='{"dm":"DM","p1":"Thorn",...}'.
import http from 'node:http';
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const ROOT = process.env.PT_DIR ? process.env.PT_DIR + '/' : new URL('..', import.meta.url).pathname;
const ROLES = { dm: 9301, p1: 9302, p2: 9303, p3: 9304 };
const NAMES = { dm: 'DM', p1: 'Player 1', p2: 'Player 2', p3: 'Player 3', main: 'Table', ...(process.env.PT_NAMES ? JSON.parse(process.env.PT_NAMES) : {}) };
const readEvents = () => { try { return fs.readFileSync(ROOT + 'events.jsonl', 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
if (process.argv[2] === 'export') {
  const evs = readEvents(), t0 = evs[0] ? evs[0].t : 0, fmt = t => { const s = Math.round((t - t0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const out = ['# Session log (generated from events.jsonl)', ''], finds = [];
  for (const e of evs) { const who = NAMES[e.role] || e.role;
    if (e.type === 'round') out.push('', `## ${e.text}`);
    else if (e.type === 'say') out.push(`- ${fmt(e.t)} **${who}:** ${e.text}`);
    else if (e.type === 'note') out.push(`- ${fmt(e.t)} _${e.text}_`);
    else if (e.type === 'finding') { finds.push(e); out.push(`- ${fmt(e.t)} **Finding (${who}${e.sev ? ', ' + e.sev : ''}):** ${e.title}${e.detail ? ': ' + e.detail : ''}`); } }
  out.push('', '## Findings', ...finds.map((f, i) => `${i + 1}. ${f.title} (${NAMES[f.role] || f.role}${f.sev ? ', ' + f.sev : ''})${f.detail ? ': ' + f.detail : ''}`));
  console.log(out.join('\n')); process.exit(0);
}
const port = +process.argv[2] || 8150;
const cdp = {};   // role -> { page, busy }
async function shot(role) {
  const c = cdp[role] || (cdp[role] = {});
  if (c.busy) return c.last; c.busy = true;
  try {
    if (!c.browser || !c.browser.isConnected()) { c.browser = await chromium.connectOverCDP(`http://127.0.0.1:${ROLES[role]}`, { timeout: 4000 }); }
    const page = c.browser.contexts()[0].pages()[0]; c.last = await page.screenshot({ type: 'jpeg', quality: 55, timeout: 6000 });
  } catch { c.browser = null; } finally { c.busy = false; }
  return c.last;
}
const PAGE = `<!doctype html><meta charset=utf-8><title>Live table</title><meta name=viewport content="width=device-width,initial-scale=1">
<style>
:root{--bg:#10151b;--panel:#171e26;--fg:#e4e8ec;--mut:#8b99a6;--line:#2a343f;--dm:#9fb1c6;--p1:#e2826a;--p2:#b6a0e8;--p3:#6fcb94;--main:#e0b04e}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.4 system-ui,sans-serif;height:100vh;display:grid;grid-template-columns:1fr 340px}
@media(max-width:800px){body{grid-template-columns:1fr;grid-template-rows:60vh 40vh}}
#grid{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:6px;padding:6px;min-height:0}
.cell{position:relative;background:#000;border:2px solid var(--line);border-radius:6px;overflow:hidden;min-height:0;display:flex;align-items:center;justify-content:center}
.cell img{max-width:100%;max-height:100%;object-fit:contain;display:block}
.cell .tag{position:absolute;left:6px;top:6px;padding:2px 8px;border-radius:10px;font:600 12px system-ui;background:rgba(0,0,0,.6);color:var(--c)}
.cell .off{position:absolute;color:var(--mut)}
.cell.act{border-color:var(--c);box-shadow:0 0 0 2px var(--c) inset}
#side{background:var(--panel);border-left:1px solid var(--line);display:flex;flex-direction:column;min-height:0}
#side header{padding:10px 12px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:center;justify-content:space-between}
#side header b{font-size:15px}#side label{color:var(--mut);font-size:12px;display:flex;gap:4px;align-items:center}
#feed{overflow:auto;padding:8px 12px;flex:1;min-height:0}
.ev{margin:0 0 7px;padding-left:8px;border-left:3px solid var(--c,var(--line))}
.ev small{color:var(--mut);font:11px ui-monospace,monospace;margin-right:6px}.ev b{color:var(--c)}
.ev.act,.ev.look{color:var(--mut);font-size:12px}.ev.look{display:none}.showlook .ev.look{display:block}
.ev.round{border:0;margin:14px 0 6px;font:700 15px system-ui;padding:0;color:var(--fg);border-bottom:1px solid var(--line)}
.ev.note{color:var(--main);font-style:italic}
.ev.finding{background:rgba(224,176,78,.1);border-left-color:#e0b04e;padding:4px 8px;border-radius:0 4px 4px 0}.ev.finding b{color:#e0b04e}
.ev.say{font-size:14px}
</style>
<div id=grid></div>
<div id=side><header><b>Live table</b><span><label><input type=checkbox id=acts checked>actions</label><label><input type=checkbox id=looks>reads</label></span></header><div id=feed></div></div>
<script>
const ROLES=['dm','p1','p2','p3'],NAMES=__NAMES__,COL={dm:'var(--dm)',p1:'var(--p1)',p2:'var(--p2)',p3:'var(--p3)',main:'var(--main)'};
const grid=document.getElementById('grid'),feed=document.getElementById('feed');
for(const r of ROLES){const c=document.createElement('div');c.className='cell';c.id='c-'+r;c.style.setProperty('--c',COL[r]);c.innerHTML='<span class=tag>'+(NAMES[r]||r)+'</span><span class=off>no browser</span><img hidden>';grid.append(c);}
function refresh(r){const c=document.getElementById('c-'+r),img=c.querySelector('img'),n=new Image();n.onload=()=>{img.src=n.src;img.hidden=false;c.querySelector('.off').hidden=true;setTimeout(()=>refresh(r),500)};n.onerror=()=>{img.hidden=true;c.querySelector('.off').hidden=false;setTimeout(()=>refresh(r),2500)};n.src='/shot/'+r+'?'+Date.now();}
ROLES.forEach(refresh);
let since=0;const pad=n=>String(n).padStart(2,'0'),clock=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())};
const acts=document.getElementById('acts'),looks=document.getElementById('looks');
acts.onchange=()=>feed.classList.toggle('noacts',!acts.checked);looks.onchange=()=>document.body.classList.toggle('showlook',looks.checked);
const st=document.createElement('style');st.textContent='.noacts .ev.act{display:none}';document.head.append(st);
async function poll(){try{const r=await fetch('/events?since='+since),j=await r.json();const stick=feed.scrollTop+feed.clientHeight>=feed.scrollHeight-30;
for(const e of j.events){const d=document.createElement('div');d.className='ev '+e.type;d.style.setProperty('--c',COL[e.role]||'var(--mut)');const who=NAMES[e.role]||e.role;
 if(e.type==='round')d.textContent=e.text;else if(e.type==='finding')d.innerHTML='<small>'+clock(e.t)+'</small><b>Finding</b> ('+who+(e.sev?', '+e.sev:'')+') '+esc(e.title)+(e.detail?': '+esc(e.detail):'');
 else if(e.type==='say')d.innerHTML='<small>'+clock(e.t)+'</small><b>'+who+'</b> '+esc(e.text);else if(e.type==='note')d.innerHTML='<small>'+clock(e.t)+'</small>'+esc(e.text);
 else d.innerHTML='<small>'+clock(e.t)+'</small>'+who+' '+esc(e.cmd)+(e.arg?' '+esc(e.arg):'')+(e.error?' (failed)':'');
 feed.append(d);if(e.role&&COL[e.role]&&(e.type==='act'||e.type==='say')){const c=document.getElementById('c-'+e.role);if(c){c.classList.add('act');setTimeout(()=>c.classList.remove('act'),1500);}}}
 since=j.next;if(stick)feed.scrollTop=feed.scrollHeight;}catch{}setTimeout(poll,800);}
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));poll();
</script>`;
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE.replace('__NAMES__', JSON.stringify(NAMES))); }
  if (u.pathname.startsWith('/shot/')) { const role = u.pathname.slice(6), img = ROLES[role] ? await shot(role) : null; if (!img) { res.writeHead(204); return res.end(); } res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }); return res.end(img); }
  if (u.pathname === '/events') { const since = +u.searchParams.get('since') || 0, all = readEvents(); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ events: all.slice(since), next: all.length })); }
  res.writeHead(404); res.end();
}).listen(port, () => console.log(`live table: http://localhost:${port}/   (PT_DIR ${ROOT})`));
