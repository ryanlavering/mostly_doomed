// play.html (PD-475): the table as its own page. No three, no cannon-es, no dice app.
import { createHost } from './host-lite.js';
import { mountTablePage } from '../table/tablepane.js';

export const GAME_NAME='Table';   // the working title, until the game has a name
const PD_BUILD='dev';

/* the same stale-cache guard as src/main.js: a page and modules from different releases reload once */
function stale(){ if(window.__PD_BUILD===PD_BUILD) return false; let tried=false; try{ tried=sessionStorage.getItem('pd.stale.play')===PD_BUILD; }catch{}
  if(tried) return false; try{ sessionStorage.setItem('pd.stale.play',PD_BUILD); }catch{} location.reload(); return true; }

function makePanel(){
  const box=document.getElementById('charpanel'), root=document.getElementById('charlist'), title=document.getElementById('charpaneltitle'), back=document.getElementById('charback');
  let chars=null;
  const panel={ root, isOpen:()=>!box.hidden, setTitle:t=>{ title.textContent=t; },
    open(){ back.textContent=window.__pdTable&&window.__pdTable.active?'‹ Back to the table':'‹ Back'; box.hidden=false; },
    close(){ box.hidden=true; const card=document.getElementById('playroll'); if(card) card.hidden=true; const t=window.__pdTable; if(t&&t.active) t.emit('state'); },
    list(c){ chars=c; panel.open(); chars.go('list'); } };
  back.onclick=()=>panel.close();
  /* the character screens are written for a page with a dice mat: say what happens here */
  new MutationObserver(()=>{
    for(const b of root.querySelectorAll('button')){ const t=b.textContent, to=t.startsWith('To the mat')?(t.includes('you throw')?t.replace(/^To the mat \(you throw the (d\d+)\)$/,'Roll the $1'):'Roll it'):t==='Throw again'?'Roll again':null; if(to){ b.textContent=to; b.removeAttribute('title'); } }
    for(const h of root.querySelectorAll('.ch-hint')) if(h.textContent.includes('"To the mat"')) h.textContent=h.textContent.replace('"To the mat" throws real dice, ⚡ rolls instantly','"Roll it" or ⚡ rolls one score');
  }).observe(root,{childList:true,subtree:true});
  return panel;
}

if(!stale()){
  document.title=GAME_NAME;
  const panel=makePanel(), { chars }=createHost({ panel });
  mountTablePage(document.getElementById('play'),{ title:GAME_NAME, menu:[{ label:'My characters', sub:'Make, roll up and level your characters', fn:()=>panel.list(chars) }] });
  window.__ready=true;
}
