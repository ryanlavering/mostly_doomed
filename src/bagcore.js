// The parts of the bag model that need nothing 3D (PD-475, moved out of bagmodel.js): names, ids, the empty bag.
export const BAG_VERSION=2;   /* 2 = characters (docs/design/characters-spike.md); version 1 files still load */

export const LOG_MAX=200;   // roll log entries kept in the bag
export const slug=(t,fallback)=>String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||fallback;
/* Names are unique within a bag (designs, and sets, each among themselves): a clash gets the next number, 'Test copy' -> 'Test copy 2'. Compared ignoring case. */
export function uniqueName(others,name){ name=String(name||'').trim().slice(0,80); const used=new Set(others.map(x=>String(x).trim().toLowerCase())); if(!used.has(name.toLowerCase())) return name;
  const m=name.match(/^(.*?)(?: (\d+))?$/), base=m[1]||name; let n=m[2]?+m[2]+1:2, c; do{ c=`${base.slice(0,76)} ${n++}`; }while(used.has(c.toLowerCase())); return c; }
export function uniqueId(base,taken){ let id=base, n=2; while(taken.has(id)) id=`${base}-${n++}`; return id; }
export function emptyBag(name='My bag'){ return {format:'pretty-dice-bag', version:BAG_VERSION, name, designs:[], sets:[], characters:[], maps:[], jail:[], pending:{}, draft:null, active:{design:null,set:null,draft:false}, log:[]}; }
