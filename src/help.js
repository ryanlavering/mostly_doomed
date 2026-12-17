// In-app help (issue #2): F1 or the ? button opens it, Esc closes. Plain data -> DOM, no innerHTML, so nothing in here can be an injection path. Keep the grammar sections in step with parseNotation (src/main.js) and parseFaceBlock (src/faces.js).
import { PACK_LIST } from './story.js';
import { PACK_SRD51 } from './pack-srd51.js';
import { APP_NAME, APP_VERSION, APP_BLURB, CREDITS } from './credits.js';
import { PACKS } from './story-packs.js';
import { RELEASES } from './release-notes.js';

const ex=(code,says)=>({code,says});
const GRAMMAR=[
  ['Dice','NdS rolls N dice with S sides: 2d6, d20, 4d10. d% is a percentile (two d10). Any S from 2 to 120 works; the buttons and More dice pick the shape.'],
  ['Modifiers','Add or subtract numbers and other dice: 2d6+3, d20-1, 4d6+2d10+3.'],
  ['Keep or drop','kh keeps the highest, kl the lowest, dh drops the highest, dl drops the lowest. A number says how many (default 1).'],
  ['Advantage','d20adv rolls two d20 and keeps the higher; d20dis keeps the lower. "d20+5 adv" works too.'],
  ['Reroll','r1 rerolls a 1 once per die (ro1 means the same); r<=2 rerolls 2 or less. Also r<N, r>N, r>=N. It goes before keep/drop. rr keeps rerolling while the die still matches (4d6rr1: no 1s), up to 100 throws; the log shows each discarded value, like 1\u21923\u219214.'],
  ['Groups','3x d20+2 is three separate rolls of d20+2.'],
  ['Variants','d7~long picks a variant of an oddball die (More dice lists them for each N). d48~round=90 sets roundness (only the big round-able dice: d48, d60, d120 and a few d24 and d60 variants).'],
  ['Designs','d20@name uses the die design called "name" from your bag.'],
  ['Custom faces','Put pictures on the faces: 5d12{noto#1}. The parts of {...} are explained under Custom faces and packs.'],
];
const EXAMPLES=[
  ex('2d6+3','two six-sided dice plus 3'), ex('d20+5 adv','advantage: two d20, keep the higher'), ex('4d6dl','roll four, drop the lowest'),
  ex('2d20kh1','same as advantage'), ex('d20r1','reroll a 1 once'), ex('3x 4d6dl','three separate ability rolls'),
  ex('d7~long','the long d7'), ex('d2{memes}','a coin with meme faces'), ex('5d12{noto#3}','five story dice from the "noto" pack, seed 3'),
];
const KEYS=[
  ['r','Roll (Play room)'],['Space','Randomize the look (Design room)'],['F1','This help'],['h','Full view: hide or show the side pane'],['g','Look up whose turn it is (Sheet tab)'],['[ ]','Previous / next creature in the tracker (look-up)'],['/','Find a creature or character by name'],['t (hold)','Top-down look at the dice'],
  ['Ctrl+Z / Ctrl+Y','Undo / redo (Design room)'],['Esc','Close a menu, sheet or this help'],['Double-click','Reset the view'],
];
const MOUSE=[
  ['Drag','Turn the dice (Design) or flick them to throw again (Play)'],['Right-drag / two fingers','Orbit the camera'],['Scroll / pinch','Zoom'],['Tap a die','Hold it, so it stays put on the next roll'],
];
const TABLE=[
  ['Gravity, Bounciness, Friction','Roll feel. Gravity has a Reset; the default matches the calibrated fairness tables.'],
  ['Automatically roll leaning and re-roll dice','Off: tap the green Re-roll or Fix chip, or press R when a die ends leaning or the r rule fires. On: it fires itself after a short ring.'],
  ['Natural 20 / natural 1 effects','The starburst and room dimming on a numbered d20. Never shown on a d20 with remapped (glyph) faces.'],
  ['Shake phone to roll','Phones only.'],
];

const el=(t,props,...kids)=>{ const e=document.createElement(t); if(props) Object.assign(e,props); e.append(...kids.filter(k=>k!=null)); return e; };
const dl=rows=>el('dl',{className:'hlp-dl'},...rows.flatMap(([k,v])=>[el('dt',null,k),el('dd',null,v)]));

const NS='http://www.w3.org/2000/svg';
function packGrid(id){
  const pk=PACKS.find(p=>p.id===id), g=el('div',{className:'hlp-grid'});
  (pk?pk.glyphs:[]).forEach((x,i)=>{
    const svg=document.createElementNS(NS,'svg'); svg.setAttribute('viewBox',x.vb); svg.setAttribute('aria-label',x.id);
    const path=document.createElementNS(NS,'path'); path.setAttribute('d',x.path); path.setAttribute('fill','currentColor'); svg.append(path);
    g.append(el('div',{className:'hlp-g',title:x.id},svg,el('small',null,String(i+1))));
  });
  return g;
}

function debugSection(dbg){
  if(!dbg) return [el('p',null,'Debug info is not available in this build.')];
  const status=el('p',{className:'hlp-dbgstat',role:'status'}), tbl=el('details',{className:'hlp-dbgmap'},el('summary',null,'Names used in the copy (only on this screen)'));
  const anon=el('input',{type:'checkbox',id:'dbganon',checked:true}); const lab=el('label',{className:'hlp-dbgrow'},anon,' Anonymize names');
  const make=async()=>{ const r=await dbg.info({anon:anon.checked}); tbl.replaceChildren(el('summary',null,'Names used in the copy (only on this screen)'),...(r.table.length?r.table.map(([f,t])=>el('div',null,`${f} → ${t}`)):[el('div',null,anon.checked?'No names to replace.':'Anonymize is off: names are in the copy.')])); return r; };
  const copy=el('button',{type:'button',id:'dbgcopy',className:'btn pri',textContent:'Copy debug info',onclick:async()=>{ try{ const r=await make(); await navigator.clipboard.writeText(r.text); status.textContent=`Copied (${Math.max(1,Math.round(r.bytes/1024))} KB${r.compressed?', compressed':''}). Paste it into the bug report under Debug info.`; }catch(e){ status.textContent='Could not copy here: use Download instead. '+e.message; } }});
  const inArtifact=!!(window.claude&&window.claude.use);   /* a claude.ai artifact never allows a plain download link, so Copy is the way there */
  const dl=el('button',{type:'button',id:'dbgdownload',className:'btn',textContent:'Download .json',onclick:async()=>{ const r=await make(), a=el('a',{href:URL.createObjectURL(new Blob([r.text],{type:'application/json'})),download:'pretty-dice-debug.json'}); document.body.append(a); a.click(); a.remove(); status.textContent=`Downloaded (${Math.max(1,Math.round(r.bytes/1024))} KB).`; }});
  if(inArtifact) dl.style.display='none';
  return [el('p',null,'Debug info is a copy of your whole bag (designs, sets, characters, the tracker and the roll log) plus the screen you are on, so a problem can be reproduced exactly. Nothing is sent anywhere: it goes only where you paste it.'),
    lab,el('div',{className:'hlp-dbgrow'},copy,dl),status,tbl,
    ...(dbg.trail?[(()=>{ const cb=el('input',{type:'checkbox',id:'dbgtrail',checked:dbg.trail.on,onchange:()=>{ dbg.trail.set(cb.checked); tcount.textContent=cb.checked?' (recording)':''; }}), tcount=el('small',null,dbg.trail.on?' (recording)':''); return el('label',{className:'hlp-dbgrow'},cb,' Keep a step trail for this session',tcount); })()]:[]),
    ...(dbg.load?[el('h3',null,'Load debug info'),el('p',null,'Paste debug info from a bug report to open it in a sandbox: the page reloads with that bag and screen, and your own bag is not touched. Exit puts you back.'),(()=>{ const ta=el('textarea',{id:'dbgpaste',rows:4,placeholder:'Paste debug info here',spellcheck:false}), go=el('button',{type:'button',id:'dbgload',className:'btn',textContent:'Load in a sandbox',onclick:async()=>{ try{ await dbg.load(ta.value); }catch(e){ st2.textContent=e.message; } }}), st2=el('p',{className:'hlp-dbgstat',role:'status'}); return el('div',null,ta,el('div',{className:'hlp-dbgrow'},go),st2); })()]:[]),
    el('p',{className:'hlp-hint'},'This includes secret rolls and notes. Names are replaced when Anonymize is on; other text you typed is not reworded.')];
}

function aboutSection(){
  const lic=PACK_SRD51.license||{}, groups=[...new Set(CREDITS.map(c=>c.group))];
  const line=c=>el('li',null,el('b',null,c.name),` by ${c.by}. ${c.license}.`,...(c.url?[' ',el('a',{href:c.url,target:'_blank',rel:'noopener',textContent:'Source'})]:[]));
  return [el('h3',null,`${APP_NAME} ${APP_VERSION}`),el('p',null,APP_BLURB),
    el('h3',null,'Rules text'),el('p',null,lic.attribution||''),...(lic.url?[el('p',null,el('a',{href:lic.url,target:'_blank',rel:'noopener',textContent:`${lic.name} licence`}))]:[]),
    ...groups.flatMap(g=>[el('h3',null,g),el('ul',{className:'hlp-credits'},...CREDITS.filter(c=>c.group===g).map(line))]),
    el('h3',null,'Glyph packs'),el('ul',{className:'hlp-credits'},...PACK_LIST.map(p=>el('li',null,el('b',null,p.name),`: ${p.credit}`)))];
}

/* The New! tab: the current release (short descriptions, each with an optional Show me link) and, below it, the notes of earlier releases. Screenshots come later. */
function newSection(go,close){
  const [cur,...older]=RELEASES, out=[el('h3',null,'New in '+cur.ver)];
  for(const it of cur.items){ const row=el('div',{className:'hlp-new'},el('h4',null,it.title),el('p',null,it.text));
    if(it.go&&go){ const msg=el('p',{className:'hlp-nomsg',hidden:true,role:'status'}), btn=el('button',{type:'button',className:'hlp-show',textContent:'Show me'});
      btn.onclick=async()=>{ msg.hidden=true; btn.disabled=true; let r; try{ r=await go(it.go); }catch(e){ r={ok:false,reason:'Something went wrong: '+(e&&e.message||e)}; } btn.disabled=false;
        if(r&&r.ok){ close(r.say); } else { msg.textContent="Can't show this right now. "+((r&&r.reason)||''); msg.hidden=false; } };
      row.append(btn,msg); }
    out.push(row); }
  out.push(el('h3',null,'Earlier releases'));
  for(const rel of older) out.push(el('div',{className:'hlp-old'},el('h4',null,rel.ver),el('ul',null,...rel.items.map(it=>el('li',null,el('b',null,it.title+'. '),it.text)))));
  return out;
}
function sections(go,close,dbg){
  return [
    ['new','New!',newSection(go,close)],
    ['roll','Rolling dice',[el('p',null,'Type a roll in the dock box and press Roll (or press R), or tap a preset chip. The Table tab sets up the dice; the Log tab keeps the history.'),
      el('h3',null,'Roll grammar'),dl(GRAMMAR),
      el('h3',null,'Examples'),el('table',{className:'hlp-ex'},...EXAMPLES.map(x=>el('tr',null,el('td',null,el('code',null,x.code)),el('td',null,x.says))))]],
    ['faces','Custom faces and packs',[el('p',null,'A face block goes right after the dice: 5d12{noto#1}. It replaces the numbers with pictures. The roll result reads as the glyph names.'),dl([['{noto}','Pack name: the faces in pack order (the small numbers below). Join packs with &: {noto&memes}.'],['#3','Shuffle seed: the same text gives the same scrambled faces on every device.'],[';same','After the pack: every die gets the same faces, e.g. {noto#1;same}.'],['{"Yes","No"}','Words instead of pictures: quoted labels, up to 32 characters, up to 20 of them. d6{"a","b"*2} puts b on two faces.'],['d3~d6{"Red","Green","Blue sky"}','A cube with three words, each on two faces. The word is the result.'],['d6{"a","b"*2=7}','*2 puts b on two faces, =7 makes b count 7 in the total. Faces you do not list keep their numbers.'],['d20{"Yes","No",...}','Up to 20 answers on a d20: a magic 8-ball. Quotes keep spaces and commas in a label.'],['{"a","b";fixed}','Add ;fixed to a word list so every word on the die is set at the size of the smallest one. The default is ;variable (you can write it): each word is sized to fill its own face.'],
      ['magic8','Type magic8 in the roll box for the classic 20-answer 8-ball (a d20 with the 20 answers on its faces). 3magic8 rolls three; it combines with other dice, e.g. d6+magic8.'],['Limits','Words and packs work on every die except d%. You type the list, and a word die saves as a bag set like any other. Words fit every die shape; long answers get small on small faces. Any script works if your device has a font for it (Cyrillic, Greek, Hebrew, Arabic, Chinese, Japanese, Thai, emoji); long unspaced text wraps between words. Reroll (r) does not combine with custom faces.']]),
      el('h3',null,'Glyph packs'),el('p',null,'Small numbers are the position in the pack (what {noto[12]} picks).'),...PACK_LIST.flatMap(p=>[el('h4',null,`${p.id}: ${p.name} (${p.count} glyphs)`),packGrid(p.id)]),
      el('p',null,'Natural 20 / natural 1 effects are off for a glyph d20: its faces are not numbers.')]],
    ['keys','Keys and gestures',[el('h3',null,'Keyboard'),dl(KEYS),el('h3',null,'Mouse and touch'),dl(MOUSE)]],
    ['table','Table settings',[dl(TABLE),el('p',null,'More dice (under the shape buttons) opens a two-column picker: sides on the left, variants on the right. Tap selects; double-click or long press adds one to the formula.')]],
    ['about','About and credits',aboutSection()],
    ['debug','Debug',debugSection(dbg)],
  ];
}

export function mountHelp(opts={}){
  let box=null, last=null, say=null, sayT=0;
  const closeWithNote=text=>{ api.close(); if(!text) return; if(!say){ say=el('div',{className:'hlp-say',role:'status'}); document.body.append(say); } say.textContent=text; say.hidden=false; clearTimeout(sayT); sayT=setTimeout(()=>{ say.hidden=true; },7000); };   // Show me: Help steps aside and a short note says what you are looking at
  const build=()=>{
    const secs=sections(opts.go,closeWithNote,opts.debug), nav=el('nav',{className:'hlp-nav',role:'tablist','aria-label':'Help topics'}), body=el('div',{className:'hlp-body',tabIndex:0});
    const show=id=>{ for(const b of nav.children) { const on=b.dataset.id===id; b.classList.toggle('on',on); b.setAttribute('aria-selected',String(on)); } body.replaceChildren(...secs.find(s=>s[0]===id)[2]); body.scrollTop=0; if(api.onTab) api.onTab(id); };
    for(const [id,title] of secs) nav.append(el('button',{type:'button',role:'tab',textContent:title,onclick:()=>show(id)},)), nav.lastChild.dataset.id=id;
    const close=el('button',{type:'button',className:'hlp-x','aria-label':'Close help',textContent:'×',onclick:()=>api.close()});
    box=el('div',{id:'help',hidden:true},el('div',{className:'hlp-box',role:'dialog','aria-modal':'true','aria-labelledby':'hlp-t'},el('div',{className:'hlp-head'},el('b',{id:'hlp-t',textContent:'Help'}),el('span',{className:'hlp-k',textContent:'F1'}),close),el('div',{className:'hlp-main'},nav,body)));
    box.addEventListener('pointerdown',e=>{ if(e.target===box) api.close(); });
    box.show=show; document.body.append(box); show('roll');
  };
  const api={
    get isOpen(){ return !!box&&!box.hidden; },
    open(id){ if(!box) build(); if(id) box.show(id); last=document.activeElement; box.hidden=false; box.querySelector('.hlp-x').focus(); },
    close(){ if(!box||box.hidden) return; box.hidden=true; if(last&&last.focus) last.focus(); },
    toggle(){ api.isOpen?api.close():api.open(); },
  };
  addEventListener('keydown',e=>{ if(e.key==='F1'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){ e.preventDefault(); api.toggle(); } else if(e.key==='Escape'&&api.isOpen){ e.preventDefault(); e.stopPropagation(); api.close(); } },true);
  return api;
}
