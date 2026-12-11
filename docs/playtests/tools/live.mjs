// Live table viewer for agent playtests: a 2x2 grid of the four role browsers (DM, p1, p2, p3) plus a sidebar of live updates
// and commentary. Open the printed URL in any browser (a small window works well as a picture-in-picture view).
//   node live.mjs [port=8150]          serves the viewer; reads PT_DIR/events.jsonl and screenshots the role browsers over CDP
//   node live.mjs bundle <outdir> [--inline]   (--inline: screenshots embedded as data URIs, one portable file)
//   node live.mjs bundle <outdir>     writes a portable replay (index.html with the events embedded, plus shots/)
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
const PAGE_HTML = () => PAGE;
const PAGE = `<!doctype html><meta charset=utf-8><title>Live table</title><meta name=viewport content="width=device-width,initial-scale=1">
<style>
:root{--bg:#10151b;--panel:#171e26;--fg:#e4e8ec;--mut:#8b99a6;--line:#2a343f;--dm:#9fb1c6;--p1:#e2826a;--p2:#b6a0e8;--p3:#6fcb94;--main:#e0b04e}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.4 system-ui,sans-serif;height:100vh;display:grid;grid-template-columns:1fr 340px}
#main{display:flex;flex-direction:column;min-height:0}#main #grid{flex:1}
#bar{display:flex;gap:6px;align-items:center;padding:6px;background:var(--panel);border-top:1px solid var(--line)}#bar button{background:#222c37;color:var(--fg);border:1px solid var(--line);border-radius:5px;padding:3px 9px;cursor:pointer;font:13px system-ui}#bar input{flex:1}#bar #clk{font:12px ui-monospace,monospace;color:var(--mut);min-width:110px;text-align:right}
body:not(.replay) #live{color:#6fcb94}body.replay #live{background:#33405a}
.cap{position:absolute;right:6px;bottom:6px;font:11px ui-monospace,monospace;background:rgba(0,0,0,.65);padding:1px 6px;border-radius:8px;color:var(--mut)}.cam{opacity:.6}
.ev.fut{opacity:.35}.ev.cur{background:rgba(255,255,255,.08);box-shadow:-3px 0 0 var(--c) inset}.ev{cursor:pointer}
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
<div id=main><div id=grid></div><div id=bar><button id=live title="Back to live">● Live</button><button id=first title="Start">⏮</button><button id=prev title="Previous event (←)">◀</button><button id=play title="Play">▶</button><button id=next title="Next event (→)">▶|</button><input type=range id=scrub min=0 max=0 value=0><span id=clk></span></div></div>
<div id=side><header><b id=ttl>Live table</b><span><label><input type=checkbox id=acts checked>actions</label><label><input type=checkbox id=looks>reads</label></span></header><div id=feed></div></div>
<script>
const EMB=window.__EMBED__||null,IMG=EMB?'shots/':'/img/',ROLES=['dm','p1','p2','p3'],NAMES=EMB?EMB.names:__NAMES__,COL={dm:'var(--dm)',p1:'var(--p1)',p2:'var(--p2)',p3:'var(--p3)',main:'var(--main)'};
const grid=document.getElementById('grid'),feed=document.getElementById('feed'),scrub=document.getElementById('scrub'),clk=document.getElementById('clk');
let events=EMB?EMB.events:[],mode=EMB?'replay':'live',cursor=0,timer=null;
for(const r of ROLES){const c=document.createElement('div');c.className='cell';c.id='c-'+r;c.style.setProperty('--c',COL[r]);c.innerHTML='<span class=tag>'+(NAMES[r]||r)+'</span><span class=off>no browser</span><img hidden><span class=cap hidden></span>';grid.append(c);}
const pad=n=>String(n).padStart(2,'0'),clock=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())},esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function liveShot(r){if(mode!=='live'||EMB)return setTimeout(()=>liveShot(r),700);const c=document.getElementById('c-'+r),img=c.querySelector('img'),n=new Image();n.onload=()=>{if(mode==='live'){img.src=n.src;img.hidden=false;c.querySelector('.off').hidden=true;}setTimeout(()=>liveShot(r),500)};n.onerror=()=>{if(mode==='live'){img.hidden=true;c.querySelector('.off').hidden=false;}setTimeout(()=>liveShot(r),2500)};n.src='/shot/'+r+'?'+Date.now();}
if(!EMB)ROLES.forEach(liveShot);
function row(e,i){const d=document.createElement('div');d.className='ev '+e.type;d.dataset.i=i;d.style.setProperty('--c',COL[e.role]||'var(--mut)');const who=NAMES[e.role]||e.role,cam=e.img?' <span class=cam title="screenshot">▣</span>':'';
 if(e.type==='round')d.textContent=e.text;else if(e.type==='finding')d.innerHTML='<small>'+clock(e.t)+'</small><b>Finding</b> ('+who+(e.sev?', '+e.sev:'')+') '+esc(e.title)+(e.detail?': '+esc(e.detail):'')+cam;
 else if(e.type==='say')d.innerHTML='<small>'+clock(e.t)+'</small><b>'+who+'</b> '+esc(e.text)+cam;else if(e.type==='note')d.innerHTML='<small>'+clock(e.t)+'</small>'+esc(e.text);
 else d.innerHTML='<small>'+clock(e.t)+'</small>'+who+' '+esc(e.cmd)+(e.arg?' '+esc(e.arg):'')+(e.error?' (failed)':'')+cam;
 d.onclick=()=>{go(i)};return d;}
function flash(e){if(e.role&&COL[e.role]&&(e.type==='act'||e.type==='say')){const c=document.getElementById('c-'+e.role);if(c){c.classList.add('act');setTimeout(()=>c.classList.remove('act'),1200);}}}
function go(i){mode='replay';document.body.classList.add('replay');document.getElementById('ttl').textContent='Replay';cursor=Math.max(0,Math.min(events.length-1,i));scrub.max=Math.max(0,events.length-1);scrub.value=cursor;paint();}
function paint(){const t0=events.length?events[0].t:0,e=events[cursor];if(!e)return;const s=Math.round((e.t-t0)/1000);clk.textContent=(cursor+1)+'/'+events.length+'  '+Math.floor(s/60)+':'+pad(s%60);
 for(const r of ROLES){const c=document.getElementById('c-'+r),img=c.querySelector('img'),cap=c.querySelector('.cap');let j=-1;for(let k=cursor;k>=0;k--){if(events[k].role===r&&events[k].img){j=k;break;}}
  if(j<0){img.hidden=true;cap.hidden=true;c.querySelector('.off').hidden=false;c.querySelector('.off').textContent='no capture yet';}else{img.src=IMG+events[j].img;img.hidden=false;c.querySelector('.off').hidden=true;cap.hidden=false;cap.textContent=clock(events[j].t)+(j===cursor?' (this moment)':'');}
  c.classList.toggle('act',e.role===r);}
 for(const d of feed.children){const i=+d.dataset.i;d.classList.toggle('cur',i===cursor);d.classList.toggle('fut',i>cursor);}
 let cur=feed.querySelector('.cur');while(cur&&!cur.offsetParent)cur=cur.previousElementSibling;if(cur)cur.scrollIntoView({block:'center'});}
const vis=e=>!(e.type==='look'&&!document.getElementById('looks').checked)&&!(e.type==='act'&&!document.getElementById('acts').checked);
function step(d){let i=cursor+d;while(i>=0&&i<events.length&&!vis(events[i]))i+=d;if(i>=0&&i<events.length)go(i);}
function goLive(){mode='live';clearInterval(timer);timer=null;document.getElementById('play').textContent='▶';document.body.classList.remove('replay');document.getElementById('ttl').textContent='Live table';for(const d of feed.children)d.classList.remove('cur','fut');feed.scrollTop=feed.scrollHeight;ROLES.forEach(r=>{const c=document.getElementById('c-'+r);c.classList.remove('act');c.querySelector('.cap').hidden=true;});}
document.getElementById('live').onclick=goLive;document.getElementById('first').onclick=()=>go(0);document.getElementById('prev').onclick=()=>step(-1);document.getElementById('next').onclick=()=>step(1);
scrub.oninput=()=>go(+scrub.value);
document.getElementById('play').onclick=function(){if(timer){clearInterval(timer);timer=null;this.textContent='▶';return;}if(mode!=='replay')go(0);this.textContent='❚❚';timer=setInterval(()=>{if(cursor>=events.length-1){clearInterval(timer);timer=null;document.getElementById('play').textContent='▶';return;}step(1);},1100);};
document.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')step(-1);else if(e.key==='ArrowRight')step(1);else if(e.key===' '){e.preventDefault();document.getElementById('play').click();}});
const acts=document.getElementById('acts'),looks=document.getElementById('looks');acts.onchange=()=>{feed.classList.toggle('noacts',!acts.checked);if(mode==='replay')paint();};looks.onchange=()=>{document.body.classList.toggle('showlook',looks.checked);if(mode==='replay')paint();};
const st=document.createElement('style');st.textContent='.noacts .ev.act{display:none}';document.head.append(st);
events.forEach((e,i)=>feed.append(row(e,i)));scrub.max=Math.max(0,events.length-1);
if(EMB){document.getElementById('live').hidden=true;go(0);}
async function poll(){if(EMB)return;try{const r=await fetch('/events?since='+events.length),j=await r.json();const stick=feed.scrollTop+feed.clientHeight>=feed.scrollHeight-30;
 for(const e of j.events){events.push(e);feed.append(row(e,events.length-1));if(mode==='live')flash(e);}
 scrub.max=Math.max(0,events.length-1);if(mode==='live'&&stick)feed.scrollTop=feed.scrollHeight;}catch{}setTimeout(poll,800);}
poll();
</script>`;

if (process.argv[2] === 'bundle') {   // node live.mjs bundle <outdir>: a portable replay (index.html with the events embedded + shots/), for sharing or publishing
  const out = process.argv[3], inline = process.argv.includes('--inline'); if (!out) { console.error('usage: live.mjs bundle <outdir> [--inline]'); process.exit(2); }
  fs.mkdirSync(out + (inline ? '' : '/shots'), { recursive: true }); const evs = readEvents(); let n = 0;
  for (const e of evs) if (e.img && fs.existsSync(ROOT + 'log/' + e.img)) {
    if (inline) { const f = ROOT + 'log/' + e.img, mime = /\.png$/i.test(f) ? 'image/png' : 'image/jpeg'; e.img = `data:${mime};base64,` + fs.readFileSync(f).toString('base64'); }
    else fs.copyFileSync(ROOT + 'log/' + e.img, out + '/shots/' + e.img); n++; }
  const page = PAGE_HTML().replace(inline ? "IMG=EMB?'shots/':'/img/'" : '\0', inline ? "IMG=EMB?'':'/img/'" : '\0').replace('<div id=grid>', `<script>window.__EMBED__=${JSON.stringify({ events: evs, names: NAMES }).replace(/</g, '\\u003c')}</script><div id=grid>`).replace('__NAMES__', '{}');
  fs.writeFileSync(out + '/index.html', page); console.log(`bundle: ${evs.length} events, ${n} screenshots -> ${out}/index.html`); process.exit(0);
}
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE.replace('__NAMES__', JSON.stringify(NAMES))); }
  if (u.pathname.startsWith('/shot/')) { const role = u.pathname.slice(6), img = ROLES[role] ? await shot(role) : null; if (!img) { res.writeHead(204); return res.end(); } res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }); return res.end(img); }
  if (u.pathname.startsWith('/img/')) { const f = ROOT + 'log/' + u.pathname.slice(5).replace(/[^\w.\-]/g, ''); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' }); return res.end(fs.readFileSync(f)); }
  if (u.pathname === '/events') { const since = +u.searchParams.get('since') || 0, all = readEvents(); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ events: all.slice(since), next: all.length })); }
  res.writeHead(404); res.end();
}).listen(port, () => console.log(`live table: http://localhost:${port}/   (PT_DIR ${ROOT})`));
