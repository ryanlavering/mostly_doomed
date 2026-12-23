// Dice bag file model (4.1 factoring step S8): names and ids, the empty bag, parseBag (any bag or single-design file -> a bag; pure, touches no app state), and the canonical design form used to compare and key designs. See docs/design/dice-bag-design.md.
import { SHAPES, registerRound } from './polyhedra.js';
import { SUBSTRATES } from './substrates.js';
import { normalizeCharacter, normalizeItemLibrary } from './characters.js';
import { cleanRow, cleanPresets } from './dmkit.js';

export const BAG_VERSION=2;   /* 2 = characters (docs/design/characters-spike.md); version 1 files still load */

export const LOG_MAX=200;   // roll log entries kept in the bag
export const slug=(t,fallback)=>String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||fallback;
/* Names are unique within a bag (designs, and sets, each among themselves): a clash gets the next number, 'Test copy' -> 'Test copy 2'. Compared ignoring case. */
export function uniqueName(others,name){ name=String(name||'').trim().slice(0,80); const used=new Set(others.map(x=>String(x).trim().toLowerCase())); if(!used.has(name.toLowerCase())) return name;
  const m=name.match(/^(.*?)(?: (\d+))?$/), base=m[1]||name; let n=m[2]?+m[2]+1:2, c; do{ c=`${base.slice(0,76)} ${n++}`; }while(used.has(c.toLowerCase())); return c; }
export function uniqueId(base,taken){ let id=base, n=2; while(taken.has(id)) id=`${base}-${n++}`; return id; }
/** The lock difficulties of a saved table map: one for the map, and single doors by 'x,y' (as src/table/locks.js lockPart; this module is bundled and cannot import from src/table). */
function lockDcsOf(m){ const ok=n=>Number.isInteger(n)&&n>=1&&n<=30, l=Object.fromEntries(Object.entries(m.lockDcs&&typeof m.lockDcs==='object'?m.lockDcs:{}).filter(([k,n])=>/^\d{1,2},\d{1,2}$/.test(k)&&ok(n)).slice(0,200)); return {...(ok(m.lockDc)?{lockDc:m.lockDc}:{}),...(Object.keys(l).length?{lockDcs:l}:{})}; }
/** A saved table map's ways in (as src/map/entries.js entryPart). */
function entriesOf(m){ const l=(Array.isArray(m.entries)?m.entries:[]).filter(e=>e&&Number.isInteger(e.x)&&Number.isInteger(e.y)&&e.x>=0&&e.y>=0&&e.x<80&&e.y<80).slice(0,8).map(e=>({x:e.x,y:e.y,name:String(e.name||'Entry').slice(0,30)})); return l.length?{entries:l}:{}; }
export function emptyBag(name='My bag'){ return {format:'pretty-dice-bag', version:BAG_VERSION, name, designs:[], sets:[], characters:[], maps:[], jail:[], pending:{}, draft:null, active:{design:null,set:null,draft:false}, log:[]}; }
export const designOK=d=>d&&d.format==='pretty-dice'&&d.version===1&&(SHAPES[d.shape]||(registerRound(d.shape)&&SHAPES[d.shape]))&&SUBSTRATES[d.substrate];
/* Parse any bag or single-design file into a bag. Pure: touches no app state. Returns {bag, dropped:[reasons]}. */
export function parseBag(obj){
  if(!obj||typeof obj!=='object') throw new Error('Not a pretty-dice file');
  const dropped=[], out=emptyBag();
  if(obj.format==='pretty-dice'){
    if(!designOK(obj)) throw new Error('Not a valid pretty-dice design file');
    const name=(typeof obj.name==='string'&&obj.name.trim())?obj.name.trim().slice(0,80):'Design 1';
    out.name=name; out.designs.push({id:slug(name,'design-1'), name, preview_shape:obj.shape, design:structuredClone(obj)});
    out.active.design=out.designs[0].id; return {bag:out, dropped};
  }
  if(obj.format!=='pretty-dice-bag') throw new Error('Not a pretty-dice design or bag file');
  if(obj.version!==1&&obj.version!==2) throw new Error('Unsupported bag version '+obj.version);
  if(typeof obj.name==='string'&&obj.name.trim()) out.name=obj.name.trim().slice(0,80);
  const ids=new Set();
  for(const [i,e] of (Array.isArray(obj.designs)?obj.designs:[]).entries()){
    if(!e||!designOK(e.design)){ dropped.push(`design ${i+1} (${e&&e.name||'unnamed'}): not a valid design`); continue; }
    const name=(typeof e.name==='string'&&e.name.trim())?e.name.trim().slice(0,80):`Design ${i+1}`, id=uniqueId(slug(e.id||name,`design-${i+1}`),ids); ids.add(id);
    out.designs.push({id, name, preview_shape:SHAPES[e.preview_shape]?e.preview_shape:e.design.shape, design:structuredClone(e.design), ...(e.id&&e.id!==id?{was:e.id}:{})});
  }
  if(!out.designs.length) throw new Error('The bag has no valid designs');
  const remap=new Map(out.designs.filter(d=>d.was).map(d=>[d.was,d.id])); out.designs.forEach(d=>delete d.was);
  const ref=id=>ids.has(id)?id:remap.get(id);
  const sets=new Set();
  for(const st of (Array.isArray(obj.sets)?obj.sets:[])){ if(!st||typeof st.id!=='string'||!Array.isArray(st.terms)){ dropped.push('a set without an id or terms'); continue; }
    const copy=structuredClone(st); copy.terms=copy.terms.map(t=>{ if(t&&t.design&&!ref(t.design)){ dropped.push(`set ${st.name||st.id}: design "${t.design}" is missing, using the active design`); const {design,...r}=t; return r; } return t&&t.design?{...t,design:ref(t.design)}:t; });
    if(copy.design!==undefined){ const L=typeof copy.design==='string'?ref(copy.design):null; if(L) copy.terms=copy.terms.map(t=>t&&!t.design?{...t,design:L}:t); else if(copy.design) dropped.push(`set ${st.name||st.id}: design "${copy.design}" is missing, the set keeps your current look`); delete copy.design; }   // PD-214 migration: the removed set-level look becomes @design on each die term without its own (idempotent: the field is dropped)
    sets.add(copy.id); out.sets.push(copy); }
  { const chIds=new Set(); for(const raw of (Array.isArray(obj.characters)?obj.characters:[])){ const r=normalizeCharacter(raw); if(!r){ dropped.push('a character without an id'); continue; } if(chIds.has(r.character.id)){ dropped.push(`character ${r.character.name}: its id is used twice`); continue; } chIds.add(r.character.id); out.characters.push(r.character); dropped.push(...r.dropped); }
    for(const st of out.sets){ if(st.character&&!chIds.has(st.character)){ dropped.push(`set ${st.name||st.id}: its character "${st.character}" is missing`); delete st.character; } }
    if(Array.isArray(obj.itemLibrary)) out.itemLibrary=normalizeItemLibrary(obj.itemLibrary); }
  out.jail=(Array.isArray(obj.jail)?obj.jail:[]).filter(j=>j&&ref(j.design)).map(j=>({...structuredClone(j),design:ref(j.design)}));
  for(const [k,v] of Object.entries(obj.pending&&typeof obj.pending==='object'?obj.pending:{})){ if(ref(k)&&designOK(v)) out.pending[ref(k)]=structuredClone(v); else dropped.push(`pending edits for "${k}": design missing or invalid`); }
  if(obj.draft!=null){ if(designOK(obj.draft)) out.draft=structuredClone(obj.draft); else dropped.push('the random draft was not a valid design'); }
  { const h=obj.hold; if(h&&typeof h.game==='string'&&(h.phase==='lobby'||h.phase==='game')&&h.mine&&SHAPES[h.mine.shape]&&typeof h.mine.notation==='string'){
      const g=h.draft, draft=g&&typeof g==='object'&&(g.kind==='whole'||g.kind==='tweak')&&typeof g.name==='string'&&designOK(g.design)?{kind:g.kind,name:g.name.slice(0,80),design:structuredClone(g.design),base:typeof g.base==='string'?g.base:null}:null;
      if(g&&!draft) dropped.push('the game draft was not a valid design');
      out.hold={game:h.game,phase:h.phase,key:String(h.key||''),mine:{shape:h.mine.shape,notation:h.mine.notation,set:typeof h.mine.set==='string'?h.mine.set:null,rollSet:typeof h.mine.rollSet==='string'?h.mine.rollSet:null},draft,...(h.draftOff?{draftOff:true}:{}),...(h.wake?{wake:true}:{})}; } }   // PD-206/PD-190: the game hold and its draft (local state only; bagFileJSON strips it, boot keeps it only for a paused game)
  const a=obj.active||{}; out.active={design:ref(a.design)||out.designs[0].id, set:sets.has(a.set)?a.set:null, draft:a.draft==='game'?!!(out.hold&&out.hold.draft)&&'game':!!(a.draft&&out.draft),...(a.prev===true&&out.draft?{prev:true}:{}),...(out.characters.some(c=>c.id===a.character)?{character:a.character}:{})};
  { const strs=v=>(Array.isArray(v)?v:[]).filter(x=>typeof x==='string'&&x.length<=12).slice(0,6400); out.maps=(Array.isArray(obj.maps)?obj.maps:[]).filter(m=>m&&typeof m.id==='string'&&typeof m.enc==='string'&&m.enc.length<=30000&&/^\d{1,2}x\d{1,2}:(\d+[odsDLOhtwu])*$/.test(m.enc)).slice(0,30).map(m=>({id:m.id.slice(0,40),name:String(m.name||'Map').slice(0,40),enc:m.enc,unrevealed:strs(m.unrevealed),secret:strs(m.secret),...lockDcsOf(m),...entriesOf(m)})); }   /* PD-342 E2: saved table maps live in the bag (terrain, fog, secret doors) */
  out.log=(Array.isArray(obj.log)?obj.log:[]).slice(-LOG_MAX); out.roller=typeof obj.roller==='string'?obj.roller.slice(0,24):'';
  { const I=obj.init&&Array.isArray(obj.init.rows)?obj.init:null; if(I){ out.init={rows:I.rows.map(cleanRow).filter(Boolean).slice(0,60),turn:Math.max(0,Math.floor(+I.turn)||0),round:Math.max(1,Math.floor(+I.round)||1)}; } }   /* tracker rows may carry HP, AC, conditions, defeated (DM kit) */
  { const m=cleanPresets(obj.monsters); if(m.length) out.monsters=m; }   /* the DM's own monster presets */
  return {bag:out, dropped};
}
export const sortKeys=v=>Array.isArray(v)?v.map(sortKeys):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sortKeys(v[k])])):v;
export const canonD=d=>{ const {shape,notation,...r}=d; return JSON.stringify(sortKeys(r)); };
export const hashStr=t=>{ let h=5381; for(let i=0;i<t.length;i++) h=((h<<5)+h+t.charCodeAt(i))|0; return (h>>>0).toString(36); };
export const thumbKey=d=>hashStr(canonD(d));   // design pictures are always a d20, so the key ignores the preview shape
