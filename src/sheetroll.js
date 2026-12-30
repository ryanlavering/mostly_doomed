// One row of a character's sheet rolled: slots, upcast, critical, traits, notes, the log entry; cast from the list (PD-475, moved out of main.js).
// The rules are here; what is drawn, and dice on the mat, come in through env (see makeSheetRoller).
import { sheetRolls, inHand, listedSpells } from './characters.js';
import { effectsOf } from './effects.js';
import { conditionNotes } from './dmkit.js';
import { resolveRoll, traitReports } from './traits.js';
import { LOG_MAX } from './bagcore.js';

/* slice 3 (design 2.4): a natural 20 on a sheet attack arms a critical hit on that weapon's damage row: its dice double on the next damage roll (the modifier does not). */
export const nat20=(detail,at=20)=>{ const m=String(detail||'').match(/^\d*d20[^:]*: ([^·]*)/); if(!m) return false; return m[1].split('=')[0].split('+').map(x=>x.trim()).filter(x=>x&&!x.startsWith('(')).some(x=>+(x.split('→').pop())>=at); };   /* at: the lowest die that crits (Champion: 19, then 18) */
export const naturalD20=e=>{ const it=(e.items||[]).find(x=>x.sides===20); if(!it) return null; const t=String(it.text||''), k=t.split('→')[1]; const nums=((k!==undefined?k:t.split(':')[1])||'').match(/\d+/g); return nums&&nums.length===1?+nums[0]:null; };
/** The result of the roll logged after the log had `before` lines. */
/** The newest entry of the log, to compare with after a roll. Never compare lengths: a full log (LOG_MAX) stays as long as it is, and every roll then looked like none (owner, 2026-12-24). */
export const logMark=bag=>bag.log[bag.log.length-1]||null;
export const lastRollOf=(bag,mark)=>{ const l=logMark(bag), e=l!==mark?l:null; return e?{ok:true,total:+e.total,detail:e.detail,label:e.label||e.set||'',nat20:nat20(e.detail),nat1:naturalD20(e)!==null?naturalD20(e)===1:/^\d*d20[^:]*: 1\b/.test(String(e.detail))}:{ok:false}; };
export function appendLog(bag,e){ bag.log.push({ts:Date.now(),...(bag.roller?{roller:bag.roller}:{}),...e}); if(bag.log.length>LOG_MAX) bag.log=bag.log.slice(-LOG_MAX); }
/** A roll made in code, without the mat: {name,terms,mod,group,table,logExtra(detail,total),onNotes} -> the log entry and the result card; returns the total shown.
    env: {quickRoll, notationOf(st), rng, addLog, show(name,total,items,modText,look), lookup(table,total)} */
export function quickLog(st,env){
  const { quickRoll, notationOf, rng, addLog, show, lookup = () => null } = env;
  const q=quickRoll(st,()=>rng(),env.again&&(()=>env.again()));
  if(q.group){ st.last={total:q.total,at:Date.now()}; addLog({set:st.name,notation:notationOf(st),total:q.total,items:q.items,modText:'',quick:true}); show(st.name,q.total,q.items,''); return q.total; }
  const {total,items,modText,detail,glyphOnly}=q; st.last={total,at:Date.now()};
  const look=st.table?lookup(st.table,total):null; const ex=typeof st.logExtra==='function'?st.logExtra(detail,total):{}; addLog({set:st.name,notation:notationOf(st),total:glyphOnly?'':String(total),detail,items,modText,quick:true,...(look?{lookup:look}:{}),...ex}); if(ex.notes&&ex.notes.length) st.onNotes&&st.onNotes(ex.notes); show(st.name,total,items,modText,look||(ex.notes&&ex.notes.join(' · '))); return total;
}

/** The dice a row would throw: the upcast and a critical hit's doubling applied, traits resolved. Nothing is written (the row object is changed). peek(level,at): the slot level a cast would spend. null: it cannot be rolled. */
export function planRoll(c,row,opts,key,peek){
  let upKey;
  if(row.uc){   /* slice 9: a spell cast from a higher slot adds its upcast dice: on the cast row from the slot that will be spent, otherwise from the cast remembered on the sheet (consumed) */
    const castLvl=row.spell?peek(row.spell.level,opts&&opts.at):null, uk=upKey=Object.keys(c.active||{}).find(k=>k.startsWith('up:'+row.uc.name+':')), lvl=castLvl||(uk?+uk.split(':').pop():0);
    if(lvl>row.uc.base){ const extra=(lvl-row.uc.base)*row.uc.n, first=row.terms[0]; row.terms=first&&first.sides===row.uc.sides?[{...first,count:first.count+extra},...row.terms.slice(1)]:[...row.terms,{count:extra,sides:row.uc.sides,src:'Upcast'}]; row.notes=[...(row.notes||[]),{trait:'upcast',name:'Upcast',text:`Cast at level ${lvl}: +${extra}d${row.uc.sides}`}]; } }
  const critKey='crit:'+key, crit=row.tags.includes('damage')&&c.active&&c.active[critKey];
  const critExtra=crit?(row.critDice||0):0, die0=row.terms[0]&&row.terms[0].sides;   /* slice 7b: Brutal Critical, Savage Attacks: extra weapon dice on a critical hit */
  const res=resolveRoll({terms:crit?[...row.terms.map(t=>({...t,count:t.count*2})),...(critExtra&&die0?[{count:critExtra,sides:die0,src:'Critical'}]:[]),...(row.critAdd?[{count:1,sides:row.critAdd,src:'Deadly'}]:[])]:row.terms,crit:!!crit,mod:crit&&row.critAll?2*row.bonus:row.bonus,ability:row.ability,sheet:true},c,row.tags,row.fx?[...effectsOf(c),...row.fx]:null); if(res.error) return null;
  return {res,crit,critKey,critExtra,die0,upKey};
}

/** env: getBag, save, ops() (character store), packRef(), fmtNotation, initOps,
    blocked() (a game holds the dice), snapshot() (for the page's Undo), offer(text,snap,{cast}), hideCast(), begin(), pending(),
    quick(st) (quickLog), mat({cid,key,row,res,label,notation,snap,prev,sp}) or forceQuick (no mat on this page),
    show, renderLog, redraw (the open sheet), after(), toast, note */
export function makeSheetRoller(env){
  const { getBag, save, ops, packRef, fmtNotation, initOps, blocked=()=>false, snapshot=()=>null, offer=()=>{}, hideCast=()=>{}, begin=()=>{}, pending=()=>null, quick, mat, forceQuick=false, show=()=>{}, renderLog=()=>{}, redraw=()=>{}, after=()=>{}, toast=()=>{}, note=()=>{} } = env;
/* Innate spells (Tiefling Hellish Rebuke, Darkness): one use per long rest, no slot; running out only warns (PD-324). Returns the line for the log. */
function spendInnate(cid,inn){ const r=ops().castInnate(cid,inn.pool,inn.name); return r&&r.none?`No ${inn.name} use left until a long rest (advisory).`:`${inn.name} cast (innate, once per long rest), ${r?r.left:0} left.`; }
/* v5.0 spell list S4: Cast from the Spells tab. A spell with a roll row (attack, save DC, damage, healing) goes through that row, so the roll, slot, upcast and concentration are exactly what tapping the row does; a spell with no roll (Bless, Shield) spends the slot, sets concentration and logs the cast. A ritual spends no slot. `at` = the slot level the player chose. */
function castFromList(cid,id,name,opt){ opt=opt||{}; const c=ops().find(cid), sp=packRef().spell(name); if(!c||!sp||blocked()) return false;
  if(c.form){ toast(`No spells in ${c.form.name} form.`); return false; }
  if(!opt.ritual&&!opt.table){ const rows=sheetRolls(c,packRef()).filter(r=>/^s(atk|dc|dmg|heal):/.test(r.key)&&r.key.endsWith(':'+id)), row=['satk:','sdc:','sdmg:','sheal:'].map(k=>rows.find(r=>r.key.startsWith(k))).find(Boolean); if(row) return sheetRoll(cid,row.key,row.noRoll?'quick':'mat',{at:opt.at}); }
  const snap=snapshot(); hideCast();
  const inn=((listedSpells(c).find(e=>e.id===id)||{}).innate)||null, innNote=inn?spendInnate(cid,{...inn,name:sp.name}):'', r=!opt.ritual&&!inn&&sp.level>=1?ops().castSpell(cid,sp.level,sp.name,opt.at):null, conc=sp.concentration?ops().setConcentration(cid,sp.name):null;
  const slot=inn?` ${innNote}`:opt.ritual?' Ritual: no slot spent (+10 minutes).':r&&r.none?` No level ${sp.level}+ slot left (advisory).`:r?` Spent a level ${r.level} slot, ${r.left} left.`:'', warn=opt.note?` ${opt.note}`:'', cc=conc&&conc.ended?` Concentration on ${conc.ended} ended.`:conc?` Concentrating on ${sp.name}.`:'';
  const lvlTxt=opt.ritual?'ritual':inn?'innate L'+inn.level:'L'+(r&&!r.none?r.level:sp.level);
  getBag().log.push({ts:Date.now(),notation:'Cast',label:`Cast ${sp.name} (${lvlTxt}) · ${c.name}`,total:'',detail:'',items:[{text:(slot+cc+warn).trim()}].filter(x=>x.text),character:cid,tags:['spell'],cast:true});
  ops().event(cid,'roll',`Cast ${sp.name} (${lvlTxt}).${slot}${cc}`,{key:'cast:'+sp.name}); save(); renderLog();
  try{ show(`Cast ${sp.name} · ${c.name}`,'',[{text:(slot+cc+warn).trim()||'Cast.'}],''); if(r&&r.none) toast(`No level ${sp.level}+ slot left for ${sp.name}. Cast anyway (advisory).`); }catch(e){}
  redraw();
  offer(`${sp.name}: ${opt.ritual?'cast as a ritual':'cast'}${r&&!r.none?` (level ${r.level} slot spent)`:''}.`,snap,{cast:true}); return true; }
/* characters spike stage 4: a row of a character's sheet. Resolved for the character (bonus in, traits applied), then either set out on the mat to be rolled by the player, or rolled in place (the lightning button). */
function sheetRoll(cid,key,mode,opts){ const c=ops().find(cid); if(!c||blocked()) return false; let row=sheetRolls(c,packRef()).find(r=>r.key===key); if(!row) return false; if(opts&&opts.offhand!==undefined) row=inHand(row,opts.offhand);
  const snap=snapshot(), prev=pending(); hideCast(); begin();   /* sheet pane rev 3: ONE snapshot of characters + log + tracker before anything commits; the next action clears the cast bar */
  const innNote=row.innate?` ${spendInnate(cid,row.innate)}`:'';
  if(c.form&&/^s(atk|dc|dmg|heal):/.test(key)){ toast(`No spells in ${c.form.name} form.`); return false; }
  if(row.noRoll){ const sp=row.spell, r=sp?ops().castSpell(cid,sp.level,sp.name,opts&&opts.at):null, slot=sp?(r&&r.none?` No level ${sp.level}+ slot left (advisory).`:r?` Spent a level ${r.level} slot, ${r.left} left.`:''):innNote; if(sp&&sp.conc) ops().setConcentration(cid,sp.name); if(r&&r.upcast) ops().edit(cid,{active:{...(ops().find(cid).active||{}),[`up:${sp.name}:${r.level}`]:true}});   /* owner 2026-12-12 (card .41): a save spell's DC is its cast, like an attack: tapping posts the DC to the log (nothing rolled) and spends the slot */
    getBag().log.push({ts:Date.now(),notation:'DC',label:`${row.label} · ${c.name}`,total:'DC '+row.dc,detail:'',items:[{text:`Targets save against DC ${row.dc}.${slot}`}],character:cid,tags:row.tags,...(sp?{cast:true}:{})}); ops().event(cid,'roll',`${row.label}: DC ${row.dc}${slot}`,{key}); save(); renderLog();
    try{ show(`${row.label} · ${c.name}`,'DC '+row.dc,[{text:`Targets save against DC ${row.dc}.${slot}`}],''); if(r&&r.none) toast(`No level ${sp.level}+ slot left for ${sp.name}. Cast anyway (advisory).`); }catch(e){}
    redraw();   /* round 14: the pips repaint at once (the first tap used to leave them stale) */
    offer(sp?`${sp.name}: cast${r&&!r.none?` (level ${r.level} slot spent)`:''}.`:`${row.label}: DC ${row.dc}.`,snap,{cast:!!sp}); return true; }
  const plan=planRoll(c,row,opts,key,(level,at)=>ops().peekSlot(cid,level,at)); if(!plan) return false; const {res,crit,critKey,critExtra,die0,upKey}=plan;
  if(upKey&&!row.spell) ops().edit(cid,{active:Object.fromEntries(Object.entries(c.active).filter(([k])=>k!==upKey))});
  if(opts&&opts.why) for(const n of res.notes) if((n.trait==='dis'||n.trait==='adv')&&/switched on/.test(n.text)) n.text=`${n.trait==='dis'?'Disadvantage':'Advantage'}: ${opts.why}`;   /* the table gave the disadvantage: the log says why (run 10, 030) */
  if(row.notes) for(const n of row.notes) res.notes.push(n);   /* slice 5: a weapon row names its own sources (proficiency, fighting style, off-hand) */
  if(crit){ res.consumed.push(critKey); res.notes.push({trait:'crit',name:'Critical hit',text:(row.critAll?'Critical hit: all of the damage is doubled':'Critical hit: the dice are doubled')+(critExtra?`, plus ${critExtra} more ${'d'+die0}`:'')}); for(const n of row.critNotes||[]) res.notes.push(n); }
  if(c.active&&res.consumed&&res.consumed.length) ops().edit(cid,{active:Object.fromEntries(Object.entries(c.active).filter(([k])=>!res.consumed.includes(k)))});   /* decision 13: Advantage and Disadvantage clear after the roll they were used on */
  for(const t of conditionNotes(c.conditions,row.tags)) res.notes.push({trait:'cond',name:'Condition',text:t});   /* round 11: advisory condition lines on every sheet roll (quick and mat), never changing the dice */
  if(row.innate) res.notes.push({trait:'slot',name:'Innate spell',text:innNote.trim()});
  const sp=opts&&opts.paid?null:row.spell;   /* MD-197: a spell that strikes again: it was cast, and paid for, before */ if(sp){ const r=ops().castSpell(cid,sp.level,sp.name,opts&&opts.at); if(r&&r.upcast&&!row.uc) ops().edit(cid,{active:{...(ops().find(cid).active||{}),[`up:${sp.name}:${r.level}`]:true}}); if(sp.conc){ const cc=ops().setConcentration(cid,sp.name); if(cc&&cc.ended) res.notes.push({trait:'conc',name:'Concentration',text:`Concentration on ${cc.ended} ended`}); else res.notes.push({trait:'conc',name:'Concentration',text:`Concentrating on ${sp.name}`}); } if(r&&r.none) res.notes.push({trait:'slot',name:'Spell slot',text:`No level ${sp.level}+ slot left for ${sp.name}. Cast anyway (advisory): a rest or the pips on the sheet fix it.`});   /* owner 2026-12-12: casting spends a slot; running out only warns */
    else if(r) res.notes.push({trait:'slot',name:'Spell slot',text:`Spent a level ${r.level} slot${r.upcast?` (upcast from ${sp.level})`:''}, ${r.left} left.`});
    getBag().log.push({ts:Date.now(),notation:'Cast',label:`Cast ${sp.name} (L${r&&!r.none?r.level:sp.level}) · ${c.name}`,total:'',detail:'',character:cid,tags:row.tags,cast:true}); save(); renderLog(); }   /* rev 3: a cast commits when the row is tapped */
  const label=`${row.label} · ${c.name}`, notation=fmtNotation(res.terms,res.mod);
  if(mode==='quick'||forceQuick){ const ok=quick({name:label,terms:res.terms,mod:res.mod,logExtra:(detail,total)=>{ const notes=traitReports(res.notes,detail); ops().event(cid,'roll',`${row.label} ${total} (quick) ${notes.length?'('+notes.join('; ')+')':''}`.trim(),{key,detail}); initFromRoll(cid,key,total); armCrit(cid,key,detail); return {character:cid,tags:row.tags,...(notes.length?{notes}:{})}; }})!==null; if(ok&&key==='death') deathFromEntry(cid,getBag().log.at(-1)); if(ok) offer(`${row.label} rolled.`,snap,{cast:!!sp}); return ok; }
  mat({cid,key,row,res,label,notation,snap,prev,sp}); return true; }   /* drop on place: a row tapped in Panel puts the dice out and drops to the Strip; ^ comes back to the same scroll */
/* death saves (docs/design/sheet-pane.md): the roll landed, so the tally moves; the same commit snapshot undoes the log line, the pips and any revive together */
function deathFromEntry(cid,e){ if(!e) return; const tot=+e.total, nat=naturalD20(e), r=ops().deathSave(cid,Number.isFinite(nat)&&nat!==null?nat:tot,tot); if(r.ok){ toast('Death save: '+r.text); redraw(); after(); } else toast(r.errors.join('; ')); }
/* slice 3 (design 2.4): a natural 20 on a sheet attack arms a critical hit on that weapon's damage row: its dice double on the next damage roll (the modifier does not). */
function armCrit(cid,key,detail){ const m=/^(s?)atk:(.+)$/.exec(key||''); if(!m) return; const c=ops().find(cid); if(!c) return; const at=Math.min(20,...effectsOf(c).filter(e=>e.kind==='crit'&&e.range).map(e=>e.range)); if(!nat20(detail,at)) return; const dk=(m[1]?'sdmg:':'dmg:')+m[2]; { const d=sheetRolls(c,packRef()).find(r=>r.key===dk); if(!d||d.critAll) return; }   /* where a natural 20 alone does not make a critical, the table says so */ ops().edit(cid,{active:{...(c.active||{}),['crit:'+dk]:true}}); try{ note('Critical hit: your next damage roll for this attack doubles its dice.'); }catch(e){} }
function initFromRoll(cid,key,total){ if(key!=='init'||!Number.isFinite(+total)) return; const c=ops().find(cid), name=(c&&c.name)||'Character', I=initOps.get(), i=I.rows.findIndex(r=>r.name===name);
  if(i>=0) I.rows.splice(i,1); initOps.add([{name,total:+total,kind:'pc',cid}]); }   /* no message: the result's card says it */
  return { spendInnate, castFromList, sheetRoll, deathFromEntry, armCrit, initFromRoll };
}
