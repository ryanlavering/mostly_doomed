// Die geometry: flat numbered faces, optional rounded edge strips and vertex patches, filigree drawn into the atlas (4.1 factoring step S4).
import * as THREE from 'three';
import { LAYOUT_UNIT } from './atlas.js';
import { fillKeep } from './faceink.js';
import { V } from './util.js';

/* ---------- geometry: flat numbered faces + (optional) rounded edge strips and vertex patches ---------- */
export const slerp=(a,b,t)=>{const th=Math.acos(THREE.MathUtils.clamp(a.dot(b),-1,1)); if(th<1e-6) return a.clone();
  return a.clone().multiplyScalar(Math.sin((1-t)*th)).addScaledVector(b,Math.sin(t*th)).multiplyScalar(1/Math.sin(th));};

/* Filigree: vector ornament along each face edge, drawn into the number atlas. Etched into the bump map (darken) and
   written to the mask's green channel (lighten) so the shader can fill it with enamel. poly = face corners in atlas px (x right, y up). */
const LITE_FLAT=typeof location!=='undefined'&&new URLSearchParams(location.search).has('lite');   // ?lite is the test-only render profile (PD-178): the 0.6 px softening of every filigree stroke is a canvas filter pass per stroke, 3-6 s of software rendering per build of a filigree look; tests need the enamel painted, not softened
let FILI_TMP=null;
export function drawFiligree(atlas,col,row,poly,rp,insetPx,style,soft,keep){      // keep: the face's numeral keep-out boxes (atlas.info[i].keep, faceink.js): no filigree is drawn inside them
  const cell=atlas.cell, k=Math.max(.3,1-insetPx/rp), Q=poly.map(([x,y])=>[x*k,-y*k]), lw=Math.max(2.2,rp*.034);
  for(const [img,colr,comp,blur] of [[atlas.bump.image,'#000','darken',soft*.5],[atlas.mask.image,'#0f0','lighten',.6]]){
    const G=img.getContext('2d'); if(!FILI_TMP||FILI_TMP.width!==cell) FILI_TMP=Object.assign(document.createElement('canvas'),{width:cell,height:cell}); const g=FILI_TMP.getContext('2d'); g.save(); g.clearRect(0,0,cell,cell);   // drawn on a cell-sized layer, the keep-out is cut out of it, then the layer is laid on the atlas
    g.translate(cell/2,cell/2); g.strokeStyle=g.fillStyle=colr; g.lineCap=g.lineJoin='round'; g.lineWidth=lw; if(blur&&!LITE_FLAT) g.filter=`blur(${blur}px)`;
    const dot=(x,y,r,fill)=>{ g.beginPath(); g.arc(x,y,r,0,7); fill?g.fill():g.stroke(); };
    for(let i=0;i<Q.length;i++){
      const A=Q[i], B=Q[(i+1)%Q.length], dx=B[0]-A[0], dy=B[1]-A[1], L=Math.hypot(dx,dy), ux=dx/L, uy=dy/L, mx=(A[0]+B[0])/2, my=(A[1]+B[1])/2;
      let nx=-uy, ny=ux; if(nx*mx+ny*my>0){nx=-nx; ny=-ny;}                    // inward normal
      const at=(s,o)=>[A[0]+ux*s+nx*o, A[1]+uy*s+ny*o], line=(s0,s1,o)=>{ g.beginPath(); g.moveTo(...at(s0,o)); g.lineTo(...at(s1,o)); g.stroke(); }, trim=rp*.13;
      if(style==='scroll'){
        const n=Math.max(2,Math.round((L-2*trim)/(rp*.8))), p=(L-2*trim)/n, amp=rp*.085, rc=rp*.05;
        g.beginPath(); for(let s=0;s<=L-2*trim;s+=2){ const [x,y]=at(trim+s,amp*Math.sin(2*Math.PI*s/p)); s?g.lineTo(x,y):g.moveTo(x,y); } g.stroke();
        for(let j=0;j<n;j++){ const [x,y]=at(trim+p*(j+.25),amp+rc); dot(x,y,rc,false); dot(x,y,lw*.7,true);
          const [x2,y2]=at(trim+p*(j+.75),-amp-rc*.9); dot(x2,y2,rc*.55,true); }
        line(trim*.5,L-trim*.5,-amp-rc*2.6);
      } else if(style==='beads'){
        const n=Math.max(3,Math.round((L-2*trim)/(rp*.15)));
        for(let j=0;j<=n;j++){ const [x,y]=at(trim+(L-2*trim)*j/n,0); dot(x,y,lw*1.35,true); }
        line(trim*.5,L-trim*.5,lw*4.2); line(trim*.5,L-trim*.5,-lw*4.2);
      } else {
        line(trim*.5,L-trim*.5,0); line(trim*.5,L-trim*.5,lw*3.4);
        const n=Math.max(2,Math.round((L-2*trim)/(rp*.3))), p=(L-2*trim)/n;
        for(let j=0;j<n;j++){ const s=trim+p*(j+.5); g.beginPath(); g.moveTo(...at(s-p*.22,lw*6.5)); g.lineTo(...at(s,lw*10)); g.lineTo(...at(s+p*.22,lw*6.5)); g.stroke(); }
      }
    }
    for(const [x,y] of Q){ dot(x,y,rp*.05,false); dot(x,y,lw*1.1,true); }       // corner rosettes
    g.filter='none'; g.globalCompositeOperation='destination-out'; g.fillStyle=g.strokeStyle='#000'; fillKeep(g,keep); g.restore();
    G.save(); G.beginPath(); G.rect(col*cell,row*cell,cell,cell); G.clip(); G.globalCompositeOperation=comp; G.drawImage(FILI_TMP,col*cell,row*cell); G.restore();
  }
}

/* Many-faced oddballs (d120, shrink atlas): the faces are small triangles, so each numeral is fitted to its own face (a 2-digit number is not held to the size of '120') and the print is 1.25 x larger; the text box corner then sits at .81 of the inradius, inside the .78 rim limit with the glyph stroke, which is the box diagonal, not the glyph. */
const SMALL_FACE_FILL=1.25;

/** The shrunk position of one vertex: the point at distance d-R behind every face plane meeting there (least squares). Near-coplanar faces (the flat cap of a d3 barrel and its sphere-zone facets) make the system ill-conditioned: then it is pulled towards the original vertex v0 so the corner cannot fly off. Shared by edgesFrames and buildGeometry so both place the same corners. */
function shrinkVertex(fs,R,v0){
  const A=new THREE.Matrix3().set(0,0,0,0,0,0,0,0,0), b=new THREE.Vector3(), e=A.elements;
  for(const f of fs){ const n=f.n, q=[n.x,n.y,n.z]; for(let r=0;r<3;r++)for(let c=0;c<3;c++) e[c*3+r]+=q[r]*q[c]; b.addScaledVector(n,f.d-R); }
  if(Math.abs(A.determinant())<1e-6){ const l=1e-3; e[0]+=l; e[4]+=l; e[8]+=l; b.addScaledVector(v0,l); }
  return b.applyMatrix3(A.invert());
}
/** The face frames buildGeometry builds for layout 'edges' (shrunk, rounded faces; up = the die's long axis projected on the face, right = up x n), computed without an atlas so the numerals that straddle edges can be projected into each face's cell before the atlas is drawn.
 *  o = {cols, unit, cellCap}: atlas columns, atlas px per face inradius (atlas.unit) and the numbered-cell cap of truncated spheres. Returns [{C,n,up,right,r,opx,col,row,pts}] with pts the (rounded) face corners; the cell px of a point p of face i is ((p-C).right/opx, -(p-C).up/opx) from the cell centre. */
export function edgesFrames(faces, radius, numSize, o){
  if(radius>0){
    const R=Math.min(radius, 0.3*Math.min(...faces.map(f=>f.d))), byV=new Map(); faces.forEach(f=>f.idx.forEach(v=>{if(!byV.has(v))byV.set(v,[]); byV.get(v).push(f);}));
    const SV=new Map();
    for(const [v,fs] of byV){ const f0=fs[0]; SV.set(v,shrinkVertex(fs,R,f0.pts[f0.idx.indexOf(v)])); }
    faces=faces.map(f=>({...f, pts:f.idx.map(v=>SV.get(v).clone().addScaledVector(f.n,R))}));
    const em=new Map(); faces.forEach((f,i)=>f.idx.forEach((v,k)=>{ const w=f.idx[(k+1)%f.idx.length]; em.set(v+'_'+w,i); }));
    faces.forEach(f=>{ f.reach=f.idx.map((v,k)=>{ const w=f.idx[(k+1)%f.idx.length], j=em.get(w+'_'+v); return j==null?0:R*Math.sin(f.n.angleTo(faces[j].n)/2); }); });   // planar reach of the rim strip beyond each shrunk edge, up to its midline (round paint)
  }
  return faces.map((f,i)=>{
    const P=f.pts, n=f.n, m=P.length, p0=P[0], C=new THREE.Vector3(); let A=0;
    for(let k=1;k<m-1;k++){const a=new THREE.Vector3().subVectors(P[k],p0).cross(new THREE.Vector3().subVectors(P[k+1],p0)).length(); C.add(new THREE.Vector3().add(p0).add(P[k]).add(P[k+1]).multiplyScalar(a/3)); A+=a;}
    C.multiplyScalar(1/A);
    const up=Math.abs(n.z)>.999?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1).addScaledVector(n,-n.z).normalize(), right=new THREE.Vector3().crossVectors(up,n);
    let r=1e9; for(let k=0;k<m;k++){const a=P[k],b=P[(k+1)%m],oo=new THREE.Vector3().subVectors(b,a).cross(n).normalize(); r=Math.min(r,-new THREE.Vector3().subVectors(C,a).dot(oo));}
    const ic=o.cellCap!=null?Math.min(i,o.cellCap):i;
    return {C,n,up,right,r,opx:(numSize/.65)*r/o.unit,col:ic%o.cols,row:Math.floor(ic/o.cols),pts:P,reach:f.reach||null,idx:f.idx};
  });
}
/** The point of a convex face polygon (3D points P on a plane with normal n) that is furthest from every edge: the best centre for a face-centred numeral, which then has the most room on all sides. Irregular faces (kites, scalene triangles, trapezoids) have a centroid that is nearer some edges than others. Returns the centroid C unless the best point gains more than 3% of the inradius, so regular faces keep their exact centre. */
export function bestFaceCenter(P,n,C){
  const m=P.length; if(m<3) return C;
  const e1=new THREE.Vector3().subVectors(P[1],P[0]).normalize(), e2=new THREE.Vector3().crossVectors(n,e1).normalize();
  const Q=P.map(p=>{ const d=new THREE.Vector3().subVectors(p,C); return [d.dot(e1),d.dot(e2)]; });
  const sg=Q.reduce((s,q,k)=>{ const r=Q[(k+1)%m]; return s+(q[0]*r[1]-r[0]*q[1]); },0)>=0?1:-1;
  const E=Q.map((a,k)=>{ const b=Q[(k+1)%m], dx=b[0]-a[0], dy=b[1]-a[1], L=Math.hypot(dx,dy)||1; return [-sg*dy/L, sg*dx/L, a]; });   // inward normal, a point on the edge
  const dist=(x,y)=>{ let d=1e9; for(const [nx,ny,a] of E){ d=Math.min(d,(x-a[0])*nx+(y-a[1])*ny); } return d; };
  let x0=Math.min(...Q.map(q=>q[0])), x1=Math.max(...Q.map(q=>q[0])), y0=Math.min(...Q.map(q=>q[1])), y1=Math.max(...Q.map(q=>q[1]));
  const base=dist(0,0); let bx=0, by=0, bd=base;
  for(let lv=0;lv<4;lv++){ const G=15; for(let i=0;i<=G;i++) for(let j=0;j<=G;j++){ const x=x0+(x1-x0)*i/G, y=y0+(y1-y0)*j/G, d=dist(x,y)-1e-6*Math.hypot(x,y); if(d>bd){ bd=d; bx=x; by=y; } }
    const w=(x1-x0)/G*1.5, h=(y1-y0)/G*1.5; x0=bx-w; x1=bx+w; y0=by-h; y1=by+h; }
  if(!(bd>base*1.03)) return C;
  return C.clone().addScaledVector(e1,bx).addScaledVector(e2,by);
}
/** Corner rounding: every face pulled in by the clamped radius R (SV: shrunk vertex per original vertex id). */
export function shrinkFaces(faces, radius){
  let R=0, SV=null;
  if(radius>0){
    R=Math.min(radius, 0.3*Math.min(...faces.map(f=>f.d)));
    const byV=new Map(); faces.forEach(f=>f.idx.forEach(v=>{if(!byV.has(v))byV.set(v,[]); byV.get(v).push(f);}));
    SV=new Map();
    for(const [v,fs] of byV){
      const f0=fs[0], p=shrinkVertex(fs,R,f0.pts[f0.idx.indexOf(v)]);
      SV.set(v,{p, fs});
    }
    faces=faces.map(f=>({...f, pts:f.idx.map(v=>SV.get(v).p.clone().addScaledVector(f.n,R))}));
  }
  return {faces,R,SV};
}
/** The frame of a (shrunk) face: C = where the numeral sits, up/right = its axes, r = inradius about C. Shared by buildGeometry and the word fit. */
export function faceFrame(f, numRot, layout, wordAxis){
    const P=f.pts, n=f.n, m=P.length;
    const p0=P[0], C=new THREE.Vector3(); let A=0;
    for(let k=1;k<m-1;k++){const a=new THREE.Vector3().subVectors(P[k],p0).cross(new THREE.Vector3().subVectors(P[k+1],p0)).length();
      C.add(new THREE.Vector3().add(p0).add(P[k]).add(P[k+1]).multiplyScalar(a/3)); A+=a;}
    C.multiplyScalar(1/A); if(!layout&&!f.smooth) C.copy(bestFaceCenter(P,n,C));   /* face-centred numerals sit at the point with the most room (owner 2026-12-08) */
    let far=P[0]; P.forEach(p=>{if(p.distanceTo(C)>far.distanceTo(C)+1e-6) far=p;});
    const equi=P.every(p=>Math.abs(p.distanceTo(C)-far.distanceTo(C))<1e-4*far.distanceTo(C)+1e-6);
    const up=layout==='edges'?(Math.abs(n.z)>.999?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1).addScaledVector(n,-n.z).normalize()):new THREE.Vector3().subVectors(far,C).normalize();   // 'edges' (long dice): up is the die's long axis
    if(m===4&&equi&&layout!=='edges'){ up.copy(new THREE.Vector3().subVectors(P[1],P[0]).cross(n).normalize()); }   // squares: edge-aligned, like real d6 pips
    if(layout!=='tips'&&layout!=='edges') up.applyAxisAngle(n,THREE.MathUtils.degToRad(numRot));   // corner numbers must keep pointing at their vertices
    let right=new THREE.Vector3().crossVectors(up,n);
    if(wordAxis&&Math.abs(n.z)<.999){ right=new THREE.Vector3(0,0,1).addScaledVector(n,-n.z).normalize(); up.crossVectors(n,right); }   /* words on long-axis dice (PD-294.5): the text runs along the die's long axis, which is horizontal on the table once a side face is up */
    let r=1e9; for(let k=0;k<m;k++){const a=P[k],b=P[(k+1)%m],o=new THREE.Vector3().subVectors(b,a).cross(n).normalize();
      r=Math.min(r,-new THREE.Vector3().subVectors(C,a).dot(o));}
  return {C,up,right,r};
}
/** Word labels: per face, the outline for fitting text, in object units about the numeral point C with x = right, y = up: edges as outward half-planes [nx,ny,c] (inside: nx*x+ny*y <= c), the inradius r, the corner rounding R and rho = farthest corner / r. Same shrink and frame as buildGeometry, so the text lands where the numeral would. */
export function wordFrames(faces, radius, numRot, wordAxis){
  const {faces:sf,R}=shrinkFaces(faces,radius);
  return sf.map(f=>{
    const {C,up,right,r}=faceFrame(f,numRot,null,wordAxis), P=f.pts.map(p=>{ const d=p.clone().sub(C); return [d.dot(right),d.dot(up)]; });
    const cx=P.reduce((a,q)=>a+q[0],0)/P.length, cy=P.reduce((a,q)=>a+q[1],0)/P.length;
    const edges=P.map((a,i)=>{ const b=P[(i+1)%P.length]; let nx=b[1]-a[1], ny=a[0]-b[0]; const l=Math.hypot(nx,ny)||1; nx/=l; ny/=l; let c=nx*a[0]+ny*a[1]; if(nx*cx+ny*cy>c){ nx=-nx; ny=-ny; c=-c; } return [nx,ny,c]; });
    return {r,R,edges,rho:Math.max(...P.map(q=>Math.hypot(q[0],q[1])))/r};
  });
}
export function buildGeometry(faces, atlas, radius, numSize, numRot, opts={}){
  const pos=[],nor=[],uv=[],cb=[],rc=[]; let curRC=0; const panelF=opts.panel||0;
  let curCell=[0,0,1,1]; const frameOf=new Map();
  const maxHD=Math.max(...atlas.info.map(i=>i.halfDiag));   // one scale for every label so 8 and 10 print at the same size
  const push=(p,n,u,v)=>{pos.push(p.x,p.y,p.z); nor.push(n.x,n.y,n.z); uv.push(u,v); cb.push(...curCell); rc.push(curRC);};
  let R=0, SV=null; ({faces,R,SV}=shrinkFaces(faces,radius));   // R: clamped radius, SV: shrunk vertex per original vertex id
  // flat faces
  faces.forEach((f,i)=>{
    const P=f.pts, n=f.n, m=P.length, {C,up,right,r}=faceFrame(f,numRot,atlas.layout,opts.wordAxis);
    const ic=opts.cellCap!=null?Math.min(i,opts.cellCap):i, col=ic%atlas.cols, row=Math.floor(ic/atlas.cols), cu=(col+.5)/atlas.cols, cv=1-(row+.5)/atlas.rows;
    const opx=atlas.layout?(atlas.layout==='tips'?Math.max(1,numSize/.65):atlas.layout==='pips'&&numSize>.65?Math.sqrt(numSize/.65):numSize/.65)*r/(atlas.unit||LAYOUT_UNIT[atlas.layout]):atlas.shrink?SMALL_FACE_FILL*numSize*r/(atlas.info[ic].halfDiag||maxHD):numSize*r/maxHD;                      // object units per atlas pixel: text box fits numSize * inradius
    curCell=[col/atlas.cols,1-(row+1)/atlas.rows,(col+1)/atlas.cols,1-row/atlas.rows];
    frameOf.set(f.idx,{C,right,up,opx,cu,cv,cell:curCell});
    if(opts.frames) opts.frames[i]={C:C.clone(),n:n.clone(),up:up.clone(),right:right.clone(),r,opx,pts:P.map(p=>p.clone()),idx:f.idx,R};   // the solid export (export-solid.js) reads the same face frames
    const put=(p,nn=n,rcv=0)=>{const d=new THREE.Vector3().subVectors(p,C); curRC=rcv; if(f.smooth) nn=p.clone().normalize(); push(p,nn,cu+d.dot(right)/opx/(atlas.cols*atlas.cell), cv+d.dot(up)/opx/(atlas.rows*atlas.cell));};
    if(opts.filigree&&opts.filigree!=='none'&&atlas.layout!=='tips'&&!f.smooth){
      const poly=P.map(p=>{const d=new THREE.Vector3().subVectors(p,C); return [d.dot(right)/opx, d.dot(up)/opx];});
      drawFiligree(atlas,col,row,poly,r/opx,(panelF+.03)*r/opx,opts.filigree,opts.soft||3,atlas.info[ic].keep); }
    if(panelF>0){                                      // recessed panel: sloped rim wall + lowered floor
      const hP=(opts.panelDepth??.5)*.16*r, Cn=C.clone().addScaledVector(n,-hP), Q=P.map(p=>new THREE.Vector3().lerpVectors(C,p,1-panelF).addScaledVector(n,-hP));
      for(let k=0;k<m;k++){ const k2=(k+1)%m, a=P[k], b=P[k2];
        put(Cn,n,1); put(Q[k],n,1); put(Q[k2],n,1);
        const o=new THREE.Vector3().subVectors(b,a).cross(n).normalize(), rk=-new THREE.Vector3().subVectors(C,a).dot(o);
        const nw=n.clone().multiplyScalar(panelF*rk).addScaledVector(o,-hP).normalize();
        put(a,nw,0); put(b,nw,0); put(Q[k2],nw,1);  put(a,nw,0); put(Q[k2],nw,1); put(Q[k],nw,1); }
    } else for(let k=0;k<m;k++){put(C);put(P[k]);put(P[(k+1)%m]);}
  });
  curCell=[0,0,1,1];
  if(R>0){
    const BU=.001, BV=.999;                           // blank atlas corner: no paint, no bump
    // fr: an adjacent face's frame (edge strips): the strip is painted by the planar projection onto that face, so the numeral reads on across the round; null = blank
    const tri=(p0,n0,p1,n1,p2,n2,fr=null)=>{ const c=new THREE.Vector3().subVectors(p1,p0).cross(new THREE.Vector3().subVectors(p2,p0));
      const avg=n0.clone().add(n1).add(n2); if(c.dot(avg)<0){[p1,p2]=[p2,p1];[n1,n2]=[n2,n1];}
      curCell=fr?fr.cell:[0,0,1,1];
      const pu=p=>{ if(!fr) return [BU,BV]; const d=new THREE.Vector3().subVectors(p,fr.C); return [fr.cu+d.dot(fr.right)/fr.opx/(atlas.cols*atlas.cell), fr.cv+d.dot(fr.up)/fr.opx/(atlas.rows*atlas.cell)]; };
      push(p0,n0,...pu(p0));push(p1,n1,...pu(p1));push(p2,n2,...pu(p2)); curCell=[0,0,1,1]; };
    const S=8, L=3, at=(v,n)=>SV.get(v).p.clone().addScaledVector(n,R);
    // edge strips
    const edges=new Map();
    faces.forEach(f=>f.idx.forEach((v,k)=>{const w=f.idx[(k+1)%f.idx.length], key=Math.min(v,w)+'_'+Math.max(v,w);
      if(!edges.has(key)) edges.set(key,{v,w,fs:[]}); edges.get(key).fs.push(f);}));
    for(const {v,w,fs} of edges.values()){ if(fs.length!==2) continue;
      for(let s=0;s<S;s++){ const na=slerp(fs[0].n,fs[1].n,s/S), nb=slerp(fs[0].n,fs[1].n,(s+1)/S);
        const fr=frameOf.get((s<S/2?fs[0]:fs[1]).idx)||null;     // the nearer face's frame carries the glyph over the round
        tri(at(v,na),na,at(w,na),na,at(w,nb),nb,fr); tri(at(v,na),na,at(w,nb),nb,at(v,nb),nb,fr); } }
    // vertex patches: spherical fan over the ordered face normals
    for(const [v,{p,fs}] of SV){
      const ax=p.clone().normalize(), e1=new THREE.Vector3().crossVectors(ax,Math.abs(ax.y)<.9?V(0,1,0):V(1,0,0)).normalize(), e2=new THREE.Vector3().crossVectors(ax,e1);
      const ns=fs.map(f=>f.n).sort((a,b)=>Math.atan2(a.dot(e2),a.dot(e1))-Math.atan2(b.dot(e2),b.dot(e1)));
      const c=ns.reduce((a,n)=>a.add(n),new THREE.Vector3()).normalize();
      const sub=(a,b,cc,l)=>{ if(l===0){ const m=a.clone().add(b).add(cc); let bf=null, bd=-2; for(const f of fs){ const d=f.n.dot(m); if(d>bd){bd=d; bf=f;} }   // corner paint: the face whose normal is nearest carries the patch
        tri(p.clone().addScaledVector(a,R),a,p.clone().addScaledVector(b,R),b,p.clone().addScaledVector(cc,R),cc,frameOf.get(bf.idx)||null);return;}
        const ab=a.clone().add(b).normalize(), bc=b.clone().add(cc).normalize(), ca=cc.clone().add(a).normalize();
        sub(a,ab,ca,l-1); sub(ab,b,bc,l-1); sub(ca,bc,cc,l-1); sub(ab,bc,ca,l-1); };
      ns.forEach((n,i)=>sub(n,ns[(i+1)%ns.length],c,L));
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('cellB',new THREE.Float32BufferAttribute(cb,4));
  g.setAttribute('rec',new THREE.Float32BufferAttribute(rc,1));
  if(opts.filigree&&opts.filigree!=='none'){ atlas.bump.needsUpdate=true; atlas.mask.needsUpdate=true; }
  return g;
}

