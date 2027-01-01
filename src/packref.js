// The loaded packs and look-ups by name (PD-475, moved out of main.js). makePacks({ops}): ops() is the character store (for weapons dropped at the table).
import { PACK_SRD51 } from './pack-srd51.js';
import { loadUserPacks } from './packs.js';
import { parseCost } from './economy.js';
import { monstersOf } from './rulesets/monsters.js';

export const BUILTIN_PACKS=[PACK_SRD51];
export function makePacks({ops}){
  const allPacks=()=>{ let u=[]; try{ u=loadUserPacks(localStorage); }catch{} return [...BUILTIN_PACKS,...u]; };
  /* the monsters of the rules at the table: a rule set's own, else the packs' */
  const ownPool=()=>{ try{ const g=ops().handGuard; return g&&g.rules?monstersOf(g.rules()):null; }catch(e){ return null; } };
  const monsterPool=()=>ownPool()||allPacks().flatMap(p=>p.monsters||[]);
  const other=t=>{ try{ const g=ops().handGuard, as=g&&g.as&&g.as(); return as?Object.entries(as).find(([n])=>n.toLowerCase()===t):null; }catch(e){ return null; } };   // MD-285: a creature of a story map with a name of its own
  const monsterByName=n=>{ let t=String(n||'').trim().toLowerCase(); const o=other(t); if(o) t=o[1].toLowerCase(); for(const m of ownPool()||[]) if(m.name.toLowerCase()===t) return m; for(const p of allPacks()) for(const m of p.monsters||[]) if(String(m.name).toLowerCase()===t) return m; return null; };
const packRef=()=>({armor:n=>{ const t=String(n||'').trim().toLowerCase(); for(const p of allPacks()) for(const w of p.armor||[]) if(w.name.toLowerCase()===t) return w; return null; },weapon:n=>{ const t=String(n||'').trim().toLowerCase(); for(const p of allPacks()) for(const w of p.weapons||[]) if(w.name.toLowerCase()===t) return w; return null; },dropped:id=>{ try{ const g=ops().handGuard; return g&&g.dropped?g.dropped(id):[]; }catch(e){ return []; } },spell:n=>{ const t=String(n||'').trim().toLowerCase(); for(const p of allPacks()) for(const w of p.spells||[]) if(w.name.toLowerCase()===t) return w; return null; },spells:()=>{ const seen=new Set(), out=[]; for(const p of allPacks()) for(const w of p.spells||[]){ const n=w.name.toLowerCase(); if(!seen.has(n)){ seen.add(n); out.push(w); } } return out; },
  shop:(q,max=8)=>{ const t=String(q||'').trim().toLowerCase(), out=[]; for(const p of allPacks()) for(const [sec,list] of [['weapons',p.weapons],['armor',p.armor],['gear',p.gear]]) for(const w of list||[]){ const cp=parseCost(w.cost); if(cp===null||(t&&!w.name.toLowerCase().includes(t))) continue; out.push({name:w.name,section:sec,cp,cost:w.cost,type:sec==='armor'?(/shield/i.test(w.name)?'shield':'armor'):sec==='weapons'?(/ranged/i.test(w.category||'')?'ranged':(/two-handed/i.test(w.properties||'')?'twohand':'melee')):'generic',weight:w.weight||''}); } out.sort((a,b)=>(a.name.toLowerCase().startsWith(t)?0:1)-(b.name.toLowerCase().startsWith(t)?0:1)||a.name.localeCompare(b.name)); return out.slice(0,max); }});
  return { allPacks, monsterPool, monsterByName, packRef };
}
