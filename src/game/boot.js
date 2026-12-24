// index.html: the game. No three, no cannon-es, no dice app (PD-475).
import { createHost } from './host-lite.js';
import { mountTablePage } from '../table/tablepane.js';
import { makeStart } from './start.js';
import * as scene from './scenelook.js';
import { drawList } from './charlist.js';
import { sheetHead } from './sheethead.js';
import { makeFlow } from './gameflow.js';
import { adopt } from './bring.js';
import { makePacks } from '../packref.js';
import { icon, el } from './icons.js';

export const GAME_NAME='Mostly Doomed';   // the working title (owner, 2026-12-23)
const PD_BUILD='dev';

/* stale-cache guard: a page and modules from different builds reload once (scripts/build-pages.sh stamps both) */
function stale(){ if(window.__PD_BUILD===PD_BUILD) return false; let tried=false; try{ tried=sessionStorage.getItem('md.stale')===PD_BUILD; }catch{}
  if(tried) return false; try{ sessionStorage.setItem('md.stale',PD_BUILD); }catch{} location.reload(); return true; }

function makePanel(){
  const box=document.getElementById('charpanel'), root=document.getElementById('charlist'), title=document.getElementById('charpaneltitle'), sub=document.getElementById('charpanelsub'), back=document.getElementById('charback');
  let chars=null;
  const setSub=t=>{ sub.textContent=t; sub.hidden=!t; };
  const panel={ root, isOpen:()=>!box.hidden, setTitle:t=>{ title.textContent=t; setSub(''); }, setSub,
    open(){ const t=window.__pdTable, table=!!(t&&t.active&&!document.querySelector('#tabledrawer.atstart'));
      back.innerHTML=icon('back',20); back.append(el('span','',table?'Table':'Start')); back.setAttribute('aria-label',table?'Back to the table':'Back to the start screen'); box.hidden=false; },
    close(){ if(panel.onclose) panel.onclose(); box.hidden=true; const card=document.getElementById('playroll'); if(card) card.hidden=true; const t=window.__pdTable; if(t&&t.active) t.emit('state'); },
    list(c){ chars=c; panel.open(); chars.go('list'); } };
  back.onclick=()=>panel.close();
  /* the character screens are written for a page with a dice mat: say what happens here */
  new MutationObserver(()=>{
    for(const b of root.querySelectorAll('button')){ const t=b.textContent, to=t.startsWith('To the mat')?(t.includes('you throw')?t.replace(/^To the mat \(you throw the (d\d+)\)$/,'Roll the $1'):'Roll it'):t==='Throw again'?'Roll again':null; if(to){ b.textContent=to; b.removeAttribute('title'); } }
    for(const h of root.querySelectorAll('.ch-hint')) if(h.textContent.includes('"To the mat"')) h.textContent=h.textContent.replace('"To the mat" throws real dice, ⚡ rolls instantly','"Roll it" or ⚡ rolls one score');
  }).observe(root,{childList:true,subtree:true});
  return panel;
}

/* the old-style lettering: from Google's copy, else the one in vendor/ (offline, or ?libs=local) */
function fonts(){ const add=href=>{ const l=document.createElement('link'); l.rel='stylesheet'; l.href=href; document.head.append(l); return l; }, local=()=>add('vendor/fonts/grenze.css');
  if(new URLSearchParams(location.search).get('libs')==='local') return local(); add('https://fonts.googleapis.com/css2?family=Grenze+Gotisch:wght@600&display=swap').onerror=local; }

if(!stale()){
  document.title=GAME_NAME;
  fonts();
  adopt();   // what the page published before this repository stored, once
  const panel=makePanel(), { chars }=createHost({ panel,
    listView:ctx=>{ panel.setTitle('My characters'); drawList({ ...ctx, sub:panel.setSub, again:()=>chars.go('list'), random:()=>Promise.resolve(window.__pd.randomCharacter()).then(()=>chars.go('list')) }); },
    sheetTop:(c,ctx)=>{ panel.setSub([c.species,c.class,c.level||1].filter(Boolean).join(' ')); return sheetHead(c,ctx); } });
  { const l=document.createElement('link'); l.rel='stylesheet'; l.href=new URL('./flow.css',import.meta.url).href; document.head.append(l); }
  const { packRef }=makePacks({ ops:()=>chars.ops }), flow=makeFlow({ packRef });
  mountTablePage(document.getElementById('play'),{ title:GAME_NAME, scene, flow, start:makeStart({ name:GAME_NAME, characters:()=>panel.list(chars) }) });
  window.__ready=true;
}
