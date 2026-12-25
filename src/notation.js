// Roll notation: parse and format a roll, draw a term, keep, reroll, the text of an item (PD-475, moved out of main.js so play.html can roll without the 3D code).
// What needs the shape registry, the face packs or the bag is handed to createNotation(); everything else is plain.
import { splitBlocks } from './notation-split.js';
import { STAT_NAMES } from './characters.js';
import { range } from './rand.js';

/* A design in notation is written @id with its dashes as underscores (d20@amethyst_2), because a dash in the text means minus. */
export const designRef=id=>id.replace(/-/g,'_');
export const keepTxt=t=>t.keep?`k${t.keep.mode}${t.keep.n}`:'';
export const rerollTxt=t=>t.reroll?`r${t.reroll.repeat?'r':''}${t.reroll.op==='='?'':t.reroll.op}${t.reroll.v}`:'';   // normal form puts r before any keep: 2d20r1kh1
export const rerollHit=(r,v)=>r.op==='<'?v<r.v:r.op==='<='?v<=r.v:r.op==='>'?v>r.v:r.op==='>='?v>=r.v:v===r.v;
/* PD-142.42.1 per-die reroll: each die matching the condition is re-evaluated ONCE (the new value stands) before keep/drop; draw() supplies the new value. Returns the final values and the originals (undefined where a die kept its value). */
export function applyReroll(vals,t,draw){ const orig=[]; if(!t.reroll&&!t.min) return {vals,orig}; const out=vals.map((v,i)=>{ if(!t.reroll||!rerollHit(t.reroll,v)) return v; let chain=String(v), cur=draw(i,v); if(t.reroll.repeat) for(let n=1;n<RR_CAP&&rerollHit(t.reroll,cur);n++){ chain+='→'+cur; cur=draw(i,cur); } orig[i]=chain===String(v)?v:chain; return cur; }); return minDie(out,orig,t); }   // rr: keep throwing while the die matches (at most RR_CAP throws); orig is the chain of discarded values, 1→3
/* slice 2: a floor per die (m2): applied after any reroll; the first value shows as 1→2 */
export function minDie(vals,orig,t){ if(!t.min) return {vals,orig}; const o=orig.slice(); return {vals:vals.map((v,i)=>{ if(v<t.min){ if(o[i]===undefined) o[i]=v; return t.min; } return v; }),orig:o}; }
export const sgn=t=>t.neg?-1:1;
export const RR_CAP=100;
export const dieTxt=(v,o)=>o!==undefined?`${o}→${v}`:v;
/* the values of one term in a simulated roll (quick roll / group): rerolls come from the same stream, after the first throw of the term */
export function drawTerm(t,rnd,again=rnd){ const raw=[]; for(let i=0;i<t.count;i++) raw.push(1+Math.floor(rnd()*t.sides)); return applyReroll(raw,t,()=>1+Math.floor(again()*t.sides)); }
export const minTxt=t=>t.min?`m${t.min}`:'';
/* keep-highest / keep-lowest (PD-142.2): the dice that count and the ones set aside; ties keep the earlier die */
export function keepSum(vals,keep){ const idx=vals.map((_,i)=>i); if(keep&&keep.n<vals.length) idx.sort((a,b)=>keep.mode==='h'?vals[b]-vals[a]||a-b:vals[a]-vals[b]||a-b);
  const kept=new Set(keep&&keep.n<vals.length?idx.slice(0,keep.n):idx); return {sum:vals.reduce((a,v,i)=>a+(kept.has(i)?v:0),0),kept}; }
export const hasFaceVals=rows=>rows.some(row=>row.some(g=>g&&g.value!==undefined));
export const dieName=t=>`d${t===100?'%':t}`;
const STAT_RE=new RegExp('^(-?)('+STAT_NAMES.join('|')+')$');
/* a group roll (PD-142.14.1.2): the same terms rolled N separate times, each with the modifier added; one line per roll */
export function groupLine(terms,mod,vals,n,origs=[]){ const ks=terms.map((t,i)=>keepSum(vals[i],t.keep)), total=ks.reduce((a,k,i)=>a+sgn(terms[i])*k.sum,0)+mod;
  const parts=terms.map((t,i)=>vals[i].map((v,j)=>{ const s=dieTxt(v,(origs[i]||[])[j]); return ks[i].kept.has(j)?s:`(${s})`; }).join('+')).map((x,i)=>terms[i].neg?'−'+x:x).join(' + ');
  return {total,item:{sides:terms[0].sides,design:terms[0].design,text:`#${n}: ${parts}${mod?` ${mod>0?'+':'−'} ${Math.abs(mod)}`:''}${vals.flat().length>1||mod?' = '+total:''}`}}; }
export function rollGroup(terms,mod,group,rnd){ const totals=[], items=[];
  for(let g=0;g<group;g++){ const dr=terms.map(t=>drawTerm(t,rnd)), vals=dr.map(d=>d.vals), l=groupLine(terms,mod,vals,g+1,dr.map(d=>d.orig)); totals.push(l.total); items.push(l.item); }
  return {totals,items}; }

/** env: {SIDES, MAXDICE, SIDE_LIST, nearSides, supported(), defaultVariant(sides), resolveVariant(sides, name), registerRound, mappedTag(id), findDesign(ref), strict(), MAGIC_8_BODY, isMagic8, fmtFaces, parseFaceBlock, listError, dealError, dealTerms, faceName} */
export function createNotation(env){
  const { SIDES, MAXDICE, SIDE_LIST, nearSides, supported, defaultVariant, resolveVariant, registerRound, mappedTag, findDesign, strict: hasBag, MAGIC_8_BODY, isMagic8, fmtFaces, parseFaceBlock, listError, dealError, dealTerms, faceName } = env;
/* "4d6 + 6d10@bone + 3" -> {terms:[{count,sides,design?}], mod}. strict: an @design that is not in the bag is an error (typed text); stored text just drops it. */
function parseNotation(str,strict=false,opts){   /* opts.stats: allow character stat names (+dex, -str, +prof, +level) and return them as stats:[{name,sign}] for resolveRoll; without it a stat name is an error, so no other caller can drop one silently */
  const terms=[], stats=[]; let mod=0, n=0, group=1, note=null;
  const sp=splitBlocks(str); if(sp.error) return {error:sp.error}; str=sp.text; const blocks=sp.blocks;
  str=str.replace(/(?<![a-z0-9])(\d*)magic[ _-]?8(?![a-z0-9])/gi,(m,c)=>{ blocks.push(MAGIC_8_BODY); return c+'d20{'+(blocks.length-1)+'}'; });   /* owner 2026-12-15: typing magic8 (or 3magic8) is the 20-answer d20 (faces.js MAGIC_8); the face blocks are already set aside, so a quoted label "magic8" is untouched */   /* PD-294.1: face blocks {...} (case, spaces and quoted labels) are set aside before the text is lower-cased and split */
  { const gm=String(str).toLowerCase().match(/^\s*(\d+)\s*[x×]\s*(.*)$/); if(gm){ group=+gm[1]; str=gm[2]; if(group<2) return {error:'A group needs 2 or more rolls, e.g. 4x d20+2'}; } }   /* PD-142.14.1.2: "4x d20+2" = four separate rolls of d20+2 */
  { const am=String(str).toLowerCase().match(/^(.*[+-]\s*\d+)\s*(adv|dis)\s*$/); if(am&&/(^|[^\d])d20(?!\d)/.test(am[1])) str=am[1].replace(/(^|[^\d])d20(?!\d)/,'$1d20'+am[2]); }   /* PD-142.14.2.1.1: "d20+5 adv" = "d20adv+5" */
  const toks=String(str).toLowerCase().replace(/\s+/g,'').replace(/-/g,'+-').split('+').filter(Boolean);
  if(!toks.length) return {error:'Enter some dice, e.g. 4d6+2d10+3'};
  for(let t of toks){
    let m, reroll=null, vname=null, neg=false, minv=0;
    if(/^-\d*d/.test(t)){ neg=true; t=t.slice(1); }   /* slice 2: a signed die, -1d4 (Bane, a penalty die) subtracts its total */
    if(/^\d*rd12(?!\d)/.test(t)){ t=t.replace(/^(\d*)rd12/,'$1d12'); vname='rhombic'; }   /* rd12 = d12~rhombic (old name, keeps working) */
    { const vm=t.match(/^(\d*d(?:\d+|%))[~#]([a-z0-9]+?(?:=[a-z0-9.]*)?)(?=@|\{|$)/); if(vm){ if(vname) return {error:'Give one ~variant per die (rd12 already means d12~rhombic)'}; vname=vm[2]; t=vm[1]+t.slice(vm[0].length); } }   /* ~variant straight after dN: d7~long, d7~long@bone */
    { const hi=t.search(/[{@~]/), head=hi<0?t:t.slice(0,hi), tail=hi<0?'':t.slice(hi), mm=head.match(/m(\d+)(?!\d)/); if(mm&&/^\d*d(\d+|%)/.test(head)){ minv=+mm[1]; if(minv<2) return {error:'m needs 2 or more, e.g. 2d6m2'}; t=head.replace(mm[0],'')+tail; } }   /* slice 2: m2 = no die counts below 2 (a floor, like Elemental Adept) */
    { const hi=t.search(/[{@~]/), head=hi<0?t:t.slice(0,hi), tail=hi<0?'':t.slice(hi), rm=head.match(/r([ro])?(<=|>=|<|>)?(\d*)(?!\d)/);   /* ro = r (Roll20's spelling of reroll once); it prints back as r */   /* PD-142.42.1: r1 r<N r<=N r>N r>=N, once per die, before keep/drop; may sit before or after kh/kl/adv */
      if(rm&&/^\d*d(\d+|%)/.test(head)){ if(rm[3]==='') return {error:'r needs a number, e.g. d20r1 or 4d6r<=2 (rr keeps rerolling while it matches: 4d6rr1)'}; reroll={op:rm[2]||'=',v:+rm[3],...(rm[1]==='r'?{repeat:true}:{})}; t=head.replace(rm[0],'')+tail; } }
    if((m=t.match(/^(\d*)d(\d+|%)(?:(kh|kl|dh|dl)(\d*)|(adv|dis))?(?:\{([^{}]*)\})?(?:@([a-z0-9_]+))?(?:[~#]([a-z0-9]+(?:=[a-z0-9.]*)?))?$/))){ if(m[8]){ if(vname) return {error:'Give one ~variant per die'}; vname=m[8]; } let count=m[1]===''?1:+m[1]; const sides=m[2]==='%'?100:+m[2]; let design=null, keep=null;
      if(m[5]){ if(count>1||sides!==20) return {error:`"${m[5]}" goes on a single d20, e.g. d20${m[5]}`}; count=2; keep={mode:m[5]==='adv'?'h':'l',n:1}; }   /* PD-142.2: d20adv = 2d20kh1, d20dis = 2d20kl1 */
      else if(m[3]){ const q=m[4]===''?1:+m[4], dropping=m[3][0]==='d', n=dropping?count-q:q;
        if(q<1||n<1||n>count) return {error:dropping?`Can't drop ${q} of ${count} dice`:`Can't keep ${q} of ${count} dice`};
        keep=n===count?null:{mode:(m[3][1]==='h')===!dropping?'h':'l',n}; }   // kh3 keeps the highest 3; dl1 drops the lowest 1 = keeps the highest count-1
      if(m[7]){ const e=findDesign(m[7]); if(e) design=e.id; else if(strict&&hasBag()) return {error:`No design "@${m[7]}" in the bag`}; }
      let faces=null;   /* PD-167: a face block {pack#n!flags} puts glyphs from a pack on the faces (docs/design/custom-set-grammar.md) */
      if(m[6]!==undefined){ if(sides===100) return {error:"Custom faces don't work on d% (two dice); use d10"}; 
        const raw=blocks[+m[6]]; if(raw===undefined) return {error:`Can't read "${t}"`};
        const fb=parseFaceBlock(raw); if(fb.error) return fb; faces=fb.faces; const le=listError(faces,sides); if(le) return {error:le}; }
      if(!(sides in SIDES)&&sides!==100) return {error:sides===1?'d1 is parked (a one-sided die is not available yet); use d2 to d120':sides<1||sides>120?`d${m[2]} is out of range: any N from 2 to 120 works`:`d${m[2]} not supported${nearSides(sides)?' (nearest: '+nearSides(sides)+')':''} (use ${SIDE_LIST()})`};
      let variant=null; if(vname!==null){ const rv=resolveVariant(sides,vname); if(rv.error) return {error:rv.error}; variant=rv.variant===null?defaultVariant(sides):rv.variant; /* ~gem (the die plain dN means) drops to null in resolveVariant: build it as the gem, not the plain barrel (owner: a set of 10d9~gem loaded 10d9~barrel) */ if(rv.note) note=rv.note; if(rv.round) registerRound('d'+sides+'~'+variant); } else if(sides!==100) variant=defaultVariant(sides);   /* plain dN = the gem die only where no natural die exists and its record passes the fairness setting */   /* ~variant: aliases resolve to the canonical name, a default alias (d7~sphere) drops it (src/oddball.js) */
      if(reroll){ if(sides===100) return {error:"Reroll (r) doesn't work on d% (two dice); use d10"}; if(faces) return {error:"Reroll (r) doesn't work with custom faces"};
        const hit=range(1,sides).filter(v=>rerollHit(reroll,v)).length, txt=rerollTxt({reroll}); if(hit===sides) return {error:`${txt} would reroll every face of a d${sides}`}; if(!hit) return {error:`${txt} never matches a face of a d${sides}`}; }
      if(count<1) return {error:'Dice count must be at least 1'}; n+=count*(sides===100?2:1); terms.push({count,sides,...(neg?{neg:true}:{}),...(minv?{min:minv}:{}),...(design?{design}:{}),...(reroll?{reroll}:{}),...(keep?{keep}:{}),...(faces?{faces}:{}),...(variant?{variant}:{})}); }
    else if(/^-?\d+$/.test(t)) mod+=+t;
    else if((m=t.match(STAT_RE))){ if(!(opts&&opts.stats)) return {error:`${m[2]} needs a character`}; stats.push({name:m[2],sign:m[1]==='-'?-1:1}); }
    else return {error:`Can't read "${t.replace(/\{(\d+)\}/g,(_,i)=>blocks[+i]===undefined?_:'{'+(blocks[+i].includes('"')?blocks[+i]:blocks[+i].toLowerCase().replace(/\s+/g,''))+'}')}"`};   // show the block as typed (lower-cased and unspaced as before, unless it holds quoted labels)
  }
  if(!terms.length) return {error:'Add at least one die'};
  if(n*group>MAXDICE) return {error:`Too many dice (${n*group}); max ${MAXDICE}`};
  { const de=dealError(terms); if(de) return {error:de}; }
  return {terms,mod,...(group>1?{group}:{}),...(note?{note}:{}),...(stats.length?{stats}:{})};
}
const fmtNotation=(terms,mod,group)=>(group>1?group+'x ':'')+terms.map(t=>(t.neg?'-':'')+(t.sides===20&&!t.variant&&!t.keep&&!t.reroll&&isMagic8(t.faces)?(t.count>1?t.count:'')+'magic8':`${t.count}d${t.sides===100?'%':t.sides}${rerollTxt(t)}${minTxt(t)}${keepTxt(t)}${t.variant?'~'+t.variant:''}${t.faces?fmtFaces(t.faces):''}`)+(t.design?'@'+designRef(t.design):'')).join('+').replace(/\+-/g,'-')+(mod?(mod>0?'+':'')+mod:'');
const termTag=t=>t.variant?`~${t.variant}${mappedTag('d'+t.sides+'~'+t.variant)}`:'';   // the die as typed, mapped dice labelled
const keepLine=(t,vals,ks,names,noSum,orig=[])=>`${t.neg?'−':''}${t.count}d${t.sides===100?'%':t.sides}${rerollTxt(t)}${minTxt(t)}${keepTxt(t)}${termTag(t)}${t.src?' ('+t.src+')':''}: ${vals.map((v,i)=>{ const s=names&&names[i]?names[i]+'='+v:dieTxt(v,orig[i]); return ks.kept.has(i)?s:`(${s})`; }).join(names?' + ':'+')}${vals.length>1&&!noSum?' = '+(t.neg?'−':'')+ks.sum:''}`;   // noSum: glyph-only dice have no meaningful total. names: glyph names beside the values (PD-167)
  /* a result without the mat: the dice of {terms, mod, group} drawn from rnd, in the order they always were */
  function quickRoll(st,rnd,again=rnd){   // again: the source of a rerolled die (MD-16: dice thrown by hand give only the first)
    let total=st.mod||0;
    if(st.group>1){ const g=rollGroup(st.terms,st.mod||0,st.group,rnd), shown=g.totals.join(' · ');  return {group:true,total:shown,items:g.items,modText:''}; }
    const dealt=dealTerms(st.terms), glyphOnly=!st.mod&&st.terms.every((t,ti)=>dealt[ti]&&!hasFaceVals(dealt[ti])), items=st.terms.map((t,ti)=>{ const {vals:r0,orig}=drawTerm(t,rnd,again), r=dealt[ti]?r0.map((v,i)=>{ const g=dealt[ti][i][v-1]; return g&&g.value!==undefined?g.value:v; }):r0;   /* a face's own value (list item =7) replaces its index in the total */ const ks=keepSum(r,t.keep); total+=sgn(t)*ks.sum; return {sides:t.sides,design:t.design,text:keepLine({count:t.count,sides:t.sides,keep:t.keep,reroll:t.reroll,neg:t.neg,min:t.min,src:t.src},r,ks,dealt[ti]?r0.map((v,i)=>faceName(dealt[ti][i][v-1])):null,glyphOnly,orig).replace(/^\d+d\d+/,m=>t.count+dieName(t.sides))}; });
    const modText=st.mod?`${st.mod>0?'+':''}${st.mod}`:'', detail=items.map(i=>i.text).join('  ·  ')+(modText?'  ·  '+modText:'');
    return {total,items,modText,detail,glyphOnly};
  }
  return { parseNotation, fmtNotation, termTag, keepLine, quickRoll };
}
