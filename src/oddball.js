// Oddball dice (docs/design/oddball-dice-design.md): fair polyhedra from point-group orbits, long dice with pointed ends, the coin, and the ODDBALLS registry.
import * as THREE from 'three';
import { V, range, signs, PHI as PHI_ } from './util.js';
import { TUNED, TUNED_META, TUNED_Q } from './oddball-tuned.js';
import { GUM_FLATS } from './oddball-gum.js';
import { FAIR_DEFAULT, fairPct, fairKind, fairText, passesFair } from './oddball-fairness.js';
import { ambiguousLabels, UL_HALF_H } from './faceink.js';

/* ---------- point groups as closed sets of 3x3 matrices (row-major arrays of 9) ---------- */
const mul=(a,b)=>{ const o=new Array(9); for(let r=0;r<3;r++)for(let c=0;c<3;c++) o[r*3+c]=a[r*3]*b[c]+a[r*3+1]*b[3+c]+a[r*3+2]*b[6+c]; return o; };
export const axisRot=(ax,ang)=>{ const [x,y,z]=new THREE.Vector3(...ax).normalize().toArray(), c=Math.cos(ang), s=Math.sin(ang), t=1-c;
  return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c]; };
export const rotX=a=>axisRot([1,0,0],a);
export const rotY=a=>axisRot([0,1,0],a);
export const rotZ=a=>axisRot([0,0,1],a);
const mkey=m=>m.map(x=>Math.round(x*1e6)+0).join(',');
export function closeGroup(gens){
  const I=[1,0,0,0,1,0,0,0,1], all=new Map([[mkey(I),I]]); let frontier=[I];
  while(frontier.length){ const next=[];
    for(const m of frontier) for(const g of gens){ const p=mul(g,m), k=mkey(p); if(!all.has(k)){ all.set(k,p); next.push(p); } }
    frontier=next; }
  return [...all.values()];
}
const PHI=PHI_, TWO_PI=Math.PI*2;
export const withInversion=G=>[...G,...G.map(m=>m.map(x=>-x))];
const memo=(f)=>{ const c=new Map(); return k=>{ if(!c.has(k)) c.set(k,f(k)); return c.get(k); }; };
const mirrorXY=[0,1,0,1,0,0,0,0,1], zFlip=[1,0,0,0,1,0,0,0,-1];
const S=(n)=>mul(rotZ(TWO_PI/n),zFlip);   // rotoreflection by 2pi/n about z
const GROUPS={
  T:()=>closeGroup([axisRot([1,1,1],TWO_PI/3),rotZ(Math.PI)]),
  O:()=>closeGroup([axisRot([1,1,1],TWO_PI/3),rotZ(Math.PI/2)]),
  I:()=>closeGroup([axisRot([1,1,1],TWO_PI/3),rotZ(Math.PI),axisRot([0,1,PHI],TWO_PI/5)]),
  D2:()=>closeGroup([rotZ(Math.PI),rotX(Math.PI)]),
  D3:()=>closeGroup([rotZ(TWO_PI/3),rotX(Math.PI)]),
  Td:()=>closeGroup([axisRot([1,1,1],TWO_PI/3),rotZ(Math.PI),mirrorXY]),
  D2d:()=>closeGroup([S(4),rotX(Math.PI)]),
  D4d:()=>closeGroup([S(8),rotX(Math.PI)]),
};
export const GROUP_ORDER={T:12,Th:24,Td:24,O:24,Oh:48,I:60,Ih:120,D2:4,D3:6,D2d:8,D3d:12,D4d:16};
export const group=memo(name=>GROUPS[name]?GROUPS[name]():withInversion(GROUPS[name==='D3d'?'D3':name[0]]()));   // 'T' 'O' 'I' 'D2' 'D3' 'Td' 'D2d' 'D4d' and the centrosymmetric 'Th' 'Oh' 'Ih' 'D3d'

/** Orbit of a unit seed direction under G (deduped). */
export function snapSeed(G, seed){   // a seed stored to a few digits that lies on a mirror plane or axis (within 1e-5) is moved exactly onto it, so the orbit and every face stay exact
  const s=new THREE.Vector3(...seed).normalize(), ap=m=>new THREE.Vector3(m[0]*s.x+m[1]*s.y+m[2]*s.z,m[3]*s.x+m[4]*s.y+m[5]*s.z,m[6]*s.x+m[7]*s.y+m[8]*s.z), H=G.filter(m=>ap(m).distanceToSquared(s)<1e-10);
  if(H.length<2) return s;
  const o=new THREE.Vector3(); for(const m of H) o.add(ap(m)); return o.multiplyScalar(1/H.length).normalize();
}
export function orbit(G, seed){
  const s=snapSeed(G,seed), out=[];
  for(const m of G){ const p=new THREE.Vector3(m[0]*s.x+m[1]*s.y+m[2]*s.z,m[3]*s.x+m[4]*s.y+m[5]*s.z,m[6]*s.x+m[7]*s.y+m[8]*s.z); if(!out.some(q=>q.distanceToSquared(p)<1e-10)) out.push(p); }   // distance test, not rounding: a seed stored to 7 digits on a mirror plane still gives the orbit of its plane
  return out;
}
/** The solid whose face normals are the orbit of seed under G: vertices are the polar dual of hull(orbit), n/d per hull face. */
export const orbitSolid=(hull,G,seed)=>hull(orbit(G,seed)).map(f=>f.n.clone().multiplyScalar(1/f.d));

/* ---------- static stability ---------- */
/** Indices of faces a body can rest on: the foot of the perpendicular from the centre of mass falls inside the polygon. */
export function stableFaces(verts, faces, com=null){
  if(!com){ com=new THREE.Vector3(); let W=0; for(const f of faces){ const p0=f.pts[0]; for(let k=1;k<f.pts.length-1;k++){ const a=f.pts[k],b=f.pts[k+1], vol=Math.abs(p0.dot(new THREE.Vector3().crossVectors(a,b)))/6; com.add(p0.clone().add(a).add(b).multiplyScalar(vol/4)); W+=vol; } } if(W>1e-12) com.multiplyScalar(1/W); }
  const out=[];
  faces.forEach((f,i)=>{
    const foot=com.clone().addScaledVector(f.n,f.d-f.n.dot(com)), P=f.pts; let inside=true;
    for(let k=0;k<P.length&&inside;k++){ const a=P[k], b=P[(k+1)%P.length]; if(new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(foot,a)).dot(f.n)<-1e-9) inside=false; }
    if(inside) out.push(i);
  });
  return out;
}

/* ---------- long die (odd N): regular N-gon prism, pointed ends of void faces ---------- */
export function longDie(n){
  const a=Math.cos(Math.PI/n), L=1.6, h=Math.max(1.5*a*a/L,.35), v=[V(0,0,L+h),V(0,0,-(L+h))];
  for(const z of [L,-L]) for(let k=0;k<n;k++){ const t=TWO_PI*k/n; v.push(V(Math.cos(t),Math.sin(t),z)); }
  return v;
}
const isSide=f=>Math.abs(f.n.z)<1e-6;
const sideOrder=(faces,pred=isSide)=>faces.map((f,i)=>i).filter(i=>pred(faces[i])).sort((p,q)=>Math.atan2(faces[p].n.y,faces[p].n.x)-Math.atan2(faces[q].n.y,faces[q].n.x));
/** Side faces 1..n by azimuth (labels start at `base`), everything else null. */
export function longLabels(faces,pred=isSide,base=1){ const out=Array(faces.length).fill(null); sideOrder(faces,pred).forEach((i,k)=>{ out[i]=k+base; }); return out; }
/** Per face: the two numbers printed near its long edges. Edge E_m (between side faces m and m+1) is on top when face m-(n-1)/2 is down, so it shows that face's value (labels start at `base`).
 *  ang is the direction from the face centre to the edge in buildGeometry's UV basis for layout 'edges' (up = +z, right = z x n = increasing azimuth). */
export function longEdges(faces,pred=isSide,base=1){
  const ord=sideOrder(faces,pred), n=ord.length, out=Array(faces.length).fill(null), val=m=>((m-(n-1)/2)%n+n)%n+base;
  ord.forEach((i,k)=>{ out[i]=[{txt:val(k),ang:0},{txt:val((k-1+n)%n),ang:180}]; });
  return out;
}

/* ---------- antipode printing for read-down shapes ---------- */
/** Face frame exactly as buildGeometry makes it for layout 'edges': centroid C, up (the z axis projected on the face; x for caps), right = up x n, inradius r (in-plane). */
export function faceFrame(f){
  const P=f.pts, n=f.n, p0=P[0], C=new THREE.Vector3(), m=P.length; let A=0;
  for(let k=1;k<m-1;k++){ const a=new THREE.Vector3().subVectors(P[k],p0).cross(new THREE.Vector3().subVectors(P[k+1],p0)).length(); C.add(new THREE.Vector3().add(p0).add(P[k]).add(P[k+1]).multiplyScalar(a/3)); A+=a; }
  C.multiplyScalar(1/A);
  const up=Math.abs(n.z)>.999?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1).addScaledVector(n,-n.z).normalize(), right=new THREE.Vector3().crossVectors(up,n);
  let r=1e9; for(let k=0;k<m;k++){ const a=P[k], b=P[(k+1)%m], o=new THREE.Vector3().subVectors(b,a).cross(n).normalize(); r=Math.min(r,-new THREE.Vector3().subVectors(C,a).dot(o)); }
  return {C,up,right,r};
}
/** Where the ray from the centre of mass (origin) in direction -n_i leaves the surface: {q, hits} (hits = every face the point lies on: 1 = inside a face, 2+ = edge or vertex). */
export function antipode(faces,i){
  const dir=faces[i].n.clone().negate(); let t=Infinity;
  faces.forEach(f=>{ const c=dir.dot(f.n); if(c>1e-9) t=Math.min(t,f.d/c); });
  const hits=[]; faces.forEach((f,j)=>{ const c=dir.dot(f.n); if(c>1e-9&&Math.abs(f.d/c-t)<1e-6) hits.push(j); });
  return {q:dir.multiplyScalar(t),hits};
}
/** 3D position of a numeral item {x,y} (inradius units) or an old-style edge item {ang,r?} on a face. */
export const ITEM_AT=.38;
export const ITEM_STAGGER=.4;
export const ITEM_CAP=.52;   // mirror EDGE_AT / EDGE_STAGGER in atlas.js
export function itemXY(o){ if(o.x!==undefined) return [o.x,o.y]; const th=o.ang*Math.PI/180, c=o.r===0; return [c?0:ITEM_AT*Math.cos(th), c?0:ITEM_AT*Math.sin(th)+ITEM_STAGGER*(Math.cos(th)>0?1:-1)]; }
export function itemPoint(f,o){ const fr=faceFrame(f), [x,y]=itemXY(o); return fr.C.clone().addScaledVector(fr.right,x*fr.r).addScaledVector(fr.up,y*fr.r); }
/* Clip-safe numerals. A numeral is modelled as an oriented box in face-inradius units: cap height `size`, width GLYPH_W per digit, height GLYPH_H caps (digits with a descender), plus the glyph stroke. All constants are measured in Cinzel/Inter/Georgia heavy digits
 *  (atlas.js shrinks the real text if a font is wider than the box), so the box covers the drawn glyph. */
export const GLYPH_W=.9;
export const GLYPH_H=1.1;
export const GLYPH_STROKE=.05;
export const NUM_CAP=1.1;
export const NUM_MIN=.12;
export const NUM_MARGIN=.1;
export const NUM_GAP=.05;
export const CELL_HALF=1.55;
/* An ambiguous number (one that reads as another number of the same die upside down; faceink.js ambiguousLabels, passed as ul) carries an underline below the ink, so its box reserves the room (symmetric about the ink centre, whether or not the underline setting is on, so a placement never depends on the setting). */
/* Close bounds (owner 2026-12-10): the measured ink box of each digit per font, in cap heights (the ink height of an "8", which is what `size` means), measured with drawNumeral at 200 px in the weights atlas.js draws: digit widths w[0..9], digit heights h[0..9], and the gap between two digits. A numeral's box is the sum of its digit widths and the tallest digit; the generic GLYPH_W / GLYPH_H box (the widest and tallest of all the fonts) stays for an unknown font. */
export const FONT_INK={
  cinzel:{w:[.815,.466,.781,.692,.842,.699,.788,.733,.767,.781],h:[1,.979,.979,1.075,.979,1.11,1.048,.959,1,1.048],gap:.11},
  metamorphous:{w:[.674,.449,.691,.596,.815,.596,.646,.624,.624,.646],h:[.798,.77,.848,1.084,1.258,1.152,1.011,1.056,1,1.011],gap:.1},
  uncial:{w:[.961,.484,.902,.928,.869,.928,.895,.797,.922,.895],h:[.771,.739,.908,1,.993,.987,1.007,.967,1,1.007],gap:.05},
  inter:{w:[.82,.46,.74,.773,.807,.747,.78,.707,.78,.78],h:[1,.973,.987,1,.973,.987,1,.973,1,1.007],gap:.13},
  georgia:{w:[.637,.548,.622,.644,.704,.63,.659,.63,.652,.652],h:[1,.978,.978,.993,.978,.985,.993,.97,1,.993],gap:.13},
  mono:{w:[.8,.8,.8,.8,.8,.8,.8,.8,.8,.8],h:[.993,.964,.978,1,.964,.978,.993,.971,1,.993],gap:.01}};
export const numBox=(txt,size,ul,font)=>{ const t=String(txt), F=font&&FONT_INK[font];
  if(!F||!/^\d+$/.test(t)) return {hw:(t.length*GLYPH_W/2+GLYPH_STROKE)*size, hh:(Math.max(GLYPH_H/2,ul?UL_HALF_H:0)+GLYPH_STROKE)*size};
  const d=[...t].map(Number), w=d.reduce((a,x)=>a+F.w[x],0)+F.gap*(d.length-1), h=Math.max(...d.map(x=>F.h[x]));
  return {hw:(w/2+GLYPH_STROKE)*size, hh:(Math.max(h/2,ul?UL_HALF_H:0)+GLYPH_STROKE)*size}; };
const clipHalf=(poly,ox,oy,c)=>{ const out=[]; for(let i=0;i<poly.length;i++){ const a=poly[i], b=poly[(i+1)%poly.length], da=a[0]*ox+a[1]*oy-c, db=b[0]*ox+b[1]*oy-c;
  if(da<=1e-12) out.push(a); if((da<=1e-12)!==(db<=1e-12)){ const t=da/(da-db); out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]); } } return out; };
const nearestIn=(poly,hp,x,y)=>{ if(hp.every(([ox,oy,c])=>x*ox+y*oy<=c+1e-9)) return [x,y]; let best=null,bd=1e18;
  for(let i=0;i<poly.length;i++){ const a=poly[i], b=poly[(i+1)%poly.length], dx=b[0]-a[0], dy=b[1]-a[1], l2=dx*dx+dy*dy, t=l2>1e-18?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l2)):0, px=a[0]+dx*t, py=a[1]+dy*t, d=(px-x)**2+(py-y)**2; if(d<bd){ bd=d; best=[px,py]; } } return best; };
/** Do two numeral boxes {x,y,hw,hh,ang} overlap (separating-axis test, NUM_GAP apart)? */
export function boxesOverlap(A,B){
  const ax=(t)=>[[Math.sin(t*Math.PI/180),-Math.cos(t*Math.PI/180)],[Math.cos(t*Math.PI/180),Math.sin(t*Math.PI/180)]];
  const AA=ax(A.ang), BB=ax(B.ang), ext=(Bx,axis)=>Bx.hw*Math.abs(axis[0]*ax(Bx.ang)[0][0]+axis[1]*ax(Bx.ang)[0][1])+Bx.hh*Math.abs(axis[0]*ax(Bx.ang)[1][0]+axis[1]*ax(Bx.ang)[1][1]);
  for(const axis of [...AA,...BB]){ const d=Math.abs((B.x-A.x)*axis[0]+(B.y-A.y)*axis[1]); if(d>ext(A,axis)+ext(B,axis)+NUM_GAP) return false; }
  return true;
}
/** Corners of a numeral box {x,y,hw,hh,ang} (face inradius units, right/up). */
export function boxCorners(b){ const t=b.ang*Math.PI/180, a=[Math.sin(t),-Math.cos(t)], u=[Math.cos(t),Math.sin(t)]; return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>[b.x+p*b.hw*a[0]+q*b.hh*u[0],b.y+p*b.hw*a[1]+q*b.hh*u[1]]); }
/** Try to place `items` (each {txt,ang,exact}) on one face at cap height `size`: every box inside the face polygon with NUM_MARGIN, boxes apart. Returns the positions or null. edges = [ox,oy,dist] in inradius units. */
function fitFace(edges,items,size){
  const big=3, regs=[], lim=[[1,0,CELL_HALF],[-1,0,CELL_HALF],[0,1,CELL_HALF],[0,-1,CELL_HALF]];   // lim: the atlas cell holds +-CELL_HALF inradii around the face centre
  for(const it of items){ const {hw,hh}=numBox(it.txt,size,it.ul), t=it.ang*Math.PI/180, a=[Math.sin(t),-Math.cos(t)], u=[Math.cos(t),Math.sin(t)];
    let poly=[[-big,-big],[big,-big],[big,big],[-big,big]]; const hp=[];
    for(const [ox,oy,dist] of [...edges,...lim]){ const c=dist-NUM_MARGIN-(hw*Math.abs(ox*a[0]+oy*a[1])+hh*Math.abs(ox*u[0]+oy*u[1])); hp.push([ox,oy,c]); poly=clipHalf(poly,ox,oy,c); if(!poly.length) return null; }
    regs.push({poly,hp,hw,hh}); }
  const pos=items.map(it=>[it.exact[0],it.exact[1]]);
  for(let pass=0;pass<40;pass++){ let moved=false;
    items.forEach((it,k)=>{ const p=nearestIn(regs[k].poly,regs[k].hp,pos[k][0],pos[k][1]); pos[k]=p; });
    for(let a=0;a<items.length;a++) for(let b=a+1;b<items.length;b++){ const A={x:pos[a][0],y:pos[a][1],hw:regs[a].hw,hh:regs[a].hh,ang:items[a].ang}, B={x:pos[b][0],y:pos[b][1],hw:regs[b].hw,hh:regs[b].hh,ang:items[b].ang};
      if(boxesOverlap(A,B)){ moved=true; const dx=B.x-A.x, dy=B.y-A.y, dd=Math.hypot(dx,dy), ux=dd>1e-6?dx/dd:1, uy=dd>1e-6?dy/dd:0, k=.12+.5*(Math.hypot(A.hw,A.hh)+Math.hypot(B.hw,B.hh))*.2; pos[a][0]-=ux*k/2; pos[a][1]-=uy*k/2; pos[b][0]+=ux*k/2; pos[b][1]+=uy*k/2; } }
    if(!moved){ items.forEach((it,k)=>{ pos[k]=nearestIn(regs[k].poly,regs[k].hp,pos[k][0],pos[k][1]); }); break; } }
  const ok=items.every((it,k)=>regs[k].hp.every(([ox,oy,c])=>pos[k][0]*ox+pos[k][1]*oy<=c+1e-6))&&items.every((A,a)=>items.every((B,b)=>b<=a||!boxesOverlap({x:pos[a][0],y:pos[a][1],hw:regs[a].hw,hh:regs[a].hh,ang:A.ang},{x:pos[b][0],y:pos[b][1],hw:regs[b].hw,hh:regs[b].hh,ang:B.ang})));
  return ok?pos:null;
}
/** Read-down shape without edge layout: result v is printed where the ray from the centre through the far side of the face that gives v leaves the body (face centre of gravity assumed at the origin).
 *  Items {txt,x,y,ang,size,exact:[x,y]}: x,y in face-inradius units (right, up); ang = direction of the numeral's top (up-slope of the face: -n_i projected on it; flat faces use the frame up); size = cap height in inradii.
 *  Clip-safe placement: the antipode is the start; the numeral box (numBox) is moved to the nearest spot where it lies fully inside the face polygon with NUM_MARGIN, and the size is only reduced when no such spot exists (largest size that fits, at most NUM_CAP; one size per die = the median of the per-face maxima, smaller where a face needs it).
 *  An antipode on an edge or vertex goes to the neighbouring face that has the fewest numerals so far, then the most room; `exact` is the unmoved antipode. */
export function antipodeItems(faces,labs){
  const out=faces.map(()=>[]), fr=faces.map(faceFrame), amb=ambiguousLabels(labs);
  faces.forEach((f,i)=>{ if(labs[i]==null) return;
    let {q,hits}=antipode(faces,i);
    if(!hits.some(h=>labs[h]!=null)){   // the antipode lies on a void face (the sphere gap of a ~gum die): the numeral goes on the numbered flat nearest that direction, at the point where the ray meets its plane (fitFace pulls it inside)
      const dir=faces[i].n.clone().negate(); let bj=-1, bd=-2; faces.forEach((g,k)=>{ if(labs[k]==null||k===i) return; const c=dir.dot(g.n); if(c>bd){ bd=c; bj=k; } });
      if(bj>=0){ hits=[bj]; q=dir.clone().multiplyScalar(faces[bj].d/Math.max(.05,bd)); } }
    else hits=hits.filter(h=>labs[h]!=null);
    const score=h=>[out[h].length,-fr[h].r,-(q.x*fr[h].C.y-q.y*fr[h].C.x)];
    const j=hits.reduce((a,b)=>{ const sa=score(a), sb=score(b); for(let k=0;k<3;k++){ if(Math.abs(sa[k]-sb[k])>1e-6) return sb[k]<sa[k]?b:a; } return a; });
    const F=fr[j], d=q.clone().sub(F.C), nj=faces[j].n, u=faces[i].n.clone().negate(); u.addScaledVector(nj,-u.dot(nj));
    const ang=u.length()<.25?90:Math.atan2(u.dot(F.up),u.dot(F.right))*180/Math.PI;
    out[j].push({txt:labs[i],ul:amb.has(String(labs[i])),x:d.dot(F.right)/F.r,y:d.dot(F.up)/F.r,ang,src:i,size:NUM_CAP,exact:[d.dot(F.right)/F.r,d.dot(F.up)/F.r]}); });
  const edgesOf=(f,F)=>{ const P=f.pts, m=P.length; return P.map((a,k)=>{ const b=P[(k+1)%m], o=new THREE.Vector3().subVectors(b,a).cross(f.n).normalize(); return [o.dot(F.right),o.dot(F.up),-new THREE.Vector3().subVectors(F.C,a).dot(o)/F.r]; }); };
  const fmax=[], E=[];
  faces.forEach((f,j)=>{ const items=out[j]; if(!items.length) return; E[j]=edgesOf(f,fr[j]);
    let hi=NUM_CAP, ok=fitFace(E[j],items,hi);
    if(!ok){ let lo=NUM_MIN; if(!fitFace(E[j],items,lo)) hi=lo; else { hi=NUM_CAP; for(let it=0;it<14;it++){ const mid=(lo+hi)/2; if(fitFace(E[j],items,mid)) lo=mid; else hi=mid; } hi=lo; } }
    fmax[j]=hi; });
  const sizes=fmax.filter(x=>x!=null).sort((a,b)=>a-b), med=sizes.length?sizes[Math.floor((sizes.length-1)/2)]:NUM_CAP;
  faces.forEach((f,j)=>{ const items=out[j]; if(!items.length) return; const size=Math.min(fmax[j],med); let pos=fitFace(E[j],items,size);
    if(!pos){ pos=fitFace(E[j],items,fmax[j]); items.forEach(it=>{ it.size=fmax[j]; }); } else items.forEach(it=>{ it.size=size; });
    items.forEach((it,k)=>{ if(pos){ it.x=pos[k][0]; it.y=pos[k][1]; } else { it.size=NUM_MIN; } }); });
  return out;
}

/* ---------- fast hull for the big point clouds of truncated spheres (hull() in polyhedra.js is O(n^4)) ---------- */
/** Incremental convex hull; returns faces in hull()'s format {n,d,idx,pts} (coplanar points merged, vertices ordered counter-clockwise seen from outside). */
export function hullFast(P0){
  const P=[]; for(const p of P0){ if(!P.some(q=>q.distanceToSquared(p)<1e-14)) P.push(p); }
  const n=P.length, sub=(a,b)=>new THREE.Vector3().subVectors(a,b), EPS=1e-9;
  let i1=-1,i2=-1,i3=-1;
  for(let i=1;i<n&&i1<0;i++) if(P[i].distanceToSquared(P[0])>1e-6) i1=i;
  for(let i=0;i<n&&i2<0;i++) if(i!==0&&i!==i1&&sub(P[i1],P[0]).cross(sub(P[i],P[0])).lengthSq()>1e-8) i2=i;
  for(let i=0;i<n&&i3<0;i++) if(i!==0&&i!==i1&&i!==i2&&Math.abs(sub(P[i2],P[0]).cross(sub(P[i1],P[0])).dot(sub(P[i],P[0])))>1e-8) i3=i;
  const cen=P[0].clone().add(P[i1]).add(P[i2]).add(P[i3]).multiplyScalar(.25); let faces=[];
  const mk=(a,b,c)=>{ const nr=sub(P[b],P[a]).cross(sub(P[c],P[a])).normalize(); let f={a,b,c,n:nr,d:nr.dot(P[a])}; if(f.n.dot(cen)-f.d>0){ const m=nr.clone().negate(); f={a,b:c,c:b,n:m,d:m.dot(P[a])}; } return f; };
  faces.push(mk(0,i1,i2),mk(0,i1,i3),mk(0,i2,i3),mk(i1,i2,i3));
  for(let p=0;p<n;p++){ if(p===0||p===i1||p===i2||p===i3) continue;
    const vis=[],keep=[]; for(const f of faces) (f.n.dot(P[p])-f.d>EPS?vis:keep).push(f);
    if(!vis.length) continue;
    const edge=new Set(); for(const f of vis) for(const [x,y] of [[f.a,f.b],[f.b,f.c],[f.c,f.a]]) edge.add(x+'_'+y);
    for(const f of vis) for(const [x,y] of [[f.a,f.b],[f.b,f.c],[f.c,f.a]]) if(!edge.has(y+'_'+x)){ const nf=mk(x,y,p); keep.push(nf); }
    faces=keep; }
  const planes=[]; for(const f of faces){ if(!planes.some(q=>q.n.dot(f.n)>1-1e-10&&Math.abs(q.d-f.d)<1e-7)) planes.push({n:f.n.clone(),d:f.d}); }
  return planes.map(({n:nr,d})=>{
    const idx=[]; P.forEach((v,m)=>{ if(Math.abs(nr.dot(v)-d)<=1e-6) idx.push(m); });
    const c=new THREE.Vector3(); idx.forEach(m=>c.add(P[m])); c.multiplyScalar(1/idx.length);
    const e1=sub(P[idx[0]],c).normalize(), e2=new THREE.Vector3().crossVectors(nr,e1);
    idx.sort((a,b)=>{ const pa=sub(P[a],c),pb=sub(P[b],c); return Math.atan2(pa.dot(e2),pa.dot(e1))-Math.atan2(pb.dot(e2),pb.dot(e1)); });
    return {n:nr,d,idx,pts:idx.map(m=>P[m].clone())};
  });
}
export const dedupe=pts=>{ const o=[]; for(const p of pts) if(!o.some(q=>q.distanceToSquared(p)<1e-14)) o.push(p); return o; };   // callers pass hullFast a deduped list so its vertex indices match

/* ---------- truncated sphere: a unit sphere cut by planes ---------- */
/** planes: [{n,d,u}] keep n.p <= d; u is a direction in the plane (the start of that face's circle polygon, so faces related by a symmetry get identical polygons). Each plane contributes its circle (K points) clipped by the other planes.
 *  The result is the vertex cloud; hull() gives flat faces on the planes plus small sphere triangles where the sphere survives between them. */
export function truncatedSphere(planes,K=32){
  const pts=[];
  planes.forEach((pl,i)=>{
    const n=pl.n.clone().normalize(), u=pl.u.clone().addScaledVector(n,-n.dot(pl.u)).normalize(), w=new THREE.Vector3().crossVectors(n,u), rho=Math.sqrt(Math.max(0,1-pl.d*pl.d));
    let poly=[]; for(let j=0;j<K;j++){ const t=TWO_PI*j/K; poly.push(n.clone().multiplyScalar(pl.d).addScaledVector(u,rho*Math.cos(t)).addScaledVector(w,rho*Math.sin(t))); }
    planes.forEach((q,k)=>{ if(k===i||!poly.length) return; const qn=q.n.clone().normalize(), out=[];
      for(let j=0;j<poly.length;j++){ const a=poly[j], b=poly[(j+1)%poly.length], da=qn.dot(a)-q.d, db=qn.dot(b)-q.d, ina=da<=1e-12, inb=db<=1e-12;
        if(ina) out.push(a);
        if(ina!==inb) out.push(a.clone().lerp(b,da/(da-db))); }
      poly=out; });
    pts.push(...poly); });
  return pts;
}
/** N-gonal prism planes with side planes at e*cos(pi/N) (e < 1: the vertical edge where neighbours meet lies inside the sphere) and, at each end, either one flat cap at +-dc (fan = 0) or a fan of N cap facets
 *  (fan > 0): facet k at the azimuth of side plane k, tilted by alpha = asin(fan * ds / dc) from the axis, at distance dc. A facet is a resting face only if the foot of the centre of mass lies inside it; the foot of a fan facet
 *  lies beyond the side plane next to it when dc sin(alpha) > ds, so (fan just above 1) the fan facets are unstable and the ends hold the die far less than a flat cap (Owner pass 2 item 3a). */
export function sphereDiePlanes(n,e,dc,fan=0){
  const ds=e*Math.cos(Math.PI/n), planes=[];
  for(let k=0;k<n;k++){ const t=TWO_PI*k/n; planes.push({n:V(Math.cos(t),Math.sin(t),0),d:ds,u:V(0,0,1)}); }
  if(fan>0){ const a=Math.asin(Math.min(.97,fan*ds/dc)); for(const sg of [1,-1]) for(let k=0;k<n;k++){ const ph=TWO_PI*k/n; planes.push({n:V(Math.sin(a)*Math.cos(ph),Math.sin(a)*Math.sin(ph),sg*Math.cos(a)),d:dc,u:V(Math.cos(a)*Math.cos(ph),Math.cos(a)*Math.sin(ph),-sg*Math.sin(a))}); } }
  else planes.push({n:V(0,0,1),d:dc,u:V(1,0,0)},{n:V(0,0,-1),d:dc,u:V(1,0,0)});
  return {planes,ds};
}
export const SPHERE_DEFAULTS={ e:0.75, dc:0.86, fan:1.03, K:24, poles:true };
/** d3 keeps the flat cap (dc 0.97: a smaller cap, so the end rests less often: end rests 12.8% at 0.9, 9.5% at 0.97 over 1200 throws; d4 stays at 0.9): its fan facets give a degenerate hull the physics engine rejects (cannon: face normals pointing into the shape). */
export const sphereParams=n=>n<5?{dc:n===3?0.97:0.9,fan:0}:{dc:SPHERE_DEFAULTS.dc,fan:SPHERE_DEFAULTS.fan};
/** Effective sphere-die parameters of n (defaults, per-n rule, then the test override globalThis.__SPHERE_OVERRIDE used by tools/oddball/fairness.mjs --sphere to scan geometries). spike: the pole vertex sits at z = 1 + spike. */
export const sphereCfg=(n,opts={})=>({...SPHERE_DEFAULTS,...sphereParams(n),...(globalThis.__SPHERE_OVERRIDE||{}),...opts});
export function sphereDie(n,opts={}){ const {e,dc,fan,K,poles,spike=0}=sphereCfg(n,opts); const pts=truncatedSphere(sphereDiePlanes(n,e,dc,fan).planes,K); if(poles&&fan>0&&n>=5) pts.push(V(0,0,1+spike),V(0,0,-1-spike)); return spike?pts.map(p=>p.multiplyScalar(1/(1+spike))):pts; }   // a spike makes the pole the circumradius: scale so the die still has radius 1 (the numbered faces then sit at ds/(1+spike))   // poles: a sphere vertex at each end turns the flat polygon where the fan facets meet into a low cone of N triangles

/* ---------- dreidel (docs/design/dreidel-spike.md): a square block with a pyramid point, spun like a top; the side face on TOP is the result ---------- */
export const DREIDEL_DEFAULTS={ a:.45, h:1, p:.8, tip:.01, stemL:.5, stemR:.09, round:false, ro:1 };   // block half-width, block height, pyramid depth, flat tip half-width (all in spike units), stem size (mass only); round: a spherical bottom of radius ro*a instead of the pyramid point (its centre sits below the centre of mass, so the die is a tippe-top style round-bottomed spinner that tips when it slows)
/** The drawn point is a little blunter than the collider's (tip .002): a face that small cannot take a rounded edge (the strips and vertex patches collapse into a blob), a real dreidel's point is blunt anyway. Same topology, so the faces match the collider's. */
export const DREIDEL_DISPLAY_TIP=.06;
export const DREIDEL_LETTERS=['\u05E0','\u05D2','\u05D4','\u05E9'];   // nun gimel hey shin: value 1..4 (games/dreidel.js FACES), by side-face azimuth
export const DREIDEL_NAMES=['nun','gimel','hey','shin'];
/* Slice integration of the solid (block + point or dome + stem) in base coordinates (z up from the block base): volume, centre of mass height and the two moments of inertia about the centre of mass. */
function dreidelMass(c){
  const {a,h,p,stemL,stemR}=c, rho=c.ro*a, zs=Math.sqrt(Math.max(0,rho*rho-a*a)), z0=c.round?zs-rho:-p, N=600, sl=[];
  const add=(za,zb,f)=>{ const n=Math.max(2,Math.round(N*(zb-za)/(h+stemL+(c.round?rho:p)))), dz=(zb-za)/n; for(let i=0;i<n;i++){ const z=za+(i+.5)*dz, q=f(z); sl.push({z,dz,A:q.A,ix:q.ix,iz:q.iz}); } };
  const sq=half=>({A:4*half*half,ix:16*Math.pow(half,4)/12,iz:16*Math.pow(half,4)/6}), ci=r=>({A:Math.PI*r*r,ix:Math.PI*Math.pow(r,4)/4,iz:Math.PI*Math.pow(r,4)/2});
  add(0,h,()=>sq(a)); add(h,h+stemL,()=>ci(stemR));
  if(c.round) add(z0,0,z=>ci(Math.sqrt(Math.max(0,rho*rho-(z-zs)*(z-zs))))); else add(-p,0,z=>sq(c.tip+(a-c.tip)*(z+p)/p));
  let V=0,M=0; for(const s of sl){ V+=s.A*s.dz; M+=s.A*s.z*s.dz; } const zc=M/V; let Is=0,It=0; for(const s of sl){ Is+=s.iz*s.dz; It+=(s.ix+s.A*(s.z-zc)*(s.z-zc))*s.dz; }
  return {yc:zc,V,Is:Is/V,It:It/V,zs,rho,z0};   // per unit mass (the density is 1/V)
}
/** Moments of inertia about the centre of mass per unit mass, in model units: Is about the long (spin) axis, It about a transverse axis. */
export const dreidelInertia=o=>{ const c=dreidelCfg(o), m=dreidelMass(c); return {Is:m.Is,It:m.It}; };
const dreidelCfg=o=>{ const c={...DREIDEL_DEFAULTS,...(globalThis.__DREIDEL||{}),...o}, {a,h,p,stemL,stemR}=c, V1=4*a*a*h, V2=4*a*a*p/3, V3=Math.PI*stemR*stemR*stemL; c.yc=c.round?dreidelMass(c).yc:(V1*(h/2)+V2*(-p/4)+V3*(h+stemL/2))/(V1+V2+V3); return c; };   // yc: height of the centre of mass above the block base
/** The stem (a non-colliding mesh, only its mass counts): {z0,z1,r} along the model z axis, before the unit-radius scaling. */
export const dreidelStem=o=>{ const c=dreidelCfg(o); return {z0:c.h-c.yc,z1:c.h-c.yc+c.stemL,r:c.stemR}; };
/** Hull vertices of the dreidel: axis on z (block top at +z, point at -z), origin at the centre of mass of block + point + stem (the stem is not part of the collider). */
export function dreidelVerts(o={}){
  const c=dreidelCfg(o), {a,h,p,tip,yc}=c, pts=[];
  if(c.round){ const m=dreidelMass(c), K=8, J=16, phi0=Math.asin(Math.min(1,a/m.rho));   // rings crowd toward the bottom (angle ~ k^2): a big flat patch under the point would scrub the spin like a flat foot
    for(const sx of [-1,1]) for(const sy of [-1,1]) pts.push(V(sx*a,sy*a,h-yc), V(sx*a,sy*a,-yc));
    pts.push(V(0,0,m.zs-m.rho-yc)); for(let k=1;k<=K;k++){ const ph=phi0*(k/K)*(k/K); for(let j=0;j<J;j++){ const th=6.283185307*j/J; pts.push(V(m.rho*Math.sin(ph)*Math.cos(th),m.rho*Math.sin(ph)*Math.sin(th),m.zs-m.rho*Math.cos(ph)-yc)); } }
    return pts; }
  for(const sx of [-1,1]) for(const sy of [-1,1]) pts.push(V(sx*a,sy*a,h-yc), V(sx*a,sy*a,-yc), V(sx*tip,sy*tip,-p-yc));
  return pts;
}
/** Round bottom as a true sphere collider: {block: the 8 corners of the block (model units, origin at the centre of mass), r, zc: the sphere radius and its centre height}. A faceted dome gives the mat a whole patch of contact points on a hard landing (each one scrubs spin); a sphere gives one point, like the real thing. Null for the pointed dreidel. */
export function dreidelCollider(o={}){ const c=dreidelCfg({round:true,...o}), m=dreidelMass(c), pts=[];
  for(const sx of [-1,1]) for(const sy of [-1,1]) pts.push(V(sx*c.a,sy*c.a,c.h-c.yc), V(sx*c.a,sy*c.a,-c.yc));
  return {block:pts,r:m.rho*.96,zc:m.zs-c.yc}; }   // a hair under the block half-width so the sphere never sticks out of a side face (a die lying on a side would rest on the bulge and read as leaning)
const dreidelSide=f=>Math.abs(f.n.z)<1e-6;
export const dreidelLabels=faces=>longLabels(faces,dreidelSide,1);
export const dreidelEdges=faces=>{ const lab=dreidelLabels(faces); return faces.map((f,i)=>lab[i]==null?null:[{txt:DREIDEL_LETTERS[lab[i]-1],ang:90,r:0,size:1.7}]); };

/* ---------- prism die (d7~prism): numbered caps and sides, read face-down ---------- */
export function prismVerts(n,hh){ const v=[]; for(const z of [hh,-hh]) for(let k=0;k<n;k++){ const t=TWO_PI*k/n; v.push(V(Math.cos(t),Math.sin(t),z)); } return v; }
/** Caps 1 (+z) and n+2 (-z), sides 2..n+1 by azimuth. */
export function prismLabels(faces){ const out=longLabels(faces,f=>Math.abs(f.n.z)<1e-6,2), last=faces.length; faces.forEach((f,i)=>{ if(f.n.z>.99) out[i]=1; else if(f.n.z<-.99) out[i]=last; }); return out; }
/** Read down: a cap prints the value of the OPPOSITE cap (that is the face down when this one is on top); sides print the edge numbers of a long die. */
export function prismEdges(faces){ const out=longEdges(faces,f=>Math.abs(f.n.z)<1e-6,2), last=faces.length; faces.forEach((f,i)=>{ if(f.n.z>.99) out[i]=[{txt:last,ang:0,r:0}]; else if(f.n.z<-.99) out[i]=[{txt:1,ang:0,r:0}]; }); return out; }
export const PRISM_HH=0.95;   // tuned half-height of the pentagonal prism (circumradius 1), see the design doc

/* ---------- coin (d2): 24-gon disc, caps 1 and 2, rim faces void ---------- */
/** Every coin parameter lives here (future UI: bevel angle slider, edge-landing probability).
 *  bevelDeg      rim bevel angle from the cap plane: 30 = bevelled rim (default), 90 = plain cylinder edge (d2~square)
 *  thicknessRatio  thickness / diameter (0.1 = 0.2 thick on a 2.0 disc)
 *  segments      rim polygon sides
 *  edgeRest      what a rim rest means: 'void' = the rim faces carry no label, so a coin that settles on its rim is a lean and is re-rolled (today's behaviour).
 *                Plug-in point for the edge-landing probability: the rate of rim rests is set by thicknessRatio and bevelDeg through the physics (measured with
 *                tools/oddball/fairness.mjs --dice 1); a UI option for "chance of landing on the edge" would map its value to thicknessRatio (and so to this
 *                function's `half`) and add an 'allow' mode here that labels the rim faces (e.g. an edge result) instead of voiding them. Not built yet. */
export const COIN_DEFAULTS={ bevelDeg:30, thicknessRatio:.1, segments:24, edgeRest:'void' };
export function coin(opts={}){
  const {bevelDeg,thicknessRatio,segments:N}={...COIN_DEFAULTS,...opts}, R=1, half=thicknessRatio*R, v=[];
  const inset=bevelDeg>=90?0:half/Math.tan(bevelDeg*Math.PI/180);   // cap rim radius R0 = R - inset; 90 degrees: the cap meets the rim wall at the full radius
  const R0=R-inset;
  for(let k=0;k<N;k++){ const t=TWO_PI*k/N, c=Math.cos(t), s=Math.sin(t); const A=V(R0*c,R0*s,half),B=V(R0*c,R0*s,-half); v.push(A,B);   /* vertex order no longer matters: the solver alternates its sweep and every roll permutes the collider (src/contact-order.js); this used to alternate the cap vertices by hand against a 54/46 split */ if(inset>0) v.push(V(R*c,R*s,0)); }
  return v;
}
export const coinLabels=faces=>faces.map(f=>f.n.z>.99?1:f.n.z<-.99?2:null);


/* ---------- isohedra explorer: every point group x special seeds, keep what is face-transitive ---------- */
const polyArea=f=>{ let a=0; const p=f.pts; for(let k=1;k<p.length-1;k++) a+=new THREE.Vector3().subVectors(p[k],p[0]).cross(new THREE.Vector3().subVectors(p[k+1],p[0])).length()/2; return a; };
/** Does the orbit of `seed` under G give a solid whose faces are all congruent and equidistant (N = orbit size, every orbit plane a facet)? Returns {N,sides,area,faces} or null. */
export function testIsohedron(hull,G,seed){
  const orb=orbit(G,seed), N=orb.length; if(N<4) return null;
  let faces; try{ faces=hull(orb); }catch(e){ return null; }
  if(faces.length<4) return null;
  const verts=faces.map(f=>f.n.clone().multiplyScalar(1/f.d)), solid=hull(verts);
  if(solid.length!==N) return null;
  const A=polyArea(solid[0]), m=solid[0].pts.length;
  if(!solid.every(f=>Math.abs(f.d-solid[0].d)<1e-6&&f.pts.length===m&&Math.abs(polyArea(f)-A)<1e-6*Math.max(1,A))) return null;
  return {N,sides:m,area:A};
}
/** Special seeds of a group: its rotation axes, sums of axis pairs (mirror-plane and edge-midpoint directions) and a generic direction. */
export function specialSeeds(G){
  const ax=[];
  for(const m of G){ const tr=m[0]+m[4]+m[8], det=m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6]); let a=[m[7]-m[5],m[2]-m[6],m[3]-m[1]]; const l=Math.hypot(...a);
    if(det>0&&tr<2.999){ if(l<1e-6){ const c=[0,1,2].map(i=>[m[i]+(i===0),m[3+i]+(i===1),m[6+i]+(i===2)]).map(r=>r); a=[m[0]+1,m[3],m[6]]; if(Math.hypot(...a)<1e-6) a=[m[1],m[4]+1,m[7]]; if(Math.hypot(...a)<1e-6) a=[m[2],m[5],m[8]+1]; } const n=Math.hypot(...a); if(n>1e-6) ax.push(a.map(x=>x/n)); } }
  const uniq=[]; for(const a of ax) for(const sg of [1,-1]){ const b=a.map(x=>x*sg); if(!uniq.some(c=>Math.hypot(c[0]-b[0],c[1]-b[1],c[2]-b[2])<1e-5)) uniq.push(b); }
  const out=[...uniq]; for(let i=0;i<uniq.length;i++)for(let j=i+1;j<uniq.length;j++){ const s2=uniq[i].map((x,k)=>x+uniq[j][k]); if(Math.hypot(...s2)>1e-3) out.push(s2); }
  out.push([.37,.52,.77],[.81,.23,.44]); return out;
}
/** Sweep: for each group name, the distinct (N, face sides) isohedra found over the special seeds. */
export function sweepIsohedra(hull,groups=['T','Th','Td','D2d','D3d','D4d']){
  const res=[]; for(const g of groups){ const G=group(g), seen=new Set();
    for(const sd of specialSeeds(G)){ const r=testIsohedron(hull,G,sd); if(!r) continue; const k=r.N+'/'+r.sides+'/'+r.area.toFixed(4); if(seen.has(k)) continue; seen.add(k); res.push({group:g,seed:sd.map(x=>+x.toFixed(4)),...r}); } }
  return res;
}

/* ---------- registry ---------- */
/** hull, trapezohedron and dipyramid come from polyhedra.js (passed in: the src/ bundler allows no import cycles).
 *  Entry fields: id, sides (N), label, family (picker group), read 'up'|'down', verts(), labels (full length, or a getter), labelFaces, edgeNumbers, mult (mapped: every value appears mult times),
 *  variantOf/variant (grammar dN~variant), curved (sphere zone triangles are stable but void), unequal (numbered faces not congruent), smooth (void faces get sphere normals). */
/** Read-down shapes that keep the old printing (numeral on the face that is down): listed in the design doc. */
export const ANTI_KEEP=new Set([]);
/** Entries a mapped carrier can borrow its shape from: the plain dN even-N (readable-top trapezohedra and bipyramids) and Catalan entries. */
const isCarrier=o=>/^d\d+$/.test(o.id)&&(o.family==='even'||o.family==='catalan')&&o.sides>=6;   // plain dN entries only; all of them are centrosymmetric (read up: a face is on top)
/** Smallest carrier with at least N faces (highest numbered share N/M): the even N 6..50 readable-top shapes, d60 and d120 (read up). */
export function carrierFor(list,N){ let best=null; for(const o of list){ if(!isCarrier(o)||o.sides<N) continue; if(!best||o.sides<best.sides) best=o; } return best; }
/** Mapped carrier die for N: the carrier's faces, the first N (face order) numbered 1..N (twice over when M = 2N), the rest blank and void (re-rolled). Exact by symmetry because every carrier face is equivalent. */
function mappedCarrier(id,N,c){ const M=c.sides, mult=Math.floor(M/N), used=N*mult, [base,v]=id.split('~'), o={id,sides:N,label:`d${N} on d${M} (mapped)`,family:'mapped',read:'up',carrier:'d'+M,voids:M-used,mult,nfaces:used,
    verts:c.verts,labels:range(1,M),labelFaces:faces=>faces.map((f,i)=>i<used?i%N+1:null)};
  return v?Object.defineProperties({id,sides:N,variantOf:base,variant:v},Object.getOwnPropertyDescriptors(o)):o; }
/** The "faceted and pushed-out" solids whose seed is a free parameter (docs/design/oddball-dice-design.md, "Owner pass 2"): the id, its spiky (pre-pass-2) seed and its spherical default seed. */
export const ROUND_SHAPES=['d24~hexakis','d24~triakis','d24~tetrakis','d24~pent','d12~triakis','d48','d60','d60~triakis','d60~pentakis','d60~pent','d120'];
export const SPIKY_SEEDS={'d24~hexakis':[1,.5,.2],'d24~triakis':[1,1,Math.SQRT2-1],'d24~tetrakis':[0,1,2],'d24~pent':[1,1/1.8393,1.8393],'d12~triakis':[1,1,3],'d48':[1,1+Math.SQRT2,1+2*Math.SQRT2],'d60':[1,1,PHI**3],'d60~triakis':[0,2+PHI,1/PHI],'d60~pentakis':[0,1,3*PHI],'d60~pent':[.2,.55,1],'d120':[0.2767,-0.0934,0.7192]};
/** Roundness slider (owner pass 5a): lowest allowed slider value per shape (tools/oddball/round-bounds.mjs; 100 = the spherical default). ROUND_NONE: the default already sits on the rolling-angle threshold, so no slider. */
export const ROUND_MIN={'d120':89,'d60':88,'d48':85,'d60~pent':91,'d24~triakis':74,'d24~pent':74,'d60~triakis':0,'d60~pentakis':0};
export const ROUND_NONE=['d12~triakis','d24~hexakis','d24~tetrakis'];
export const hasRound=id=>Object.prototype.hasOwnProperty.call(ROUND_MIN,id);
/** Seed at roundness pct (0..100) of a ROUND_SHAPES die: normalize((1-u) spiky + u default), u = pct/100. */
export function roundSeed(def,id,pct){ const nrm=v=>{ const l=Math.hypot(...v); return v.map(x=>x/l); }, d=nrm(def), sp=nrm(SPIKY_SEEDS[id]), u=pct/100; return nrm(d.map((x,i)=>u*x+(1-u)*sp[i])); }
/** Split a roundness id: 'd48~round=40' -> {base:'d48', pct:40}, 'd24~triakis=40' -> {base:'d24~triakis', pct:40}; null for anything else. */
export function parseRoundId(id){ const m=/^(d\d+)~(round|[a-z0-9]+)=(\d+)$/.exec(id); if(!m) return null; const base=m[2]==='round'?m[1]:m[1]+'~'+m[2]; return {base,pct:+m[3]}; }
export const roundId=(base,pct)=>pct>=100?base:base.includes('~')?base+'='+pct:base+'~round='+pct;
export function makeOddballs(hull, trapezohedron, dipyramid){
  const keep=f=>{ let c; return ()=>(c||(c=f())).map(v=>v.clone()); };   // main scales vertices in place: hand out copies
  const faceCount=f=>{ let c; return ()=>c??(c=f()); };
  const variant=(id,o)=>{ const [base,v]=id.split('~'); return Object.defineProperties({id,sides:+base.slice(1),variantOf:base,variant:v},Object.getOwnPropertyDescriptors(o)); };
  // read direction from the orbit itself: every plane has a parallel opposite -> a face is on top, read up; otherwise read the face down
  const solid=(id,label,family,G,seed)=>{ let rd; const o={sides:+id.split('~')[0].slice(1),label,family,pgroup:G,seed,verts:keep(()=>orbitSolid(hull,group(G),seed)),labels:null,
      get layout(){ return this.sides>4&&this.read==='down'&&!ANTI_KEEP.has(id)?'edges':undefined; }, edgeNumbers:antipodeItems,
      get read(){ if(!rd){ const orb=orbit(group(G),seed); rd=orb.every(a=>orb.some(b=>a.dot(b)<-.999999))?'up':'down'; } return rd; }};
    return id.includes('~')?variant(id,o):Object.defineProperties({id},Object.getOwnPropertyDescriptors(o)); };
  // long dice: a prism with pointed (void) ends; each value is printed once on a side face at the antipode of the face that gives it (clip-safe, see antipodeItems). Owner pass 5b: this face numbering is the only one (the old staggered-edge numbering is retired)
  const long=n=>variant('d'+n+'~long',{label:'d'+n+' long (elongated '+n+'-gonal bipyramid)',family:'long',read:'down',layout:'edges',faceNumbers:true,nfaces:n,verts:keep(()=>longDie(n)),labels:range(1,3*n),labelFaces:longLabels,edgeNumbers:n===3?(f=>longEdges(f)):antipodeItems});   // d3~long: the antipodal edge is too sharp for one clip-safe numeral, so it prints two numbers per face like d3~barrel (longEdges)
  // default odd N: a sphere cut by the planes of an N-gonal prism; numbers on the N side planes, caps and the sphere between are void
  const barrel=(n,asVariant=false)=>{ const ds=(c=>sphereDiePlanes(n,c.e,c.dc,c.fan).ds/(1+(c.spike||0)))(sphereCfg(n)), pred=f=>Math.abs(f.n.z)<1e-6&&Math.abs(f.d-ds)<1e-6, cloud=faceCount(()=>dedupe(sphereDie(n))), count=faceCount(()=>hullFast(cloud()).length);
        const o={id:'d'+n,sides:n,label:'d'+n+' barrel (truncated sphere)',family:'odd',read:'down',layout:'edges',curved:true,smooth:true,nfaces:n,verts:keep(cloud),get labels(){ return range(1,count()); },labelFaces:f=>longLabels(f,pred),edgeNumbers:n%2?(f=>longEdges(f,pred)):antipodeItems}; if(asVariant) delete o.id; return asVariant?variant('d'+n+'~barrel',o):o; };
  const mapped=(id,verts,labels,mult)=>variant(id,{label:id.split('~')[0]+' on '+id.split('~')[1]+' (mapped)',family:'mapped',read:'up',verts:keep(verts),labels,mult});
  const prism=variant('d7~prism',{label:'d7 pentagonal prism',family:'odd',prismKind:true,read:'down',layout:'edges',unequal:true,nfaces:7,verts:keep(()=>prismVerts(5,PRISM_HH)),labels:range(1,7),labelFaces:prismLabels,edgeNumbers:prismEdges});
  const roundCount=faceCount(()=>hullFast(dreidelVerts({round:true})).length);   // the dome is many small faces: all void but the four sides
  const dreidelRound=variant('d4~dreidelround',{label:'Round-bottom dreidel (tips when it slows)',family:'dreidel',dreidel:true,dreidelRound:true,smooth:true,read:'up',layout:'edges',nfaces:4,verts:()=>dreidelVerts({round:true}),get labels(){ return range(1,roundCount()); },labelFaces:dreidelLabels,edgeNumbers:dreidelEdges});
  const dreidel=variant('d4~dreidel',{label:'Dreidel (nun gimel hey shin)',family:'dreidel',dreidel:true,read:'up',layout:'edges',nfaces:4,verts:()=>dreidelVerts(),displayVerts:()=>dreidelVerts({tip:DREIDEL_DISPLAY_TIP}),labels:range(1,10),labelFaces:dreidelLabels,edgeNumbers:dreidelEdges});
  const list=[
    {id:'d2',sides:2,label:'d2 coin',family:'odd',read:'up',verts:keep(()=>coin()),labels:range(1,50),labelFaces:coinLabels},
    {id:'d2~square',variantOf:'d2',variant:'square',sides:2,label:'d2 coin, square edge',family:'odd',read:'up',verts:keep(()=>coin({bevelDeg:90})),labels:range(1,26),labelFaces:coinLabels},
    mapped('d2~d6',()=>signs(1,1,1),[1,1,1,2,2,2],3),
    dreidel, dreidelRound,
    barrel(3), long(3), mapped('d3~d6',()=>signs(1,1,1),[1,2,3,3,2,1],2),
    barrel(5), long(5), mapped('d5~d10',()=>trapezohedron(5),[1,2,3,4,5,1,2,3,4,5],2),
    barrel(7), long(7), prism, mapped('d7~d14',()=>trapezohedron(7),[1,2,3,4,5,6,7,1,2,3,4,5,6,7],2),
    {id:'d18',sides:18,label:'d18 enneagonal trapezohedron',family:'even',read:'up',verts:keep(()=>trapezohedron(9)),labels:range(1,18)},
    solid('d24','d24 deltoidal icositetrahedron','catalan','Oh',[1,1,1+Math.SQRT2]),
    solid('d30','d30 rhombic triacontahedron','catalan','Ih',[0,0,1]),
    solid('d120','d120 disdyakis triacontahedron','catalan','Ih',[0.1574,-0.9976,-0.8023]),   // owner round 2: MORE spherical (split points pushed out): inradius/circumradius 0.936 (old [1,2.1,3.7] 0.898), adjacent-face angles 9.0 to 23.4 degrees, from a 120-seed scan; see the design doc
    // isohedra from the group sweep (Phase 1 item 2)
    solid('d4~disphenoid','d4 tetragonal disphenoid','isohedra','D2d',[1,1,.6]),
    solid('d4~rhombic','d4 rhombic disphenoid','isohedra','D2',[.4,.6,1]),
    solid('d6~trapezohedron','d6 trigonal trapezohedron (chiral)','isohedra','D3',[.9,.3,.8]),
    solid('d6~rhombohedron','d6 rhombohedron','isohedra','D3d',[0,.5,1]),
    solid('d8~scalenohedron','d8 tetragonal scalenohedron','isohedra','D2d',[.5,.8,.6]),
    solid('d12~scalenohedron','d12 hexagonal scalenohedron','isohedra','D3d',[.3,.5,.8]),
    solid('d12~tetartoid','d12 tetartoid (chiral)','isohedra','T',[1,.35,.8]),
    solid('d12~deltoidal','d12 deltoidal dodecahedron','isohedra','Td',[1,1,.4]),
    solid('d12~triakis','d12 triakis tetrahedron','catalan','Td',[-0.17317178,-0.17317178,0.96954787]),
    solid('d24~hexakis','d24 hexakis tetrahedron','isohedra','Td',[-0.03162534,0.81903783,-0.57286724]),
    solid('d24~dyakis','d24 dyakis dodecahedron','isohedra','Th',[1,.5,.2]),
    // Catalan solids not in the standard set
    solid('d24~triakis','d24 triakis octahedron','catalan','Oh',[-0.69631284,-0.69631284,0.17405996]),
    solid('d24~tetrakis','d24 tetrakis hexahedron','catalan','Oh',[0,-0.81939181,0.57323386]),
    solid('d24~pent','d24 pentagonal icositetrahedron (chiral)','catalan','O',[-0.26993564,-0.3782705,0.88546382]),
    solid('d48','d48 disdyakis dodecahedron','catalan','Oh',[-0.40982761,-0.23532033,0.88128637]),
    solid('d60','d60 deltoidal hexecontahedron','catalan','Ih',[-0.58312878,0.74878348,-0.31509384]),
    solid('d60~triakis','d60 triakis icosahedron','catalan','Ih',[0,0.99388466,0.11042318]),
    solid('d60~pentakis','d60 pentakis dodecahedron','catalan','Ih',[0,0.15689972,0.98761454]),
    solid('d60~pent','d60 pentagonal hexecontahedron (chiral)','catalan','I',[-0.92823184,0.2222507,0.29831238]),
  ];
  // even N 18-50 by the readable-top rule, skipping the N that already have a better named shape (18, 24, 30, 48)
  for(let N=22;N<=50;N+=2){ if([24,30,48].includes(N)) continue; const h=N/2;
    list.push({id:'d'+N,sides:N,label:'d'+N+' '+h+'-gonal '+(N%4===2?'trapezohedron':'bipyramid'),family:'even',read:'up',verts:keep(N%4===2?()=>trapezohedron(h):()=>dipyramid(h,1)),labels:range(1,N)}); }
  const gemDie=N=>{ const o={sides:N,label:'d'+N+' gem (polygon facets)',family:'tuned',read:'down',layout:'edges',tuned:true,gem:true,unequal:true,generated:N>13,verts:keep(()=>tunedVerts(N)),labels:range(1,N),edgeNumbers:antipodeItems};
    return variant('d'+N+'~gem',o); };
  // ~gum: round flats, a sphere with circular flats cut by the best packing of N circles; the sphere gaps between the flats are void (a rest there leans and is thrown again)
  const gumDie=N=>variant('d'+N+'~gum',{label:'d'+N+' gum (round flats)',family:'tuned',read:'down',layout:'edges',tuned:true,gum:true,curved:true,smooth:true,unequal:true,generated:N>13,nfaces:N,verts:keep(()=>gumVerts(N)),get labels(){ return range(1,faceCount(()=>hullFast(dedupe(gumVerts(N))).length)()); },labelFaces:f=>gumLabels(N,f),edgeNumbers:antipodeItems});
  // Phase 2: odd N 9..25 (sphere default, ~long, mapped ~d2N) and a mapped carrier for every other N in 2..120 (docs/design/oddball-dice-design.md, "Phase 2 results")
  const nativeFor=n=>list.find(o=>o.id==='d'+n);
  for(let n=9;n<=25;n+=2){ const gen=n>13, sp=barrel(n), lg=long(n); if(gen){ sp.generated=true; lg.generated=true; } list.push(sp,lg); if(n>=9){ const bb=barrel(n,true); bb.generated=true; list.push(bb); }
    const c=nativeFor(2*n); if(c){ const m=mappedCarrier('d'+n+'~d'+2*n,n,c); m.generated=true; list.push(m); } }
  // even N 4..24: ~barrel and ~long as variants only (plain dN stays the named die); the antipode of a side face is the opposite side face, so the numerals use antipodeItems; exact by symmetry, no fairness record
  for(let n=4;n<=24;n+=2){ const bb=barrel(n,true), lg=long(n); bb.generated=true; lg.generated=true; list.push(bb,lg); }
  for(let N=9;N<=120;N++){ if(N===100||[10,12,14,16,20].includes(N)||list.some(o=>o.id==='d'+N)) continue;
    const c=carrierFor(list,N); if(!c) continue;
    const m=mappedCarrier('d'+N,N,c); m.generated=true; list.push(m);
    if(TUNED[N]){ const mm=mappedCarrier('d'+N+'~mapped',N,c); mm.generated=true; list.push(mm); } }   // dN~mapped names the carrier explicitly (listed only while plain dN means the gem, see defaultVariant)
  // gem: tuned truncated spheres with polygon facets (docs/design/oddball-dice-design.md, "Tuned truncated spheres"): native, N flat faces, no void faces, read the face down, numeral at its antipode. A variant everywhere; plain dN means the gem only through defaultVariant (record passes the fairness threshold).
  for(const N of tunedSides()) list.push(gemDie(N));
  // gum: round flats for every N with a stored packing (odd N 5..13 prototypes)
  for(const N of gumSides()) list.push(gumDie(N));
  list.roundSolid=(newId,baseId,seed)=>{ const b=list.find(o=>o.id===baseId), o=solid(newId,b.label+' (rounded)',b.family,b.pgroup,seed); o.round=true; o.labels=range(1,o.sides); return o; };   // a ROUND_SHAPES die at another seed (registerRound in polyhedra.js)
  list.forEach(o=>{ const dsc=Object.getOwnPropertyDescriptor(o,'labels'); if(!dsc||(!dsc.get&&!dsc.value)) o.labels=range(1,o.sides); });
  return list;
}

/* ---------- tuned truncated spheres: N planes tuned so every face is equally likely to be the resting face (docs/design/oddball-dice-design.md, "Tuned truncated spheres") ---------- */
/** Dual points q_i = n_i/d_i of the planes of dN~gem (decoded on first use), or null. */
export function tunedDual(N){
  const b64=(globalThis.__TUNED_OVERRIDE&&globalThis.__TUNED_OVERRIDE[N])||TUNED[N]; if(!b64) return null;   // __TUNED_OVERRIDE: tools/oddball/calibrate.mjs tries candidate planes without rebuilding the table
  return decodeDual(b64);
}
function decodeDual(b64){
  const bin=atob(b64), a=new Int16Array(bin.length/2); for(let i=0;i<a.length;i++){ const lo=bin.charCodeAt(2*i), hi=bin.charCodeAt(2*i+1); a[i]=((hi<<8)|lo)<<16>>16; }
  const out=[]; for(let i=0;i<a.length;i+=3) out.push(V(a[i]/TUNED_Q,a[i+1]/TUNED_Q,a[i+2]/TUNED_Q));
  return out;
}
/** Vertices of the tuned solid {n_i.x <= d_i}: the polar dual of the hull of the dual points (every plane contributes a face). */
/** The engine takes the body origin as the centre of mass, so the solid is translated until its (homogeneous) centroid is the origin: a near-sphere is very sensitive to a small offset. */
export function tunedVerts(N){ return comShift(hullFast(tunedDual(N)).map(f=>f.n.clone().multiplyScalar(1/f.d)),N); }
function comShift(vs,N){
  const faces=hullFast(vs), com=new THREE.Vector3(); let W=0;
  for(const f of faces){ const p0=f.pts[0]; for(let k=1;k<f.pts.length-1;k++){ const a=f.pts[k], b=f.pts[k+1], vol=Math.abs(p0.dot(new THREE.Vector3().crossVectors(a,b)))/6; com.add(p0.clone().add(a).add(b).multiplyScalar(vol/4)); W+=vol; } }
  com.multiplyScalar(1/W); const out=vs.map(v=>v.sub(com)); let a=(+N||7)*7919+1; for(let i=out.length-1;i>0;i--){ a=(Math.imul(a,1664525)+1013904223)>>>0; const j=a%(i+1); [out[i],out[j]]=[out[j],out[i]]; } return out;   // vertex order shuffled (see the design doc: the contact solver is order-sensitive)
}
/* ---------- ~gum: round flats (Pass 5b) ---------- */
/** Planes of dN~gum: N circular flats on the unit sphere, normals from the best packing of N circles (Tammes), depths d_i (flat radius sqrt(1-d^2)); [{n,d,u}]. Dual points like TUNED, from GUM_FLATS (or the test override globalThis.__GUM_OVERRIDE[N] used by tools/oddball/gum-flats.mjs). */
export function gumPlanes(N){
  const b64=(globalThis.__GUM_OVERRIDE&&globalThis.__GUM_OVERRIDE[N])||GUM_FLATS[N]; if(!b64) return null;
  return decodeDual(b64).map(q=>{ const l=q.length(), n=q.clone().multiplyScalar(1/l), ax=Math.abs(n.z)<.9?V(0,0,1):V(1,0,0); return {n,d:1/l,u:ax.clone().addScaledVector(n,-n.dot(ax)).normalize()}; });
}
export const GUM_K=24;
/** Vertex cloud of dN~gum: each flat's circle (GUM_K points, clipped by the others), plus one sphere point in the middle of every gap triangle of the packing so the gaps are round; centred on the centre of mass. */
export function gumVerts(N){
  const planes=gumPlanes(N), pts=truncatedSphere(planes,GUM_K);
  for(const f of hullFast(planes.map(p=>p.n.clone()))){ const c=new THREE.Vector3(); f.pts.forEach(p=>c.add(p)); c.normalize(); if(planes.every(p=>p.n.dot(c)<=p.d-1e-4)) pts.push(c); }
  return comShift(dedupe(pts),N);
}
/** Labels of the hull faces of dN~gum: 1..N on the flats (a face whose normal is a plane normal), null on the sphere gap triangles. */
export function gumLabels(N,faces){ const nr=gumPlanes(N).map(p=>p.n); return faces.map(f=>{ const k=nr.findIndex(n=>n.dot(f.n)>1-1e-7); return k>=0?k+1:null; }); }
export const gumSides=()=>Object.keys(GUM_FLATS).map(Number);
export const tunedMeta=N=>TUNED_META[N]?{maxRel:TUNED_META[N][0]/1000,minInr:TUNED_META[N][1]/1000}:null;
export const tunedSides=()=>Object.keys(TUNED).map(Number);

/* ---------- grammar helpers (docs/design/oddball-dice-design.md, "Controls and grammar refinement") ---------- */
/** Every `~name` is the true polyhedron name (or the die's own kind: long, barrel, prism, gem, gum, mapped, a carrier dM, square). No legacy aliases: the only old id kept is `rd12` (SHAPE_ALIASES in polyhedra.js, saved settings). Pass 5b renames: `~sphere` is now `~barrel` (the default of the odd N 3..25), `~tuned` is now `~gem`, the face-numbered `~longface` is plain `~long`. `~barrel` resolves to that default and to nothing else. */
export const VARIANT_ALIASES={};
/* The fairness threshold (percent) of the approximated dice: a Play setting (state.fairMin in main.js), not part of a die design. Dice with a fairness record below it are hidden from the lists and typed notation falls back to the exact die. */
let FAIR_MIN=FAIR_DEFAULT;
export const setFairMin=v=>{ const x=+v; FAIR_MIN=Number.isFinite(x)?Math.min(100,Math.max(0,x)):FAIR_DEFAULT; };
export const getFairMin=()=>FAIR_MIN;
/** Is this registry entry shown at threshold thr? Only approximated dice (gum, gem, prism) are filtered; no record counts as not passing (shown only at thr 0). */
export const fairOk=(o,thr=FAIR_MIN)=>{ const k=fairKind(o); return !k||passesFair(k,o.sides,thr); };
/** Fairness line of an approximated entry ('97.4% fair', 'unrated') or '' for an exact die. */
export const fairLine=o=>{ const k=fairKind(o); return k?fairText(k,o.sides):''; };
/** What plain dN means at threshold thr: the gem die when the default is a mapped carrier (no natural die of that N) and the gem's stored record passes, else null (the registry default). */
export function defaultVariant(shapes,N,thr=FAIR_MIN){ const d=shapes['d'+N], g=shapes['d'+N+'~gem']; return d&&(d.family==='mapped'||(d.curved&&N>=9))&&g&&fairOk(g,thr)&&thr>0?'gem':null; }   // d3, d5 and d7 keep the barrel (owner); from d9 on a passing gem replaces the barrel or mapped carrier as plain dN (dN~barrel / dN~mapped then name them)
export const N_MIN=2;
export const N_MAX=120;
const ROUND_LIST=()=>Object.keys(ROUND_MIN).join(', ');
/** The variants a die of N sides has: [{variant, id, mapped, label}] (default first, as variant ''). shapes = the SHAPES registry. */
export function variantList(shapes,N,thr=FAIR_MIN){
  const base=shapes['d'+N]; if(!base) return [];
  const dv=defaultVariant(shapes,N,thr), dflt=dv?shapes['d'+N+'~'+dv]:base, row=(o,variant,id)=>({variant,id,mapped:o.family==='mapped',tuned:o.family==='tuned',approx:!!fairKind(o),label:o.label});
  return [{...row(dflt,'',dv?'d'+N+'~'+dv:'d'+N),...(!dv&&base.curved&&base.layout==='edges'?{barrelDefault:true}:{})},
    ...Object.values(shapes).filter(s=>s.variantOf==='d'+N&&!s.round&&!(dv&&s.variant===dv)&&!(!dv&&(s.variant==='mapped'||(s.variant==='barrel'&&N%2)))&&fairOk(s,thr)).map(s=>row(s,s.variant,s.id))];
}
export const supportedSides=shapes=>[...new Set([...Object.keys(shapes).filter(k=>/^d\d+$/.test(k)).map(k=>+k.slice(1)),...Object.values(shapes).filter(s=>s.sides).map(s=>s.sides)])].filter(n=>n!==100).sort((a,b)=>a-b);
export const mappedTag=(shapes,id)=>shapes[id]&&shapes[id].family==='mapped'?' (mapped)':'';
/** "d7~long" style canonical text with the mapped tag, for the chip, result line and history. */
export const canonLabel=(shapes,id)=>id+mappedTag(shapes,id);
/** Resolve the text after "~" for N sides: {variant: canonical name or null (the default die)} or {error}. */
export function resolveVariant(shapes,N,raw){
  const name=String(raw).trim().toLowerCase(), vs=variantList(shapes,N);
  if(!vs.length){ const sup=supportedSides(shapes), lo=[...sup].reverse().find(n=>n<N), hi=sup.find(n=>n>N), near=[lo,hi].filter(Boolean).map(n=>'d'+n).join(' or ');
    return {error:N<N_MIN||N>N_MAX?`d${N} is out of range (N is ${N_MIN} to ${N_MAX})`:`d${N} is not available${near?' (nearest: '+near+')':''}`}; }
  { const rm=/^([a-z0-9]+)=(.*)$/.exec(name), bare=name==='round';   // ~round=NN / ~name=NN: the roundness of a die with a free seed
    if(rm||bare){ const rname=rm?rm[1]:'round', base=rname==='round'?'d'+N:'d'+N+'~'+rname, shown='d'+N+'~'+name;
      if(!hasRound(base)&&!ROUND_NONE.includes(base)&&!(rname==='round'&&ROUND_NONE.includes(base))) return {error:rname==='round'?`d${N} has no roundness (only ${ROUND_LIST()} do)`:`d${N}~${rname} has no roundness (only ${ROUND_LIST()} do)`};
      if(ROUND_NONE.includes(base)) return {error:`d${N}~${rname} has no roundness range: it is already as pointy as a die that rolls well allows`};
      if(!rm||!/^\d+$/.test(rm[2])) return {error:`${shown} needs a number: ${rname==='round'?'d'+N+'~round':'d'+N+'~'+rname}=${ROUND_MIN[base]} to 100`};
      const pct=+rm[2], lo=ROUND_MIN[base]; if(pct>100||pct<lo) return {error:`${shown} is out of range: ${base} roundness runs from ${lo} to 100`};
      return pct===100?{variant:base.includes('~')?base.split('~')[1]:null}:{variant:base.includes('~')?base.split('~')[1]+'='+pct:'round='+pct,round:true}; } }
  let key=Object.prototype.hasOwnProperty.call(VARIANT_ALIASES,name)?VARIANT_ALIASES[name]:name;
  if(key&&!vs.some(v=>v.variant===key)&&/^[a-z]+$/.test(key)){   // shortest unique prefix: d6~tr = d6~trapezohedron (an exact name or alias always wins)
    const pre=[...new Set(vs.map(v=>v.variant).filter(x=>x&&x.startsWith(key)))];
    if(pre.length===1) key=pre[0]; else if(pre.length>1) return {error:`d${N}~${name} could be ${pre.map(v=>'d'+N+'~'+v).join(', ')}; type a few more letters`}; }
  if(key==='') return {variant:null};
  if(key==='barrel'&&N%2&&shapes['d'+N].curved&&!defaultVariant(shapes,N)) return {variant:null};   // d7~barrel is the default barrel die; the canonical form drops it
  { const dv=defaultVariant(shapes,N); if(dv&&key===dv) return {variant:null}; }   // the die plain dN means at this threshold
  { const o=shapes['d'+N+'~'+key]; if(o&&!fairOk(o)){ const k=fairKind(o), p=fairPct(k,N);   // an approximated die below the fairness setting: use the exact die of N and say so
      return {variant:null,note:`d${N}~${key} is ${p==null?'unrated':p.toFixed(1)+'% fair'}, below your ${FAIR_MIN}% setting for approximate dice: using ${shapes['d'+N].family==='mapped'?'the mapped d'+N:'the exact d'+N}`}; } }
  if(key==='mapped'&&shapes['d'+N].family==='mapped'&&!vs.some(v=>v.variant==='mapped')) return {variant:null};
  if(key==='barrel'&&N%2&&shapes['d'+N].curved&&!vs.some(v=>v.variant==='barrel')) return {variant:null};   // the default die of this N is the mapped carrier
  const hit=vs.find(v=>v.variant===key); if(hit) return {variant:hit.variant};
  const opts=vs.filter(v=>v.variant); const list=['d'+N+' (default)',...opts.map(v=>'d'+N+'~'+v.variant+(v.mapped?' (mapped)':''))].join(', ');
  return {error:opts.length?`d${N}~${name} is not a variant of d${N}. Valid: ${list}`:`d${N} has no ~variants (only the plain d${N})`};
}
/** One-line description of a registry entry: what it is, fair or mapped, how it reads. */
export function describeShape(shapes,id){
  const o=shapes[id]; if(!o) return '';
  const nfaces=o.curved?null:o.labels.length, kind=o.carrier?`Mapped: a ${o.carrier} carrier with ${o.sides*(o.mult||1)} numbered faces${o.voids?` and ${o.voids} blank void face${o.voids>1?'s':''} (re-rolled, about ${(o.sides*o.mult/(o.sides*o.mult+o.voids)*100).toFixed(0)}% of throws count)`:' (every value twice)'}; exact, but not a true d${o.sides}.`:o.family==='mapped'?`Mapped: a ${o.labels.length}-faced die whose numbers repeat, so every value stays equally likely (a stand-in, not a true d${o.sides}).`
    :o.gum?`${fairOk(o)?'Approximate':'Experimental'} (${fairLine(o)}): a sphere with ${o.sides} round flats, one per number, cut by the best packing of ${o.sides} circles; a rest on the curved gap between flats leans and is thrown again.`
    :o.gem?`${fairOk(o)?'Approximate':'Experimental'} (${fairLine(o)}): tuned truncated sphere: ${o.sides} flat polygon faces cut from a sphere, the planes tuned so every face is about equally likely; no void faces, not symmetric.`
    :o.prismKind?`${fairOk(o)?'Approximate':'Experimental'} (${fairLine(o)}): pentagonal prism with caps, tuned so every value is about equally likely.`
    :o.family==='long'?`Long die: a prism with pointed ends, fair by symmetry; each number sits on a side face, clear of its edges.`
    :o.curved?`Native: fair barrel die (a truncated sphere): ${o.sides} numbered sides, the rounded ends are re-rolled.`
    :o.sides===2?`Coin: two numbered faces, the rim is re-rolled.`
    :`Fair ${nfaces||o.sides}-sided solid (every numbered face is congruent).`;
  const how=o.family==='mapped'||o.read==='up'?'Reads the top face.':'Reads the face on the table; the numeral on top is its antipode.';
  return `${o.label}. ${kind} ${how}`;
}
/** Numbered faces of an entry (long dice: the N side faces, not the end facets; mapped carriers: the faces that carry a number). */
export const numberedFaces=o=>o.nfaces!=null?o.nfaces:o.labels.length;
/** Tiny face-count hint for a list entry: numbered faces ("7f"); the coin says "coin". */
export const faceHint=o=>(o.id==='d2'||o.id==='d2~square')?'coin':(numberedFaces(o)+'f');
