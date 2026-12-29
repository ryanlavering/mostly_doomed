// The table's host (PD-475): window.__pd. Rolls are made in code; the character screens are a full-screen panel.
import { mulberry32, range } from '../rand.js';
import { createNotation } from '../notation.js';
import { makeSheetRoller, quickLog, appendLog } from '../sheetroll.js';
import { nextFace } from '../table/owndice.js';
import { ownRoll, throwsOwn } from '../table/ownroll.js';
import { logNamer } from '../table/events.js';
import { makeTracker } from '../tracker.js';
import { makePacks } from '../packref.js';
import { installHostApi } from '../hostapi.js';
import { mountCharacters } from '../charui.js';
import { makeHalf } from './half.js';
import { openMonsters } from './monsterbox.js';
import { openBook } from './book.js';
import { openGuide } from './guide.js';
import { openStories } from './storybox.js';
import { BAG_KEY, sharedParts, applyShared, watchStore } from '../bagsync.js';
import { makeRoom } from '../table/makeroom.js';
import { emptyBag, slug, uniqueId, uniqueName } from '../bagcore.js';
import { showNote } from '../undotoast.js';
import { before, change, takeBack } from './rollundo.js';

const SELECTED_KEY='mostlydoomed.character';
const el=(tag,cls,txt)=>{ const n=document.createElement(tag); if(cls) n.className=cls; if(txt!=null) n.textContent=txt; return n; };
const read=key=>{ try{ return localStorage.getItem(key); }catch{ return null; } };
const write=(key,v)=>{ try{ if(v===null) localStorage.removeItem(key); else localStorage.setItem(key,v); return true; }catch{ return false; } };

/** Plain dice only: no shapes, face packs or designs on this page. */
function plainNotation(){
  const SIDES=Object.fromEntries(range(2,120).filter(n=>n!==100).map(n=>[n,'d'+n])), no={error:'Only plain dice here'};
  return createNotation({SIDES,MAXDICE:24,SIDE_LIST:()=>'any N from 2 to 120',nearSides:()=>'',supported:()=>range(2,120),defaultVariant:()=>null,resolveVariant:()=>no,registerRound:()=>{},mappedTag:()=>'',
    findDesign:()=>null,strict:()=>false,MAGIC_8_BODY:'',isMagic8:()=>false,fmtFaces:()=>'',parseFaceBlock:()=>no,listError:()=>null,dealError:()=>null,dealTerms:terms=>terms.map(()=>null),faceName:()=>''});
}

/** panel: {root (where charui draws), open(), isOpen(), setTitle(t)}. Returns {pd, chars}; window.__pd is pd. */
export function createHost({ panel, listView=null, sheetTop=null }){
  const seed=+new URLSearchParams(location.search).get('seed')||0, random=seed?mulberry32(seed):Math.random;
  /* the bag: what is stored, with the shared parts cleaned. Only those parts are written back. */
  const stored=()=>{ const raw=read(BAG_KEY); if(raw===null) return emptyBag(); try{ const o=JSON.parse(raw); return o&&typeof o==='object'?o:null; }catch{ return null; } };
  const first=stored(), bag={...(first||emptyBag())};
  const blank=()=>({characters:[],log:[],maps:[],init:undefined,itemLibrary:undefined});
  bag.characters=[]; applyShared(bag,first?sharedParts(first):blank()); bag.active={design:null,set:null,draft:false,...(bag.active||{})};
  { const id=read(SELECTED_KEY)||bag.active.character; if(id&&bag.characters.some(c=>c.id===id)) bag.active.character=id; else delete bag.active.character; }
  const save=()=>{ const now=stored(); if(!now){ showNote('The saved characters cannot be read, so nothing was saved.'); return; }
    const out={...now,characters:bag.characters,log:bag.log,maps:bag.maps,init:bag.init,itemLibrary:bag.itemLibrary};
    const text=JSON.stringify(out); let ok=write(BAG_KEY,text); while(!ok&&makeRoom()) ok=write(BAG_KEY,text);   // MD-21
    if(!ok){ showNote('This device could not save: its storage is full or blocked.'); return; } };

  const {parseNotation,fmtNotation,quickRoll}=plainNotation();
  let chars=null;
  const {allPacks,monsterPool,monsterByName,packRef}=makePacks({ops:()=>chars.ops});
  const {initOps,rowChar,rowHpOf}=makeTracker({getBag:()=>bag,save,ops:()=>chars.ops});
  const addLog=e=>{ appendLog(bag,e); save(); };

  /* the result of a roll made on the character screens; it goes by itself or with a tap. The table's own rolls (a bot's, a save) are in its log, not over it. */
  const card=el('div'); card.id='playroll'; card.setAttribute('role','status'); card.hidden=true; card.onclick=()=>{ card.hidden=true; }; document.body.append(card);
  let cardT=0;
  const show=(name,total,items,modText,look)=>{ if(!panel.isOpen()) return; const said=el('div','said'); said.append(el('b','qn',name||''),...(look?[el('div','stk','→ '+look)]:[]),el('div','stk',[...(items||[]).map(i=>i.text),modText].filter(Boolean).join('  ·  '))); card.replaceChildren(el('div',String(total).length>3?'tot long':'tot',String(total)),said);
    card.hidden=false; clearTimeout(cardT); cardT=setTimeout(()=>{ card.hidden=true; },4000); };
  const say=m=>{ if(panel.isOpen()) showNote(m); };
  const quick=st=>quickLog(st,{quickRoll,notationOf:s=>fmtNotation(s.terms,s.mod||0,s.group),rng:()=>nextFace(random),again:()=>random(),addLog,show});
  const redraw=()=>{ if(panel.isOpen()) pd.refreshSheet(); };
  /* Undo, for what a person taps on the sheet; the table's own rolls (a bot's, an attack from the strip) go through the same code and offer none */
  let tapped=null; const byHand=(cid,fn)=>{ tapped=cid; try{ return fn(); } finally{ tapped=null; } };
  const snapshot=()=>{ const c=tapped&&chars.ops.find(tapped); return c?before(c,bag.log,bag.init):null; };
  const offer=(text,snap)=>{ const c=snap&&chars.ops.find(snap.c.id); if(!c) return; const ch=change(snap,c,bag.log,bag.init);
    /* on the result's own card, not a second box over the sheet; it stays a little longer for it. The table marks the roll as taken back */
    const b=el('button','','Undo'); b.type='button'; b.setAttribute('aria-label',`Undo: ${text}`); b.onclick=ev=>{ ev.stopPropagation(); takeBack(ch,bag); save(); card.hidden=true; redraw(); window.dispatchEvent(new CustomEvent('pd:undone',{detail:{ats:ch.ats}})); };
    card.append(b); clearTimeout(cardT); cardT=setTimeout(()=>{ card.hidden=true; },8000); };
  const {castFromList,sheetRoll}=makeSheetRoller({snapshot,offer,getBag:()=>bag,save,ops:()=>chars.ops,packRef:()=>packRef(),fmtNotation,initOps,quick,forceQuick:true,show,redraw,toast:say,note:say});

  /* one die or a formula for a screen of the character UI (level-up hit die, ability scores): rolled here, the number goes to onResult */
  const rollNotation=(cid,notation,label,onResult)=>{ const c=chars.ops.find(cid), p=parseNotation(notation); if(!c||p.error) return false;
    const total=quick({name:`${label} · ${c.name}`,terms:p.terms,mod:p.mod,logExtra:()=>({character:cid})}); if(onResult) setTimeout(()=>onResult(+total),0); return true; };
  const select=id=>{ if(id&&!chars.ops.find(id)) return; if(id) bag.active.character=id; else delete bag.active.character; write(SELECTED_KEY,id||null); };

  /* MD-88: with "I throw mine" a tapped row of a character at the table goes on the mat; `back` puts back what the tap had switched on. False: roll it here */
  const ownRow=(cid,key,run,back)=>{ const t=window.__pdTable, g=t&&t.view().game, ch='c:'+cid; if(!g||!throwsOwn(t,g,ch)) return false; const d=pd.diceFor(cid,key), c=chars.ops.find(cid); if(!d||!d.dice.length) return false;
    const v=ownRoll(t,{key:ch,title:`${c.name}: ${d.label}`,sub:d.words,means:n=>`${logNamer(g)(ch)}: ${d.label}, rolled ${n}`,dice:d.dice,back:true,backWord:'‹ Sheet',anyTurn:true},run); Promise.resolve(v).then(x=>{ if(x===null&&back) back(); }); return true; };
  const half=makeHalf({root:panel.root,open:()=>panel.open(),setTitle:t=>panel.setTitle(t)});
  chars=mountCharacters({root:panel.root,resume:half.resume,castSpell:(cid,...a)=>byHand(cid,()=>castFromList(cid,...a)),packRef:packRef(),getBag:()=>bag,save,el,slug,uniqueId,uniqueName,setTitle:t=>panel.setTitle(t),rng:()=>random(),
    listView,sheetTop,selected:()=>bag.active.character||null,select,rollRow:(cid,key,mode,back)=>{ const roll=()=>byHand(cid,()=>sheetRoll(cid,key,mode)), own=ownRow(cid,key,()=>{ if(roll()) redraw(); return true; },back); if(own) return false; const ok=roll(); if(ok&&mode==='mat') redraw(); return ok; },   /* there is no mat: a tapped row has rolled already, so the sheet is redrawn */ rollDie:(cid,sides,label,cb)=>rollNotation(cid,'1d'+sides,label,cb),rollNotation});
  half.use(chars); let closed=null; panel.onclose=()=>{ half.leave(); const f=closed; closed=null; if(f) f(); };

  /** The sheet, at what is still to decide. */
  const toChoices=()=>requestAnimationFrame(()=>{ const b=panel.root.querySelector('#chdue'); if(!b) return; b.scrollIntoView({block:'center'}); const f=b.querySelector('button'); if(f) f.focus({preventScroll:true}); });
  const pd={ get bag(){ return bag; }, save, charOps:chars.ops,
    renderLog:()=>{}, dropUndo:()=>{},
    throwDice:()=>Promise.resolve({ok:false}),
    throwAttack:(cid,key,o)=>Promise.resolve(pd.rollAttack(cid,key,o)),
    showSheet:(id,view='sheet')=>{ if(!chars.ops.find(id)) return false; select(id); panel.open(); chars.go('sheet',id); if(view==='choices') toChoices(); else if(view!=='sheet') chars.go(view,id); return true; },
    playAs:id=>{ if(bag.active.character===id||!chars.ops.find(id)||panel.isOpen()) return false; select(id); return true; },
    newCharacter:(system,later)=>new Promise(res=>{ const id=chars.ops.create('New character',system||undefined); panel.open(); chars.go('create',id); closed=()=>{ const c=chars.ops.find(id); res(c&&c.class?id:null); }; if(later) half.wait(id,later); }),
    makeMonster:()=>openMonsters({pick:true}),   // MD-27: resolves with the name of the monster to use, or null
    openBook:(o={})=>openBook({...o,monsters:monsterPool,packs:allPacks,find:monsterByName}),   // MD-123
    openGuide,   // MD-124
    yourStories:()=>openStories(),   // MD-63
    goOn:(id,later)=>half.goOn(id,later), halfMade:()=>half.list(), leftForm:()=>half.bar(),
  };
  window.__pd=pd;
  installHostApi({pd,getBag:()=>bag,save,ops:()=>chars.ops,allPacks,packRef,monsterPool,monsterByName,initOps,rowChar,rowHpOf,sheetRoll,castFromList,addLog,root:()=>panel.root,render:()=>chars.render(),random:()=>random()});

  watchStore({key:BAG_KEY,root:()=>panel.root,reread:waited=>{ const o=stored(); if(!o) return; applyShared(bag,sharedParts(o),waited?chars.view.id:null);
    if(bag.active.character&&!chars.ops.find(bag.active.character)) delete bag.active.character; if(waited) save(); redraw(); }});
  return { pd, chars };
}
