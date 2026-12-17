// Custom faces on a dice term (PD-167, docs/design/custom-set-grammar.md slice 1): the face block {pack#n!flags}, its printing, and the seeded deal. Pure ES module, no DOM.
// Model: term.faces = {kind:'deal', packs:[id], seed?:int, dice:'different'|'same', order:'shuffled'|'ordered'}. A face with no explicit value counts as its index (1..n).
import { GLYPH_BY_ID, PACK_LIST, hash32, poolFor } from './story.js';

export const FACE_SIDES=[6,8,12,20];   // dice with a glyph layout (d4 corner numbers, d10 0-9 and d% stay numbers)
export const MAX_SEED=999999;
const PACK_IDS=new Set(PACK_LIST.map(p=>p.id));

export const MAX_LABEL=32;   // caps: characters per word label
export const MAX_ITEMS=20;   // entries in a face list
const RESERVED=new Set(['same','seed','pack','faces','pick']);
/* split on a separator outside quotes and brackets */
function splitTop(s,sep){ const out=[]; let cur='',q=false,d=0; for(const c of s){ if(c==='"') q=!q; else if(!q){ if(c==='['||c==='(') d++; else if(c===']'||c===')') d--; else if(c===sep&&d===0){ out.push(cur); cur=''; continue; } } cur+=c; } out.push(cur); return out; }
/* spaces dropped and letters lower-cased everywhere except inside quotes (a label keeps its case and its spaces); curly quotes read as straight */
const normalise=s=>{ let o='',q=false; for(const c0 of s){ const c=c0==='\u201c'||c0==='\u201d'?'"':c0; if(c==='"'){ q=!q; o+=c; } else o+=q?c:/\s/.test(c)?'':c.toLowerCase(); } return {text:o,open:q}; };
const ITEM=/^(?:"([^"]*)"|([a-z0-9]+)(?::([a-z0-9_-]+)|\[(\d+)(?::(\d+))?\]))(?:\*(\d+))?(?:=(-?\d+))?$/;
const OLD_FLAGS='The old ! flags are gone: !same is now ;same (e.g. {noto#1;same}); !ordered is dropped, leave the seed off for the pack order';
/* one list item -> [{label}|{g}, count, value] entries; a pack slice expands to several */
function parseItem(t){
  const m=ITEM.exec(t); if(!m){
    if(/^[a-z0-9]+(\*\d+)?(=-?\d+)?$/.test(t)) return {error:`Write a label in quotes: "${t.replace(/[*=].*$/,'')}"`};
    if(/^"[^"]*"[=*]/.test(t)&&/=-?\d+\*\d+$/.test(t)) return {error:`Write the count before the value: ${t.replace(/=(-?\d+)\*(\d+)$/,'*$2=$1')}`};
    return {error:`Can't read the face "${t}"; a face is "label", pack[n] or pack:glyph, then *count and =value`}; }
  const count=m[6]===undefined?1:+m[6], value=m[7]===undefined?undefined:+m[7]; if(count<1||count>MAX_ITEMS) return {error:`A face count is 1 to ${MAX_ITEMS}, not ${count}`};
  const tail={count,...(value===undefined?{}:{value})};
  if(m[1]!==undefined){ if(!m[1].trim()) return {error:'A face label can\'t be empty'}; if([...m[1]].length>MAX_LABEL) return {error:`The label "${m[1]}" is ${[...m[1]].length} characters; the most is ${MAX_LABEL}`}; return {items:[{label:m[1],...tail}]}; }
  if(!PACK_IDS.has(m[2])) return {error:`No glyph pack "${m[2]}"`};
  if(m[3]!==undefined){ const g=GLYPH_BY_ID.get(m[2]+':'+m[3]); if(!g) return {error:`No glyph "${m[2]}:${m[3]}"`}; return {items:[{g:g.id,...tail}]}; }
  const pool=poolFor([m[2]]), a=+m[4], b=m[5]===undefined?a:+m[5];
  if(a<1||b>pool.length||b<a) return {error:`${m[2]} has glyphs 1 to ${pool.length}; ${m[5]===undefined?`[${a}]`:`[${a}:${b}]`} is out of range`};
  return {items:pool.slice(a-1,b).map(g=>({g:g.id,...tail}))};
}
function parseList(src){
  const items=[]; for(const t of splitTop(src,',')){ const r=parseItem(t); if(r.error) return r; items.push(...r.items); }
  if(items.length>MAX_ITEMS) return {error:`A face list holds at most ${MAX_ITEMS} entries (${items.length} given)`};
  return {faces:{kind:'list',items,dice:'same'}};
}
/* The face block body as typed (between the braces) -> {faces} or {error}. See docs/design/custom-set-grammar.md, "face block v2". */
export function parseFaceBlock(raw){
  const n=normalise(raw); if(n.open) return {error:'A quote in the face block is not closed (every " needs a closing ")'};
  const clauses=splitTop(n.text,';'), head=clauses[0], opts=clauses.slice(1);
  if(/![a-z]/.test(head.replace(/"[^"]*"/g,'')) || opts.some(o=>/^![a-z]/.test(o))) return {error:OLD_FLAGS};
  let faces=null, pick=null, seed, same=false, fixed=false, variable=false, fullPack=null;
  const mfull=/^(pack|faces)=(.*)$/.exec(head);
  if(mfull&&mfull[1]==='faces'){ const mm=/^\[(.*)\]$/.exec(mfull[2]); if(!mm) return {error:'faces= takes a list in square brackets: faces=["a","b"]'}; const r=parseList(mm[1]); if(r.error) return r; faces=r.faces; }
  else {
    const src=mfull?mfull[2]:head, mp=/^([a-z0-9]+(?:&[a-z0-9]+)*)(?:#(\d+))?$/.exec(src);
    if(mp){ for(const p of mp[1].split('&')){ if(RESERVED.has(p)) return {error:`"${p}" is a keyword, not a pack name`}; if(!PACK_IDS.has(p)) return {error:`No glyph pack "${p}"`}; }
      fullPack=mp[1].split('&'); if(mp[2]!==undefined) seed=+mp[2]; }
    else if(mfull) return {error:`Can't read pack= "${src}"; write pack=noto or pack=noto&memes`};
    else if(!src) return {error:'The face block is empty; write {noto#1} or {"a","b"}'};
    else { const r=parseList(src); if(r.error) return r; faces=r.faces; }
  }
  for(const o of opts){
    if(o==='same') same=true;
    else if(o==='fixed') fixed=true;   // PD-294.9: every word on the die at the size of the smallest
    else if(o==='variable') variable=true;   // the default, made explicit: each word is sized to fill its own face
    else if(/^seed=\d+$/.test(o)){ if(seed!==undefined) return {error:'The seed is given twice'}; seed=+o.slice(5); }
    else if(/^pick=\[[0-9:]+\]$/.test(o)){ if(!fullPack) return {error:'pick= goes with a pack'}; pick=o.slice(5); }
    else if(!o) return {error:'There is an empty option after ";"'};
    else return {error:`Unknown face option "${o.replace(/^"|"$/g,'')}" (use same, fixed, variable or seed=N)`}; }
  if(fixed&&variable) return {error:'Choose either fixed or variable, not both'};
  if((fixed||variable)&&(fullPack||faces.kind!=='list')) return {error:'fixed and variable go with a label list, e.g. {"Red","Green";fixed}'};
  if(fullPack){
    if(pick){ if(fullPack.length>1) return {error:'pick= takes one pack'}; const r=parseList(`${fullPack[0]}${pick}`); if(r.error) return r; faces=r.faces; }
    else { if(seed!==undefined&&seed>MAX_SEED) return {error:`Seed ${seed} is too large (max ${MAX_SEED})`};
      const uniq=[...new Set(fullPack)], shuffled=seed!==undefined;   // shuffled: pack order never matters; natural order: as written
      return {faces:{kind:'deal',packs:shuffled?uniq.sort():uniq,...(shuffled?{seed}:{}),dice:same?'same':'different',order:shuffled?'shuffled':'ordered'}}; } }
  if(seed!==undefined) return {error:'A seed scrambles a whole pack; it does not go with a face list or pick'};
  return {faces:fixed?{...faces,fixed:true}:faces};
}
/* The normal form: {pack#n} or {"a","b"*2=7,noto:cat}, then ;same when it is not the default. */
const fmtItem=i=>(i.label!==undefined?'"'+i.label+'"':i.g)+(i.count>1?'*'+i.count:'')+(i.value!==undefined?'='+i.value:'');
export const fmtFaces=f=>f.kind==='list'?'{'+f.items.map(fmtItem).join(',')+(f.fixed?';fixed':'')+'}':'{'+f.packs.join('&')+(f.order==='shuffled'?'#'+f.seed:'')+(f.dice==='same'?';same':'')+'}';
/* a face list longer than the die's logical sides -> message, else null */
export const listError=(f,sides)=>{ if(f.kind!=='list') return null; const n=f.items.reduce((a,i)=>a+i.count,0); return n>sides?`${n} faces listed for a d${sides}`:null; };
const dealKey=f=>[f.packs.join('&'),f.seed,f.dice,f.order].join('|');
export const faceName=g=>g?g.name.replace(/[-_]+/g,' '):'';

const ORDERS=new Map();   // deal identity -> glyph pool in dealing order. Stable shuffle: sorted by hash32(seed|glyph id), so a pack that gains a glyph does not reshuffle the rest
function poolOrder(f){
  const k=dealKey(f); let o=ORDERS.get(k); if(o) return o;
  if(f.order==='ordered') o=f.packs.flatMap(p=>poolFor([p]));
  else o=poolFor(f.packs).map(g=>[hash32(`pd-deal1|${f.seed}|${g.id}`),g]).sort((a,b)=>a[0]-b[0]||(a[1].id<b[1].id?-1:1)).map(x=>x[1]);
  if(ORDERS.size>64) ORDERS.clear(); ORDERS.set(k,o); return o;
}
/* terms -> per term (null without faces) an array per physical die of glyph objects, one per face. Terms with the same deal identity share one pool and, in 'different' mode, take consecutive runs in term order, so adding a die at the end keeps the earlier dice. Throws Error when the pool is too small. */
/* a face list -> one glyph object per logical face (unlisted faces get {num:true} number labels). Words are {id:'w:label', name, text}; the id is the label, so equal labels are one face. */
function listFaces(f,sides){
  const row=[]; for(const i of f.items) for(let c=0;c<i.count;c++) row.push(i.label!==undefined?{id:'w:'+i.label,name:i.label,text:i.label,...(i.value!==undefined?{value:i.value}:{})}:{...GLYPH_BY_ID.get(i.g),...(i.value!==undefined?{value:i.value}:{})});
  if(row.length>sides) throw new Error(listError(f,sides));
  while(row.length<sides){ const k=row.length+1; row.push({id:'n:'+k,name:String(k),text:String(k),num:true}); }   // unlisted faces keep their index number, drawn as a one-word label
  return row;
}
export function dealTerms(terms){
  const used=new Map();
  return terms.map(t=>{ const f=t.faces; if(!f) return null; if(f.kind==='list'){ const row=listFaces(f,t.sides); return Array.from({length:t.count},()=>row); } const order=poolOrder(f), k=dealKey(f); let at=used.get(k)||0;
    const dice=Array.from({length:t.count},()=>{
      const start=f.dice==='same'?0:at; if(start+t.sides>order.length) throw new Error('pool too small');
      if(f.dice!=='same') at+=t.sides; return order.slice(start,start+t.sides); });
    used.set(k,at); return dice; });
}
/* null when the set can be dealt, else the owner-facing message ("Set needs 60 faces; noto holds 40") */
export function dealError(terms){
  try{ dealTerms(terms); return null; }catch{
    const need=new Map(); for(const t of terms){ if(!t.faces||t.faces.kind==='list') continue; const k=dealKey(t.faces), n=t.faces.dice==='same'?t.sides:t.count*t.sides; need.set(k,t.faces.dice==='same'?Math.max(need.get(k)||0,n):(need.get(k)||0)+n); }
    const bad=terms.find(t=>t.faces&&t.faces.kind!=='list'&&need.get(dealKey(t.faces))>poolOrder(t.faces).length);
    return `Set needs ${need.get(dealKey(bad.faces))} faces; ${bad.faces.packs.join('&')} holds ${poolOrder(bad.faces).length}${bad.faces.dice==='same'?'':' (use fewer dice or add packs)'}`; }
}

/* The classic 20 Magic 8-Ball answers (10 yes, 5 maybe, 5 no), in the traditional order. Typing magic8 in a formula means this d20 label list (owner 2026-12-15: no visible chip); every label is under the 32 character cap. */
export const MAGIC_8=['It is certain','It is decidedly so','Without a doubt','Yes definitely','You may rely on it','As I see it, yes','Most likely','Outlook good','Yes','Signs point to yes','Reply hazy, try again','Ask again later','Better not tell you now','Cannot predict now','Concentrate and ask again',"Don't count on it",'My reply is no','My sources say no','Outlook not so good','Very doubtful'];
export const MAGIC_8_BODY=MAGIC_8.map(w=>'"'+w+'"').join(',');
export const MAGIC_8_NOTATION='d20{'+MAGIC_8_BODY+'}';
/** Does this face model hold exactly the 20 Magic 8 answers (plain labels)? The printer then writes the alias `magic8`, which the parser expands back (src/main.js parseNotation). */
export const isMagic8=f=>!!f&&f.kind==='list'&&f.items.length===20&&f.items.every((it,i)=>it.label===MAGIC_8[i]&&(it.count||1)===1&&it.value==null);
