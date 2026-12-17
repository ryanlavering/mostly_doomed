// Number atlas: the bump and paint-mask canvases with the face numbers, pips or d4 tip numbers (4.1 factoring step S3).
import * as THREE from 'three';
import { drawFaceInk, ambiguousLabels, UL_GAP, UL_THICK } from './faceink.js';

/* ---------- number atlas (bump + paint mask) ---------- */
const LITE_CLIP=typeof location!=='undefined'&&new URLSearchParams(location.search).has('lite');
export const FONTS={ cinzel:{label:'Cinzel (classic)',css:'Cinzel,Georgia,serif',load:'700 100px Cinzel'}, metamorphous:{label:'Metamorphous (fantasy)',css:'Metamorphous,Georgia,serif',load:'400 100px Metamorphous'},
  uncial:{label:'Uncial Antiqua (runic)',css:'"Uncial Antiqua",Georgia,serif',load:'400 100px "Uncial Antiqua"'}, inter:{label:'Inter (clean sans)',css:'Inter,Arial,sans-serif',load:'800 100px Inter'},
  georgia:{label:'Georgia (serif)',css:'Georgia,serif',load:null}, mono:{label:'Courier (mono)',css:'"Courier New",monospace',load:null} };
export const PIPS={1:[[0,0]],2:[[-1,1],[1,-1]],3:[[-1,1],[0,0],[1,-1]],4:[[-1,1],[1,1],[-1,-1],[1,-1]],5:[[-1,1],[1,1],[0,0],[-1,-1],[1,-1]],6:[[-1,1],[1,1],[-1,0],[1,0],[-1,-1],[1,-1]]};
export const GLYPH_W=.9;   // mirrors GLYPH_W in oddball.js (numeral box width per digit, in cap heights)
export const EDGE_CAP=.52;
export const EDGE_AT=.38;
export const EDGE_STAGGER=.4;   // long dice (layout 'edges'): numeral cap height and its centre, as fractions of the face inradius (the numeral lies across the half-width, top toward its edge)
/** Pip radius in atlas px (pip grid spacing is 70). Size is unchanged (21); the spread was the problem (owner 2026-12-04), so the grid spacing PIP_GAP went 70 -> 56. */
export const PIP_R=21;
export const PIP_GAP=45;   // pip grid spacing in atlas px (was 70, then 56): the pips bled off the edge of a d6; their size was fine
export const LAYOUT_UNIT={tips:80, pips:140, edges:80};                 // atlas px that correspond to one face inradius (geometry scales to match)
// opts.layout: 'edges' -> opts.edges[i] = [{txt,ang}...] numbers near the long edges of face i, tops pointing at the edge (ang degrees in the face's UV basis, 0 = +u); null labels draw blank; 'tips' -> opts.tips[i] = the 3 corner numbers of triangular face i; 'pips' -> labels are 1..6 drawn as dots
/* Dreidel letters (opts.hebrew): the embedded Hebrew subset goes first in the stack: a fancy face (Suez One) with the serif / display fonts, the plain one (DejaVu Sans Bold) with the sans, Georgia and Courier. Other dice keep their font stack untouched (the atlas goldens record it). */
const HE_FANCY=new Set(['cinzel','metamorphous','uncial']), hebrewFont=(F,k,on)=>on?{...F,css:(HE_FANCY.has(k)?'PDHebrewFancy,':'PDHebrew,')+F.css}:F;
export function makeAtlas(N, labels, fontKey, soft, pad2, opts={}){      // pad2: percentile (tens) die prints 00, 10 ... 90
  const cols=Math.ceil(Math.sqrt(N)), rows=Math.ceil(N/cols), F=hebrewFont(FONTS[fontKey]||FONTS.cinzel,fontKey,opts.hebrew), mark=opts.mark||'dot', ul=mark==='underline', amb=opts.amb||ambiguousLabels(labels,pad2);   // opts.mark: 'dot' (default: plain 6 and 9 print "6." "9.", not on the percentile die), 'underline' (ambiguous numbers, faceink.js isAmbiguous, get an underline), 'none'
  let cell=opts.big?384:256;
  if(opts.big&&opts.numSize&&!opts.layout){      // PD-142.38.16: the filigree reaches the face corners (triangle circumradius = 2 x inradius); small print makes the face large in atlas px, so grow the cell until the corner fits
    const m=document.createElement('canvas').getContext('2d'), pxm=labels.some(l=>l!=null&&(pad2?String(l).padStart(2,'0'):String(l)).length>1)?112:136, wt=fontKey==='inter'?800:fontKey==='cinzel'?700:600;
    m.font=`${wt} ${pxm}px ${F.css}`; m.textAlign='center';
    let hd=1; for(const l of labels){ if(l==null) continue; if(l&&typeof l==='object'){ hd=Math.max(hd,80); continue; } const t=(pad2?String(l).padStart(2,'0'):String(l))+(mark==='dot'&&amb.has(pad2?String(l).padStart(2,'0'):String(l))&&(pad2?String(l).padStart(2,'0'):String(l)).length===1?'.':''), b=m.measureText(t); hd=Math.max(hd,Math.hypot(b.actualBoundingBoxLeft+b.actualBoundingBoxRight,b.actualBoundingBoxAscent+b.actualBoundingBoxDescent)/2); }
    const need=2*2.1*hd/opts.numSize;                       // cell side so the farthest corner (2.1 x inradius, a little margin) stays inside
    cell=Math.min(Math.floor(4096/cols), 768, Math.max(384, Math.ceil(need/32)*32)); }
  if(opts.words&&labels.some(l=>l&&l.text)) cell=Math.min(Math.floor(4096/cols),512,Math.max(256,Math.floor(Math.sqrt(WORD_ATLAS_PX/(cols*Math.ceil(labels.length/cols)))/32)*32));   // texture memory (PD-294.5): at most ~4.2 M px per atlas texture (a d20 was 2560x2048, twice), so a 20-face word die is 448 px cells   // Word labels: words need texture resolution; the cell holds the whole face outline
  const ks=opts.shrink||1; if(ks!==1&&!opts.layout) cell=Math.round(cell*ks);   // many-faced oddballs (d120): a smaller cell and print keep the atlas texture small (software GL needed ~40 s for a 2816 px atlas)
  if(opts.layout){
    const kS=opts.layout==='edges'&&opts.shrink||1, kC=opts.layout==='edges'?(opts.cellK||1):1; if(kS!==1||kC!==1) cell=Math.round(cell*kS*kC);   // many-faced read-down dice (tuned d61 and up): half-size cells, numerals and unit scaled to match (a 2560 px atlas took 49 s to boot on software GL)
    const mk=bgc=>{const c=document.createElement('canvas'); c.width=cols*cell; c.height=rows*cell; const g=c.getContext('2d'); g.fillStyle=bgc; g.fillRect(0,0,c.width,c.height); return [c,g];};
    const [bc,bg]=mk('#fff'), [mc,mg]=mk('#000'), weight=fontKey==='inter'?800:fontKey==='cinzel'?700:600, px=72, D=LAYOUT_UNIT.tips*kS*kC, info=[];
    const edgeWeight=weight; let edgePx=px, h8=1;   // edge weight = standard weight and no extra stroke: edge and straddling numerals used to be 25-140% chunkier (stem/cap ratio, see the design doc)
    if(opts.layout==='edges'){ bg.font=`${edgeWeight} 100px ${F.css}`; const m8=bg.measureText('8'); h8=m8.actualBoundingBoxAscent+m8.actualBoundingBoxDescent; edgePx=100*(EDGE_CAP*D)/h8; }
    const pipSpread=Math.pow(Math.min(1,opts.pipK||1),-.35);   // below the default size the pips shrink faster than their spacing: small circles, a little more spread (owner 2026-12-08)
    let fbS=1;
    const edgeItems=(i,items,S,dry)=>{ let need=1; for(const o of (opts.edges&&opts.edges[i])||[]){ const {txt,ang}=o;   // chunky: heavy weight, cap height EDGE_CAP of the face inradius (D px), a stroke on top for weight, centred EDGE_AT of the way to the edge so its outer end stays about 0.22 inradius inside the face edge (room for the stroke and the rounded rim); the two numerals of a face are staggered EDGE_STAGGER inradii along the long axis, one each way; o.r overrides EDGE_AT (0 = centred, no stagger)
          const th=ang*Math.PI/180, centred=o.r===0, t=String(txt);
          // Edge-anchored (owner 2026-12-08): the numeral's TOP stays a fixed distance inside the face edge (object units of the face inradius) whatever the Size, so a bigger numeral grows toward the face centre instead of over the edge, and a smaller one is not pulled in toward the centre. s = the geometry scale numSize/.65 (atlas px per inradius is D/s), kk = edgeK; at the default size this is exactly EDGE_AT.
          const sg=opts.edgeS||1, kk=opts.edgeK||1, ds=sg*kk, top=1-(1-EDGE_AT-EDGE_CAP/2)*(ds<1?ds:1/ds), Dn=centred?0:D*(top/sg-EDGE_CAP*kk/2), st=centred?0:D*EDGE_STAGGER*Math.max(1,ds)/sg*(Math.cos(th)>0?1:-1);   /* above the default size the top moves closer to the edge and the pair spreads wider along the long axis */
          let epx=edgePx*(o.size!==undefined?o.size/EDGE_CAP:1)*(opts.edgeK||1); if(opts.fbCap) epx=100*opts.fbCap/h8; /* in-face (fallback) numerals print at the decals' size: one numeral size per die (owner 2026-12-08, d5 and d7) */ bg.font=`${edgeWeight} ${epx}px ${F.css}`; bg.textAlign='center'; let m=bg.measureText(t);
          if(o.size!==undefined){ const maxW=t.length*GLYPH_W*o.size*D, w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight; if(w>maxW) epx*=maxW/w; }   // clip-safe numerals (oddball.js numBox): a font wider than the model box is shrunk to it
          let ix=o.x!==undefined?D*o.x:Dn*Math.cos(th), iy=o.x!==undefined?-D*o.y:-Dn*Math.sin(th)-st; const irot=-(th-Math.PI/2);
          /* An in-face (fallback) numeral printed at the decals' size (fbCap) grows with the Size slider while its face does not: above the face-vs-edge boundary it crossed the face outline and was cut (d9~gem 6, 7 and 2 from about Size .9, owner 2026-12-09). Fit its measured glyph box inside the face polygon (opts.fbPoly, cell px, y down): first shrink, then slide toward the face centre. */
          if(opts.fbCap&&opts.fbPoly&&opts.fbPoly[i]&&opts.fbPoly[i].length>2){ bg.font=`${edgeWeight} ${epx}px ${F.css}`; const mm=bg.measureText(t), gw=(mm.actualBoundingBoxLeft+mm.actualBoundingBoxRight)/2, gh=(mm.actualBoundingBoxAscent+mm.actualBoundingBoxDescent)/2, P=opts.fbPoly[i], PAD=6, cs=Math.cos(irot), sn=Math.sin(irot); let ar=0; for(let q=0;q<P.length;q++){ const A=P[q], B=P[(q+1)%P.length]; ar+=A[0]*B[1]-B[0]*A[1]; } const sg=ar<0?-1:1;
            const fits=(sc,tt)=>{ const cx=ix*(1-tt), cy=iy*(1-tt); for(const [u,v] of [[-gw,-gh],[gw,-gh],[gw,gh],[-gw,gh]]){ const X=cx+u*sc*cs-v*sc*sn, Y=cy+u*sc*sn+v*sc*cs; for(let q=0;q<P.length;q++){ const A=P[q], B=P[(q+1)%P.length], len=Math.hypot(B[0]-A[0],B[1]-A[1])||1; if(sg*((B[0]-A[0])*(Y-A[1])-(B[1]-A[1])*(X-A[0]))/len<PAD) return false; } } return true; };
            /* an in-face numeral prints at the decals' size, sliding toward the face centre by at most 25% of the inradius (owner 2026-12-10) and shrinking only as much as it must to fit its face */
            const off=Math.hypot(ix,iy)||1, tmax=Math.min(1,.25*D/off); let best=null; for(let sc=S;sc>=.55&&!best;sc-=.03) for(const tt of [0,tmax/3,2*tmax/3,tmax]) if(fits(sc,tt)){ best=[sc,tt]; break; } if(!best) best=[.55,tmax]; need=Math.min(need,best[0]); epx*=best[0]; ix*=1-best[1]; iy*=1-best[1]; }
          if(!dry) items.push({txt:t, x:ix, y:iy, rot:irot, css:F.css, weight:edgeWeight, px:epx, stroke:0, underline:ul&&amb.has(String(t))}); } return need; };
    /* fbS stays 1: shrinking every numeral to the one that fits worst made the whole die halve in size the moment a single numeral fell back to the in-face print (owner 2026-12-10, a jump at d7~gem 1.59 to 1.60). Each in-face numeral shrinks only itself, to fit its face. */
    labels.forEach((lab,i)=>{
      const cx=(i%cols+.5)*cell, cy=(Math.floor(i/cols)+.5)*cell, inf={halfDiag:1,keep:[]}; info.push(inf);
      const items=[]; inf.items=items;                 // (inf.items: the solid export re-draws these at print size) every numeral of this face as {txt,x,y,rot,css,weight,px,stroke,underline} (x,y from the cell centre, y down): drawn by drawFaceInk, which centres each on its INK
      if(opts.layout==='edges'){ edgeItems(i,items,fbS,false); }
      if(opts.layout==='edges'&&opts.decals){ inf.decals=[]; opts.decals.forEach((Dc,di)=>{ const pc=Dc.pieces.find(q=>q.j===i); if(!pc) return;   // straddling numerals (straddle.js): this face's piece of the decal, the glyph drawn through the face's affine map
          bg.font=`${edgeWeight} 100px ${F.css}`; bg.textAlign='center'; const t=String(Dc.txt), k=Dc.h*(opts.numScale||1)*fbS/h8, mt=bg.measureText(t), fs=Math.min(1,t.length*GLYPH_W*Dc.h*(opts.numScale||1)*fbS/((mt.actualBoundingBoxLeft+mt.actualBoundingBoxRight)*k)), m=[pc.w[0]*k,pc.w[1]*k,-pc.w[2]*k,-pc.w[3]*k,pc.w[4],pc.w[5]];
          Dc.ink={css:F.css,weight:edgeWeight,px:100*fs,stroke:0,underline:ul&&amb.has(String(t)),k}; items.push({txt:t,m,clip:pc.clip,...Dc.ink}); pc.m=m; inf.decals.push({k:di,m,clip:pc.clip}); }); }
      else if(opts.layout==='tips'){                       // numbers sit in the corners, their tops pointing at the vertex
        // Size (opts.tipK = numSize/.65): above 1 the geometry scales the cell (g) and the numeral keeps its size in the cell; below 1 the numeral shrinks in the cell (a). The numeral's TOP stays on the vertex axis at a fixed distance from the corner (the corner is 2D from the centre in face units), so a bigger numeral grows toward the face centre instead of off the corner, and a smaller one sits closer to its corner (owner 2026-12-08).
        const kt=opts.tipK||1, g=Math.max(1,kt), a=kt/g; bg.font=`${weight} ${px}px ${F.css}`; const m8=bg.measureText('8'), h1=m8.actualBoundingBoxAscent+m8.actualBoundingBoxDescent, hcap=h1*a, gap=(D-h1/2)*Math.min(1,a), capObj=hcap*g, top=Math.min(1.95*D,Math.max(2*D-gap,capObj)), dist=top/g-hcap/2;   /* once the numeral's bottom would pass the face centre the gap to the corner shrinks instead (the numeral grows toward its corner) */   // gap: the numeral's top-to-corner distance, chosen so size .65 sits exactly where it always did
        for(let k=0;k<3;k++){ const th=(90+120*k)*Math.PI/180; items.push({txt:String(opts.tips[i][k]), x:dist*Math.cos(th), y:-dist*Math.sin(th), rot:-(th-Math.PI/2), css:F.css, weight, px:px*a, stroke:0, underline:ul&&amb.has(String(opts.tips[i][k]))}); } }
      for(const [pass,[g,fill,blur]] of [[bg,'#000',soft],[mg,'#fff',0.6]].entries()){
        g.fillStyle=fill; g.filter=blur?`blur(${blur}px)`:'none';
        if(opts.layout==='pips'){ for(const [px_,py_] of PIPS[lab]||[]){ g.beginPath(); g.arc(cx+px_*PIP_GAP*pipSpread,cy-py_*PIP_GAP*pipSpread,PIP_R,0,7); g.fill(); } }
        else { const keep=drawFaceInk(g,cx,cy,items,fill,cell); if(pass===0) inf.keep=keep; }
        g.filter='none';
      }
    });
    const tex=c=>{const t=new THREE.CanvasTexture(c); t.anisotropy=8; return t;};
    return {bump:tex(bc), mask:tex(mc), cols, rows, cell, info, layout:opts.layout, unit:D, decals:opts.decals||null};
  }
  const mk=(bg)=>{const c=document.createElement('canvas'); c.width=cols*cell; c.height=rows*cell; const g=c.getContext('2d'); g.fillStyle=bg; g.fillRect(0,0,c.width,c.height); return [c,g];};
  const [bc,bg]=mk('#fff'), [mc,mg]=mk('#000'), info=[];
  const show=l=>pad2?String(l).padStart(2,'0'):String(l), px=(labels.some(l=>l!=null&&show(l).length>1)?112:136)*ks, weight=fontKey==='inter'?800:fontKey==='cinzel'?(ks<1?800:700):600;
  const wplan=opts.words&&labels.some(l=>l&&l.text)?planWords(labels,opts.words,cell,F.css,weight,px):null;
  labels.forEach((lab,i)=>{
    const cx=(i%cols+.5)*cell, cy=(Math.floor(i/cols)+.5)*cell;
    if(lab==null){ info.push({halfDiag:1}); return; }      // a void face (oddball dice) stays blank
    if(lab&&typeof lab==='object'&&lab.text&&wplan&&wplan[i]){            // Word labels: placed by the polygon fit (wplan), one font size for the whole die
      const pl=wplan[i], inf={halfDiag:wplan.Hw,keep:[]}; info.push(inf); inf.items=pl.items;
      for(const [pass,[g,fill,blur]] of [[bg,'#000',soft],[mg,'#fff',0.6]].entries()){ g.filter=blur?`blur(${blur}px)`:'none'; const keep=drawFaceInk(g,cx,cy,pl.items,fill,cell); if(pass===0) inf.keep=keep; g.filter='none'; }
      return; }
    if(lab&&typeof lab==='object'&&lab.text){            // Word labels (face grammar v2): a text label {id,text} is fitted to the face box (one line, or two split at a space) and drawn like a numeral
      const side=px*1.5, R=px*1.0, ref=100; mg.font=`${weight} ${ref}px ${F.css}`; mg.textAlign='center';   // R: radius of the circle the whole text block must fit in (a triangle face's incircle is the tight case)
      const cap=(()=>{ const m=mg.measureText('H'); return m.actualBoundingBoxAscent+m.actualBoundingBoxDescent; })(), wid=t=>{ const m=mg.measureText(t); return m.actualBoundingBoxLeft+m.actualBoundingBoxRight; };
      const words=String(lab.text).split(' ').filter(Boolean), cands=[];
      const splits=(from,k)=>{ if(k===1) return [[words.slice(from).join(' ')]]; const out=[]; for(let e=from+1;e<=words.length-(k-1);e++) for(const rest of splits(e,k-1)) out.push([words.slice(from,e).join(' '),...rest]); return out; };
      for(let k=1;k<=Math.min(3,words.length);k++){ let best=null; for(const ls of splits(0,k)){ const w=Math.max(...ls.map(wid)); if(!best||w<best.w) best={w,ls}; } cands.push(best.ls); }
      let pick=null; for(const ls of cands){ const w=Math.max(...ls.map(wid)), step=cap*1.35, h=cap+(ls.length-1)*step, f=Math.min(px*1.5/ref,R/Math.hypot(w*1.15/2,h/2)); if(!pick||f>pick.f*1.02) pick={ls,f,step,w,h}; }
      const fpx=ref*pick.f, step=pick.step*pick.f, items=pick.ls.map((t,j)=>({txt:t,x:0,y:(j-(pick.ls.length-1)/2)*step,rot:0,css:F.css,weight,px:fpx,stroke:0,underline:false}));
      const inf={halfDiag:Math.hypot(pick.w*pick.f*1.15/2,pick.h*pick.f/2),keep:[]}; info.push(inf); inf.items=items;
      for(const [pass,[g,fill,blur]] of [[bg,'#000',soft],[mg,'#fff',0.6]].entries()){ g.filter=blur?`blur(${blur}px)`:'none'; const keep=drawFaceInk(g,cx,cy,items,fill,cell); if(pass===0) inf.keep=keep; g.filter='none'; }
      return; }
    if(lab&&typeof lab==='object'&&lab.path){            // story dice (PD-160): a glyph label {id,path} is a 100x100 SVG path painted like a numeral (same bump and mask passes)
      /* the stroke after the fill adds a little weight: thin outline glyphs have to read at phone size */ const [vx,vy,gw,gh]=(lab.vb||'0 0 100 100').split(/[ ,]+/).map(Number), side=px*1.5, kk=side/Math.max(gw,gh), p2=lab._p2||(lab._p2=new Path2D(lab.path)); info.push({halfDiag:Math.hypot(side,side)/2});
      for(const [g,fill,blur] of [[bg,'#000',soft],[mg,'#fff',0.6]]){ g.save(); if(LITE_CLIP){ g.beginPath(); g.rect(cx-cell/2-8,cy-cell/2-8,cell+16,cell+16); g.clip(); } /* ?lite only (test-only profile): clipped to its cell, the blur's temporary layer is cell-sized instead of atlas-sized (seconds per build in software rendering). Not for production: it changes a few blur-edge values by 1 level, so the real render path is untouched */ g.fillStyle=fill; g.filter=blur?`blur(${blur}px)`:'none'; g.translate(cx-side/2+(side-gw*kk)/2,cy-side/2+(side-gh*kk)/2); g.scale(kk,kk); g.translate(-vx,-vy); g.fill(p2,'nonzero'); g.lineJoin='round'; g.lineWidth=Math.max(gw,gh)*.035; g.strokeStyle=fill; g.stroke(p2); g.restore(); g.filter='none'; }
      return; }
    const isA=amb.has(show(lab)), one=show(lab).length===1, ulA=isA&&(ul||(mark==='dot'&&!one)), txt=show(lab)+(mark==='dot'&&isA&&one?'.':'');   // dot mode: a one-digit 6/9 gets the dot, a longer label (18/81, 69/96) gets the underline
    mg.font=`${weight} ${px}px ${F.css}`; mg.textAlign='center'; const m=mg.measureText(txt);   // align must be set before measuring or the first label is off-centre
    const w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight, h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent, hu=h/2+(ulA?(UL_GAP+UL_THICK)*h:0);
    const inf={halfDiag:Math.hypot(w/2,hu),keep:[]}; info.push(inf);            // text box half-diagonal in atlas px (underline included), used to fit it inside the face
    const items=[{txt,x:0,y:0,rot:0,css:F.css,weight,px,stroke:0,underline:ulA}]; inf.items=items;
    for(const [pass,[g,fill,blur]] of [[bg,'#000',soft],[mg,'#fff',0.6]].entries()){
      g.filter=blur?`blur(${blur}px)`:'none'; const keep=drawFaceInk(g,cx,cy,items,fill,cell); if(pass===0) inf.keep=keep;
      g.filter='none';
    }
  });
  const tex=c=>{const t=new THREE.CanvasTexture(c); t.anisotropy=8; return t;};
  return {bump:tex(bc), mask:tex(mc), cols, rows, cell, info, shrink:ks!==1?ks:0};
}


/* Word labels (face grammar v2): lay every word label out inside its own face outline. Atlas px per object unit is k_i = Hw/(numSize*r_i), because the geometry scales a label by numSize*r/maxHD and every word reports halfDiag = Hw. One font size for the whole die: the largest size at which the worst word still fits its face. Returns plan[i] = {items} (+ plan.Hw), or null without face frames. */
const WORD_ATLAS_PX=2048*2048;
function planWords(labels,W,cell,css,weight,px0){
  const fr=W.frames; if(!fr||fr.length<labels.length) return null;
  const g=document.createElement('canvas').getContext('2d'), ref=100; g.font=`${weight} ${ref}px ${css}`; g.textAlign='center';
  const ink=t=>{ const m=g.measureText(t); return {w:m.actualBoundingBoxLeft+m.actualBoundingBoxRight,h:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent}; };
  const cap=ink('H').h, rho=Math.max(...fr.filter((f,i)=>labels[i]&&labels[i].text).map(f=>f.rho)),   /* only faces that carry a word: the tiny unlabelled filler facets of a barrel have rho 13 and would shrink every word to 5 px */ Hw=W.numSize*cell*.47/rho, sReg=Math.min(1.5,W.numSize/.65)*(1-(W.panel||0));   /* Size above the default now grows words (up to 1.5x the face outline); below it shrinks them */
  const half=cell/2-3, fmaxS=px0*1.2*Math.max(1,Math.min(1.5,W.numSize/.65))/ref;
  /* Scripts written without spaces (Chinese, Japanese, Thai): the line breaks go between words the browser's segmenter finds, joined with nothing, so a long phrase can take two or three lines like spaced text does. */
  const NOSPACE=/[\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]/, tokensOf=text=>{ if(NOSPACE.test(text)&&typeof Intl!=='undefined'&&Intl.Segmenter){ const out=[]; for(const sg of new Intl.Segmenter(undefined,{granularity:'word'}).segment(text)){ if(!sg.isWordLike&&out.length&&!/^\s+$/.test(sg.segment)) out[out.length-1]+=sg.segment; else if(!/^\s+$/.test(sg.segment)) out.push(sg.segment); } if(out.length) return {words:out,join:''}; } return {words:String(text).split(' ').filter(Boolean),join:' '}; };
  const splitsOf=(words,join=' ')=>{ const out=[]; const rec=(from,k,acc)=>{ if(k===1){ out.push([...acc,words.slice(from).join(join)]); return; } for(let e=from+1;e<=words.length-(k-1);e++) rec(e,k-1,[...acc,words.slice(from,e).join(join)]); }; for(let k=1;k<=Math.min(3,words.length);k++) rec(0,k,[]); return out; };
  const prep=labels.map((lab,i)=>{ if(!(lab&&lab.text)) return null; const f=fr[i], k=Hw/(W.numSize*f.r), mg=(f.R*(W.axis?.4:1)+.07*f.r)*k;
    const edges=f.edges.map(([nx,ny,c])=>[nx,ny,c*k*sReg-mg]);
    const tk=tokensOf(String(lab.text)), cands=splitsOf(tk.words,tk.join).map(ls=>({ls,m:ls.map(ink)}));
    return {edges,cands}; });
  /* does the block of lines (ink boxes scaled by fs) fit with its centre at (cx,cy)? returns the slack in px (>=0 fits) */
  const slackAt=(pr,c,fs,cx,cy)=>{ const K=c.ls.length, step=cap*1.35*fs; let sl=1e9;
    for(let j=0;j<K;j++){ const y=cy+((K-1)/2-j)*step, w=c.m[j].w*fs/2, h=c.m[j].h*fs/2;
      for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){ const x=cx+sx*w, yy=y+sy*h; sl=Math.min(sl,half-Math.abs(x),half-Math.abs(yy)); for(const [nx,ny,cc] of pr.edges) sl=Math.min(sl,cc-(nx*x+ny*yy)); } }
    return sl; };
  const bestPos=(pr,c,fs)=>{ let best={sl:-1e9,x:0,y:0}; const st=cell/16;
    for(let x=-half;x<=half;x+=st) for(let y=-half;y<=half;y+=st){ const sl=slackAt(pr,c,fs,x,y); if(sl>best.sl) best={sl,x,y}; }
    for(let d=st/2;d>=.5;d/=2){ for(let it=0;it<40;it++){ let moved=false; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){ const sl=slackAt(pr,c,fs,best.x+dx*d,best.y+dy*d); if(sl>best.sl+1e-9){ best={sl,x:best.x+dx*d,y:best.y+dy*d}; moved=true; } } if(!moved) break; } }   // converge at each step size: the slack is concave, so this climbs to its peak (a single pass undershot the true maximum size)
    return best; };
  /* Size and wrap are settled; now sit as close to the face centre (0,0) as the outline allows. The feasible centres form a convex set (every constraint is linear in the block centre), so: take the feasible grid point nearest the centre, then slide it toward the centre in shrinking steps while it stays feasible. */
  const nearest=(pr,c,fs)=>{ const st=cell/32, N=Math.floor(half/st); let best=null;
    for(let i=-N;i<=N;i++) for(let j=-N;j<=N;j++){ const x=i*st, y=j*st; if(slackAt(pr,c,fs,x,y)>=0){ const d=Math.hypot(x,y); if(!best||d<best.d) best={d,x,y}; } }
    if(!best){ const b=bestPos(pr,c,fs); if(b.sl<-1e-6) return null; best={d:Math.hypot(b.x,b.y),x:b.x,y:b.y}; }   // at the exact largest size the feasible set is a sliver the grid can miss: take the max-clearance point instead
    for(let d=st/2;d>=.5;d/=2){ for(let it=0;it<8;it++){ let moved=false; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){ const x=best.x+dx*d, y=best.y+dy*d, dd=Math.hypot(x,y); if(dd<best.d-1e-6&&slackAt(pr,c,fs,x,y)>=0){ best={d:dd,x,y}; moved=true; } } if(!moved) break; } }
    return best; };
  const maxFs=(pr,c)=>{ let lo=.05, hi=fmaxS; if(bestPos(pr,c,hi).sl>=0) return hi; for(let it=0;it<9;it++){ const mid=(lo+hi)/2; if(bestPos(pr,c,mid).sl>=0) lo=mid; else hi=mid; } return lo; };
  const each=prep.map(pr=>pr?Math.max(...pr.cands.map(c=>maxFs(pr,c))):0); let fs=Math.min(fmaxS,...each.filter(Boolean)); const fsOf=i=>W.each?each[i]*(W.eachK||.92):fs;   /* per-answer size: each word at 92% of the largest size that fits its face, which leaves room to sit it at the centre */
  const plan=[]; plan.Hw=Hw;
  prep.forEach((pr,i)=>{ if(!pr) return; const fs=fsOf(i); let pick=null; for(const c of pr.cands){ const n=nearest(pr,c,fs); if(!n) continue; const sc=-(n.d+6*(c.ls.length-1)); if(!pick||sc>pick.sc) pick={sc,b:n,c}; } if(!pick){ let bb=null; for(const c of pr.cands){ const b=bestPos(pr,c,fs); if(!bb||b.sl>bb.b.sl) bb={b,c}; } pick=bb; }
    const K=pick.c.ls.length, step=cap*1.35*fs;
    plan[i]={items:pick.c.ls.map((t,j)=>({txt:t,x:pick.b.x,y:-(pick.b.y+((K-1)/2-j)*step),rot:0,css,weight,px:ref*fs,stroke:0,underline:false})),fs}; });
  return plan;
}
