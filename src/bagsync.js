// One bag, two pages (PD-475): the parts play.html writes (characters, tracker, saved maps, log), read back by either page when the other one saved.
import { normalizeCharacter, normalizeItemLibrary } from './characters.js';
import { cleanRow } from './dmkit.js';
import { LOG_MAX } from './bagcore.js';

export const BAG_KEY='prettydice.bag.v1';
export const PLAY_SAVED_KEY='prettydice.play.saved';   // play.html touches it after each save: Pretty Dice re-reads only for that page, not for a second tab of itself

/** The shared parts of a stored bag (its parsed JSON), cleaned. */
export function sharedParts(obj){
  const seen=new Set(), characters=[];
  for(const raw of (Array.isArray(obj.characters)?obj.characters:[])){ const r=normalizeCharacter(raw); if(r&&!seen.has(r.character.id)){ seen.add(r.character.id); characters.push(r.character); } }
  const I=obj.init&&Array.isArray(obj.init.rows)?obj.init:null;
  return { characters, log:(Array.isArray(obj.log)?obj.log:[]).slice(-LOG_MAX), maps:Array.isArray(obj.maps)?obj.maps:[],
    init:I?{rows:I.rows.map(cleanRow).filter(Boolean).slice(0,60),turn:Math.max(0,Math.floor(+I.turn)||0),round:Math.max(1,Math.floor(+I.round)||1)}:undefined,
    itemLibrary:Array.isArray(obj.itemLibrary)?normalizeItemLibrary(obj.itemLibrary):undefined };
}
/** Put the shared parts into the live bag, in place (the table reads it live). `keep` = the id of a character somebody has just been typing into: theirs stays. */
export function applyShared(bag,parts,keep=null){
  const mine=keep&&bag.characters.find(c=>c.id===keep);
  bag.characters.splice(0,bag.characters.length,...parts.characters.map(c=>mine&&c.id===keep?mine:c));
  bag.log=parts.log; bag.maps=parts.maps;
  if(parts.init) bag.init=parts.init; else delete bag.init;
  if(parts.itemLibrary) bag.itemLibrary=parts.itemLibrary;
}
/** Call reread(waited) when another page saved (a `storage` event on `key`) and when this one comes back from the browser's back cache.
    While somebody types inside root(), it waits until they are done (waited is then true). */
export function watchStore({ key, root, reread }){
  let waiting=false;
  const typing=()=>{ const f=document.activeElement, r=root(); return !!(f&&r&&r.contains(f)&&/^(INPUT|TEXTAREA)$/.test(f.tagName)&&!/^(checkbox|radio|button)$/.test(f.type)); };
  const go=waited=>{ if(typing()){ if(waiting) return; waiting=true; document.addEventListener('focusout',()=>setTimeout(()=>{ waiting=false; go(true); },0),{once:true}); return; } reread(waited); };
  addEventListener('storage',e=>{ if(e.key&&e.key.endsWith(key)) go(false); });
  addEventListener('pageshow',e=>{ if(e.persisted) go(false); });
}
