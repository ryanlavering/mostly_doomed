// The initiative tracker's operations (PD-475, moved out of main.js). makeTracker({getBag, save, ops}): the bag holds the rows, ops() is the character store.
import { cleanRow, nextTurn, moveTie } from './dmkit.js';

export function makeTracker({getBag, save, ops}){
/* initiative tracker (PD-142.14.1.8): rows come from roll-log entries (each roll of a group, or a single total); lives at the top of the roll log */
const initOps={
  get(){ return getBag().init||(getBag().init={rows:[],turn:0,round:1}); },
  setScore(row,v){ const I=this.get(), cur=I.rows[I.turn]; row.total=v; this.sorted(); I.turn=Math.max(0,cur?I.rows.indexOf(cur):0); save(); },
  sorted(){ const I=this.get(); I.rows.sort((a,b)=>b.total-a.total); return I; },   // stable: ties keep the order they were added
  add(rows){ const I=this.get(); for(const r of rows){ const c=cleanRow({...r,name:String(r.name||'Roll')}); if(c) I.rows.push(c); } this.sorted(); I.turn=Math.min(I.turn,Math.max(0,I.rows.length-1)); save(); },
  fromEntry(e){ const parts=String(e.total).split(' · ').map(Number), base=e.label||e.roller||e.set||'Roll';
    return parts.map((t,i)=>({name:parts.length>1?`${e.label||e.set||'Roll'} ${i+1}`:base,total:t,...(parts.length===1?{ts:e.ts}:{})})); },   // a single-roll row remembers its log entry (PD-142.14.1.8.1)
  next(){ const I=this.get(); if(!I.rows.length) return; { const cur=I.rows[I.turn], c=cur&&cur.cid?ops().find(cur.cid):null; if(c&&c.active&&c.active['reckless-attack']){ const n={...c.active}; delete n['reckless-attack']; ops().edit(c.id,{active:n}); } }   /* slice 3: turn-scoped switches (Reckless Attack) end when the tracker moves past that character */
  const t=nextTurn(I.rows,I.turn,I.round); I.turn=t.turn; I.round=t.round; save(); try{ window.dispatchEvent(new CustomEvent('pd:turn',{detail:{round:I.round,turn:I.turn,name:(I.rows[I.turn]||{}).name,cid:(I.rows[I.turn]||{}).cid||null}})); }catch(e){} },   /* PD-307 H4: the table and map hear the turn change */   // skips the defeated
  move(row,dir){ const I=this.get(), i=I.rows.indexOf(row), cur=I.rows[I.turn], j=moveTie(I.rows,i,dir); if(j<0) return false; I.turn=Math.max(0,I.rows.indexOf(cur)); save(); return true; },   // ties only: the order within a tie is the DM's call
  patch(row,p){ Object.assign(row,p); for(const k of Object.keys(row)) if(row[k]===undefined) delete row[k]; save(); },
  remove(i){ const I=this.get(); I.rows.splice(i,1); if(I.turn>i||I.turn>=I.rows.length) I.turn=Math.max(0,Math.min(I.turn-(I.turn>i?1:0),I.rows.length-1)); save(); },
  clear(){ getBag().init={rows:[],turn:0,round:1}; save(); } };
/* a row linked to a character on this device (cid) shows that character's HP, AC and conditions and edits them there; any other row keeps its own */
const rowChar=row=>row.cid?ops().find(row.cid):null;
const rowHpOf=row=>{ const c=rowChar(row); return c&&c.hp?{max:c.hp.max,cur:c.hp.cur??c.hp.max}:row.hp||null; };
  return { initOps, rowChar, rowHpOf };
}
