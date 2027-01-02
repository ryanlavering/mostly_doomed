// The host members about characters, rules and saved maps (PD-475, moved out of main.js): what the table asks of either page.
// The dice members that differ (throwAttack, throwDice, dropUndo, renderLog) and the sheet on screen (showSheet, newCharacter, playAs) are the page's own.
import { makeStays } from './staying.js';
import { betterGear, gearWords } from './gear.js';
import { speedOf, hasSlots, slotsLeft, healingDice, xpForNext, lessOne, usedUp } from './characters.js';
import { acOf, speedBonusOf } from './armor.js';
import { handsView, attacksOf as hookAttacksOf, monsterInfo, saveModOf, resistancesOf, damageTaken, spellAreaOf } from './hooks.js';
import { spellsOf as spellsReady, rebukeOf } from './spellcast.js';
import { OWN_ID, loadOwn, mergeOwn } from './monsters.js';
import { poolsOf, spentOf, wornOf } from './resources.js';
import { rowHp } from './dmkit.js';
import { LEANINGS, quickCharacter, arrayForClass } from './creator.js';
import { offerUndo } from './undotoast.js';
import { lastRollOf, logMark, planRoll } from './sheetroll.js';
import { sheetRolls, inHand } from './characters.js';
import { charCard, publicCard } from './game/charcard.js';
import { purseCopper, formatPurse, spend, earn } from './economy.js';
import { sellableOf, boughtItem, offerFor, listName } from './selling.js';
import { rulesetOf } from './rulesets/index.js';
import { randomName } from './names.js';

/** env: pd (the host object), getBag, save, ops(), allPacks, packRef, monsterPool, monsterByName, initOps, rowChar, rowHpOf, sheetRoll, castFromList,
    addLog, renderLog, root() (where the sheet is drawn), render() (redraw it), renderBag, random() (the page's seeded rng) */
export function installHostApi(env){
  const { pd, getBag, save, ops, allPacks, packRef, monsterPool, monsterByName, initOps, rowChar, rowHpOf, sheetRoll, castFromList, addLog, renderLog=()=>{}, root, render, renderBag=()=>{}, random } = env;
/* MD-160: the attacks and spells of a sheet are asked for again at every step of a bot and every drawing: worked out once for the same sheet and the same packs, and never kept long. Each caller gets rows of its own. */
const kept=new Map(), once=(what,c,make)=>{ const key=what+c.id, sign=JSON.stringify(c)+allPacks().map(p=>[p.id,p.name,...['weapons','armor','spells','gear'].map(k=>(p[k]||[]).length)].join()).join('|'), at=Date.now(); let k=kept.get(key); if(!k||k.sign!==sign||at-k.at>5000||at<k.at){ k={sign,at,rows:make()}; kept.set(key,k); if(kept.size>40) kept.delete(kept.keys().next().value); } return k.rows.map(r=>({...r})); };
const refOf=c=>{ const R=rulesetOf(c); return R.ref?R.ref(packRef()):packRef(); };   // a rule set with weapons of its own (MD-117)
pd.nextTurn=()=>{ initOps.next(); try{ renderLog(); }catch(e){} return pd.trackerRows(); };   // H4: step the tracker (also fires the pd:turn event)
pd.handsOf=(cid,o)=>{ const c=ops().find(cid); return c&&c.form?[]:handsView(c,refOf(c),o).items; };   // PD-365: what is in hand: [{id,name,state,need,kind,key,...}]
pd.defenseOf=cid=>{ const c=ops().find(cid); if(!c) return null; const D=rulesetOf(c).defense; if(D) return D(c); const five=!c.system||c.system==='5e', a=five?acOf(c,packRef()):null; if(c.form) return {ac:c.form.ac,speed:c.form.speed}; return {ac:a?a.ac:c.ac,speed:speedOf(c)+(five&&!Number.isInteger(c.speed)?speedBonusOf(c,packRef()).bonus:0)}; };   // the table's card shows the same AC and speed as the sheet
pd.memberCard=(cid,o)=>{ const c=ops().find(cid); return c?charCard(c,{packRef:packRef(),...o}):null; };   // the member's card at the table
pd.publicMemberCard=(card,o)=>publicCard(card,o);
pd.attacksOf=cid=>{ const c=ops().find(cid); return c&&c.form?c.form.atk.map((a,i)=>({key:'form:'+i,label:a.name,bonus:a.toHit,dmg:a.damage,type:a.type,reach:a.reach||5,ranged:false,form:true,how:{weapon:true},...(a.plus?{plus:a.plus}:{}),...(a.rider?{rider:a.rider}:{}),...(a.save?{save:a.save}:{})})):c?once('a:',c,()=>hookAttacksOf(c,refOf(c))):[]; };   // MD-52: a beast's own   // H2: [{key,label,bonus,ranged,reach,damageKey}]
pd.gearGain=(cid,item)=>{ const c=ops().find(cid); if(!c) return 0; const r=betterGear({...c,items:[...(c.items||[]),{...item,id:'?',equipped:false}]},refOf(c),'?',rulesetOf(c).gear); return r?(r.what==='armor'?100:0)+r.gain:0; };   // how much a found thing would help this character: 0 = not at all
pd.gearUp=(cid,id)=>{ const c=ops().find(cid), r=c&&betterGear(c,refOf(c),id,rulesetOf(c).gear); if(!r||!ops().edit(cid,{items:r.items}).ok) return ''; save(); return gearWords(c.items.find(i=>i.id===id).name,r); };   // take a carried thing into use when it is better; says what was done
pd.worn=cid=>wornOf(ops().find(cid)); pd.spent=cid=>spentOf(ops().find(cid));   // why only a long rest helps this character, or ''
pd.xpLeft=cid=>{ const c=ops().find(cid), n=c&&typeof c.xp==='number'?xpForNext(c):null; return n===null?null:n-c.xp; };   // MD-60: the XP missing to the next level, null when not known
pd.refreshSheet=()=>{ const box=root(), f=document.activeElement; if(!box||!box.querySelector('.ch-subtab')||(f&&box.contains(f)&&/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)&&f.type!=='checkbox')) return false; try{ render(); }catch(e){} return true; };   // PD-370: the table changed the character (a weapon drawn, dropped): the open sheet follows
/* MD-16: the dice rollAttack and rollSave would draw for this key, in order, with the same switches; nothing is spent or logged */
pd.diceFor=(cid,key,o={})=>{ const c=ops().find(cid); if(!c) return null;
  const as={...c,active:{...(c.active||{}),...(o.dis?{dis:true}:{}),...(o.adv?{adv:true}:{}),...(o.crit?{['crit:'+key]:true}:{})}};
  let row=sheetRolls(as,packRef()).find(r=>r.key===key); if(!row||row.noRoll||(c.form&&/^s(atk|dc|dmg|heal):/.test(key))) return null; if(o.offhand!==undefined) row=inHand(row,o.offhand);
  const p=planRoll(as,row,o,key,(level,at)=>ops().peekSlot(cid,level,at)); if(!p) return null;
  return {label:row.label,dice:p.res.terms.flatMap(t=>Array(t.count).fill(t.sides)),mod:p.res.mod,words:p.res.terms.map(t=>`${t.count}d${t.sides}`).join(' + ')+(p.res.mod?`${p.res.mod<0?'':'+'}${p.res.mod}`:'')}; };
pd.rollAttack=(cid,key,o={})=>{ const b=logMark(getBag()), c=(o.dis||o.adv)&&ops().find(cid); if(c) ops().edit(cid,{active:{...(c.active||{}),...(o.dis?{dis:true}:{}),...(o.adv?{adv:true}:{})}});   /* the switch clears after the roll that used it, and cancels against advantage */ if(o.crit){ const cc=ops().find(cid); if(cc) ops().edit(cid,{active:{...(cc.active||{}),['crit:'+key]:true}}); }   /* P22-1: a critical the table knows of (a paralyzed target); the same switch a natural 20 sets, so it never doubles twice */
  if(!sheetRoll(cid,key,'quick',o)) return {ok:false,error:'no such attack or no character'}; const r={key,...lastRollOf(getBag(),b)}; pd.dropUndo(); return r; };   // H1: the normal roll pipeline (switches, crit arming, log)
const MET='md.names.met', metNames=()=>{ try{ const l=JSON.parse(localStorage.getItem(MET)); return Array.isArray(l)?l:[]; }catch{ return []; } }, metName=n=>{ try{ localStorage.setItem(MET,JSON.stringify([...metNames(),String(n).split(' ')[0]].slice(-120))); }catch{} };   // first names given lately, so companions that are gone do not come back under the same name
pd.randomCharacter=async opts=>{ const rng=Math.random, leans=Object.keys(LEANINGS), q=(opts&&opts.made)||quickCharacter(rng,{system:(opts&&opts.system)||'5e',leaning:(opts&&opts.leaning)||leans[Math.floor(rng()*leans.length)],class:opts&&opts.class,level:(opts&&opts.level)||1,scores:opts&&opts.class?arrayForClass(opts.class):null,avoid:[...(getBag().characters||[]).map(c=>c.name),...metNames()]}); metName(q.patch.name); const id=ops().create(q.patch.name,(opts&&opts.system)||undefined); ops().edit(id,{...q.patch,...(opts&&opts.temporary?{temporary:opts.temporary}:{})});   /* PD-451: class, level and the temporary mark */ save(); try{ renderBag(); }catch{} return id; };   // PD-334/342: a quick random 5e character in the bag
pd.setPublic=(id,on)=>{ const r=ops().edit(id,{public:on?true:undefined}); save(); return r.ok; };   // PD-332: the bag flag: shared automatically when its owner joins a table
pd.savedMaps=()=>(getBag().maps||[]).map(m=>({...m}));   // PD-342 E2: maps saved in the bag
pd.saveMap=(name,rec)=>{ if(!rec||typeof rec.enc!=='string') return null; getBag().maps=getBag().maps||[]; const nm=String(name||rec.label||'Map').slice(0,40), cur=getBag().maps.find(m=>m.name===nm), id=cur?cur.id:('map-'+Date.now().toString(36)), o={id,name:nm,enc:rec.enc,unrevealed:rec.unrevealed||[],secret:rec.secret||[],lockDc:rec.lockDc,lockDcs:rec.lockDcs,entries:rec.entries,feats:rec.feats}; if(cur) Object.assign(cur,o); else getBag().maps.push(o); save(); return id; };
pd.deleteMap=id=>{ getBag().maps=(getBag().maps||[]).filter(m=>m.id!==id); save(); };
pd.stock=(kind,level,rng=Math.random,rules)=>{ const R=rulesetOf({system:rules}); return R.stock?R.stock(kind,level,rng,listed()):[]; };   // MD-32: what a trader keeps
pd.bedPrice=rules=>rulesetOf({system:rules}).bed||0;
const listed=c=>{ const R=c?rulesetOf(c):{}, std=n=>packRef().shop(n,40).find(w=>w.name.toLowerCase()===String(n).toLowerCase())||null; return !R.priced?(R.worth?n=>R.worth(n,m=>std(m)||std(listName(m))):std):n=>R.priced(n)||(w=>w&&{...w,cp:Math.max(1,Math.round(w.cp/10))})(std(n)); };   // the prices of this character's rules; a thing they do not list goes for a tenth of the standard price
pd.asCarried=(cid,item)=>{ const c=ops().find(cid), R=c&&rulesetOf(c); return R&&R.carried?R.carried(item):item; };   // MD-154
const lent=c=>(c&&c.temporary&&c.temporary.lent)||null, brought=c=>{ const l=lent(c), ids=new Set((l&&l.items)||[]); return i=>ids.has(i.id); };   // MD-258: a friend's hero, left with the party
const mayGo=c=>{ const mine=brought(c); return sellableOf(c,listed(c)).filter(x=>!mine(x)); }, mayPay=c=>c?Math.max(0,purseCopper(c.purse)-((lent(c)||{}).cp||0)):0;
pd.purseOf=cid=>{ const c=ops().find(cid); return {cp:mayPay(c),text:c?formatPurse(c.purse):''}; };
pd.tidyPack=(cid,limit)=>{ const c=ops().find(cid); if(!c||!c.items) return []; let items=c.items.filter(i=>!usedUp(i)); const left=[], R=rulesetOf(c);   // MD-288
  if(limit&&R.load&&!c.form){ const ld=R.load(c,packRef()), shop=listed(c), rate=i=>offerFor(i,shop)/ld.of(i), mine=brought(c), heavy=items.filter(i=>!i.equipped&&!mine(i)&&ld.of(i)>0).sort((a,b)=>rate(a)-rate(b)); let has=items.reduce((n,i)=>n+ld.of(i),0); while(has>ld.most&&heavy.length){ const i=heavy.shift(); has-=ld.of(i); left.push(i); } items=items.filter(i=>!left.includes(i)); }
  if(items.length!==c.items.length&&ops().edit(cid,{items}).ok) save(); return left.map(i=>i.name); };
pd.sellable=cid=>mayGo(ops().find(cid));
pd.shopping=(cid,f,price,torches=0,buys=false)=>{ const c=ops().find(cid), R=c&&rulesetOf(c); return R&&R.shopping?R.shopping(c,f,{purse:mayPay(c),sellable:mayGo(c),price,torches,buys,gain:w=>pd.gearGain(cid,boughtItem(w))}):null; };   // what a bot does there next
pd.stays=makeStays({getBag,save,ops});   // MD-258
pd.payCoins=(cid,cp)=>{ const c=ops().find(cid); if(!c||cp>mayPay(c)) return false; const r=cp<0?earn(c.purse,-cp):spend(c.purse,cp); return r.ok&&!!ops().edit(cid,{purse:r.purse}).ok; };   // below 0: they get it
pd.trade=(cid,d)=>{ if(d.act==='bed') return {ok:pd.payCoins(cid,d.cp)}; if(d.act==='sell'&&d.items) return {ok:d.items.filter(x=>ops().sell(cid,x.id,x.cp).ok).length===d.items.length}; if(d.act==='sell') return {ok:!!ops().sell(cid,d.item,d.cp).ok}; if(d.cp>mayPay(ops().find(cid))) return {ok:false}; const r=ops().buy(cid,pd.asCarried(cid,boughtItem(d)),d.cp); return {ok:!!r.ok,item:r.item&&r.item.id}; };   // the sheet's side of a deal the table took
pd.healFor=cid=>{ const c=ops().find(cid); if(!c||c.form||pd.powersOf(cid).some(p=>p.kind==='mend')) return {kind:'none'}; return hasSlots(c)?{kind:'slot',left:slotsLeft(c).reduce((a,b)=>a+b,0)}:{kind:'standin'}; };   // PD-342: where a support bot's heal comes from
pd.spellsOf=cid=>{ const c=ops().find(cid); return c&&!c.form?once('s:',c,()=>spellsReady(c,packRef(),poolsOf(c))):[]; };   // PD-413: the palette
pd.newName=(rng,avoid=[])=>randomName(rng,{avoid});   // MD-25: for somebody the party meets
pd.heed=cid=>{ const c=ops().find(cid), r=c&&rulesetOf(c); return r&&r.heed?r.heed(c):1; };   // MD-59
pd.alignment=cid=>{ const c=ops().find(cid); return (c&&c.alignment)||''; };   // MD-242
pd.nerve=cid=>{ const c=ops().find(cid), r=c&&rulesetOf(c); return r&&r.nerve?r.nerve(c):0; };   // MD-53
pd.settle=cid=>{ const c=ops().find(cid), r=c&&rulesetOf(c), s=r&&r.settle?r.settle(c):null; if(!s||!ops().edit(cid,s.patch).ok) return ''; save(); return s.words; };   // a bot's open choices, decided; says what was chosen
pd.powersOf=cid=>{ const c=ops().find(cid), r=c&&rulesetOf(c); return r&&r.powers?r.powers(c):[]; };   // MD-28: class features the table can use
/* MD-52: Wild Shape: the beasts open to this character, and the one it is in (on the sheet) */
pd.botForm=(cid,seed)=>{ const c=ops().find(cid), r=c&&rulesetOf(c); return r&&r.botForm?r.botForm(c,pd.monsterPool(),m=>monsterInfo(m,packRef()),`${cid}|${seed}`):null; };   // MD-296
pd.formsOf=cid=>{ const c=ops().find(cid), r=c&&rulesetOf(c); return r&&r.forms?r.forms(c,pd.monsterPool(),m=>monsterInfo(m,packRef())):[]; };
pd.formOf=cid=>((ops().find(cid)||{}).form)||null;
pd.shape=(cid,name)=>{ const c=ops().find(cid), f=c&&!c.form&&pd.formsOf(cid).find(x=>x.name===name); if(!f||!ops().edit(cid,{form:f}).ok) return false; save(); pd.refreshSheet(); return true; };
pd.unshape=cid=>{ const c=ops().find(cid); if(!c||!c.form) return false; const ok=ops().edit(cid,{form:undefined}).ok; save(); pd.refreshSheet(); return ok; };
pd.usePower=(cid,id,n=1)=>{ const p=pd.powersOf(cid).find(x=>x.id===id); if(!p||p.left<n||n<1) return {ok:false}; const r=ops().setPoolUsed(cid,id,p.max-p.left+n); if(!r.ok) return r; if(p.kind==='rage') ops().edit(cid,{active:{...(ops().find(cid).active||{}),rage:true}}); save(); pd.refreshSheet(); return {ok:true}; };
pd.endPower=(cid,id)=>{ const c=ops().find(cid); if(!c||!c.active||!c.active[id]) return; const a={...c.active}; delete a[id]; ops().edit(cid,{active:a}); save(); pd.refreshSheet(); };
pd.castNow=(cid,id,at)=>{ const s=pd.spellsOf(cid).find(x=>x.id===id); if(!s) return {ok:false,error:'That spell is not ready.'}; if(s.innate?s.left<1:s.level>0&&!s.slots.length) return {ok:false,error:`No slot left for ${s.name}.`}; const lv=s.innate||(s.level?(s.slots.includes(at)?at:s.slots[0]):0); if(s.acts){ if(s.level){ const r=ops().castSpell(cid,s.level,s.name,lv); if(!r||r.none) return {ok:false,error:`${s.name} could not be cast.`}; save(); pd.refreshSheet(); } }   /* MD-141: from the rules' own list, not from a pack */ else if(!castFromList(cid,id,s.name,{at:s.innate?undefined:lv||undefined,table:true})) return {ok:false,error:`${s.name} could not be cast.`}; pd.dropUndo(); return {ok:true,level:lv}; };
pd.rebukeOf=cid=>{ const c=ops().find(cid); return c?rebukeOf(c,packRef(),poolsOf(c)):null; };   // MD-293
pd.castRebuke=cid=>{ const s=pd.rebukeOf(cid); if(!s||!castFromList(cid,s.id,'Hellish Rebuke',{at:s.innate?undefined:s.level,table:true})) return null; pd.dropUndo(); return s; };
pd.castHeal=cid=>{ if(pd.formOf(cid)) return {ok:false}; const r=ops().castSpell(cid,1,'Cure Wounds'); return r&&!r.none?{ok:true,level:r.level}:{ok:false}; };
pd.healChar=(cid,n)=>{ const r=ops().hp(cid,'heal',n); return !!(r&&r.ok); };
const potionOf=cid=>{ const c=ops().find(cid); return c&&!c.form&&(c.items||[]).find(i=>/healing/i.test(i.name)&&!(i.uses===0)); };
pd.castWord=cid=>{ if(pd.formOf(cid)) return {ok:false}; const r=ops().castSpell(cid,1,'Healing Word'); return r&&!r.none?{ok:true,level:r.level}:{ok:false}; };   // PD-344: a bonus-action heal at range
pd.giveAwayPotion=cid=>{ const it=potionOf(cid); if(!it||typeof it.uses!=='number'||it.uses<1) return {ok:false}; const c=ops().find(cid), r=ops().edit(cid,{items:lessOne(c.items,it.id)}); save(); const h=healingDice(it)||{n:2,d:4,mod:2}; return {ok:!!(r&&r.ok),dice:`${h.n}d${h.d}+${h.mod}`}; };   // a potion handed to someone else: spends a use without healing its owner
pd.hasPotion=cid=>!!potionOf(cid);
pd.drinkPotion=cid=>{ const it=potionOf(cid); if(!it) return {ok:false}; const r=ops().useItem(cid,it.id); save(); return {ok:!!(r&&r.ok)}; };
pd.monsterPool=monsterPool;   // PD-342 E2: every monster record of the table's rules, for scene population
pd.monsterInfo=name=>monsterInfo(monsterByName(name),packRef());   // H3: size, speed in feet, ability mods, attacks with reach
/* MD-27: one's own monsters go along when the DM hands over, only those the game names */
pd.ownMonsters=names=>{ const want=new Set(names.map(n=>String(n).replace(/\s+\d+$/,'').toLowerCase())); return loadOwn(localStorage).filter(m=>want.has(m.name.toLowerCase())); };
pd.takeMonsters=list=>Array.isArray(list)&&list.length?mergeOwn(localStorage,list.slice(0,60),{taken:allPacks().filter(p=>p.id!==OWN_ID).flatMap(p=>(p.monsters||[]).map(m=>m.name)),rename:false}):{added:[]};
pd.damageFor=(target,amount,type,how)=>damageTaken(amount,type,resistancesOf(target&&target.cid?(target.rage?{...(ops().find(target.cid)||{}),active:{rage:true}}:ops().find(target.cid)):monsterByName(target&&target.monster)),how||{});   // PD-368: {applied, why} after resistance, immunity or vulnerability
pd.trackerRows=()=>{ const I=getBag().init||{rows:[],turn:0,round:1}; return {round:I.round,turn:I.turn,rows:I.rows.map(r=>{ const m=r.kind!=='pc'&&!r.cid?monsterInfo(monsterByName(r.name)):null; return {name:r.name,total:r.total,kind:r.kind||null,cid:r.cid||null,hp:r.hp||null,ac:r.ac??(m?m.ac:null),dead:!!r.dead,size:m?m.size:null,speed:m?m.speed:null}; })}; };
/* H5: a saving throw for a character (by id: through the sheet, with every switch and feature) or a monster (by pack name: d20 + what its record says; `ignores`: conditions that do not take to it, MD-148). opts: {dc, adv, dis} */
pd.rollSave=(target,ability,opts={})=>{ const ab=String(ability||'').toLowerCase(), dc=Number.isFinite(+opts.dc)?+opts.dc:null;
  const c=ops().find(target); if(c){ const b=logMark(getBag()); if(opts.adv||opts.dis) ops().edit(c.id,{active:{...(c.active||{}),...(opts.adv?{adv:true}:{}),...(opts.dis?{dis:true}:{})}}); if(!sheetRoll(c.id,'save:'+ab,'quick',{why:opts.why})) return {ok:false,error:'no such save'}; const r=lastRollOf(getBag(),b); return {...r,name:c.name,ability:ab,dc,pass:dc===null||!r.ok?null:r.total>=dc}; }
  const m=monsterByName(target); if(!m) return {ok:false,error:'no such character or monster'}; const mod=saveModOf(m,ab); let a=random()*20|0, b2=random()*20|0; a+=1; b2+=1;
  const adv=!!opts.adv&&!opts.dis, dis=!!opts.dis&&!opts.adv, die=adv?Math.max(a,b2):dis?Math.min(a,b2):a, total=die+mod;
  const detail=`d20${adv?' adv':dis?' dis':''}: ${adv||dis?`${a}, ${b2} → ${die}`:die}${mod?` ${mod<0?'-':'+'} ${Math.abs(mod)}`:''} = ${total}`;
  addLog({set:`${m.name} ${ab.toUpperCase()} save`,notation:'d20',total,items:[{text:detail}],modText:'',quick:true,foe:true}); try{ save(); renderLog(); }catch(e){}
  return {ok:true,name:m.name,ability:ab,total,die,mod,nat20:die===20,nat1:die===1,dc,pass:dc===null?null:total>=dc,detail,...(m.ignores?{ignores:m.ignores}:{})}; };
/* H6: damage to several targets as one Undo step. items: [{target:{cid}|{row: name or index}, amount, type}]. The amount is final (a passed save is halved by the caller); resistance, vulnerability and immunity are applied here by type, then each target takes the normal damage path (temp HP, death tally, concentration, downed). A bad target is an error entry; the rest still apply. */
pd.applyDamage=(items,opts={})=>{ const list=Array.isArray(items)?items:[], undo=[], results=[];
  for(const it of list){ const t=it&&it.target||{}, amount=Math.floor(+it.amount), res0={target:t};
    if(!Number.isFinite(amount)||amount<0){ results.push({...res0,ok:false,error:'amount must be a non-negative integer'}); continue; }
    const I=getBag().init||{rows:[]}, row=t.row!==undefined?(typeof t.row==='number'?I.rows[t.row]:I.rows.find(r=>String(r.name).toLowerCase()===String(t.row).trim().toLowerCase())):null, c=t.cid?ops().find(t.cid):(row&&rowChar(row))||null;
    if(!c&&!row){ results.push({...res0,ok:false,error:'no such character or tracker row'}); continue; }
    const hp0=c?rowHpOf({cid:c.id}):rowHpOf(row); if(!hp0){ results.push({...res0,ok:false,error:'this target has no HP'}); continue; }
    const {applied,why}=damageTaken(amount,it.type,resistancesOf(c||row)); let conc=null, ok=true, error;
    if(c){ const r=ops().hp(c.id,'damage',applied); ok=r.ok; if(!ok) error=(r.errors||[]).join('; '); else conc=r.conc||null; if(ok) undo.push(()=>ops().hp(c.id,'set',hp0.cur)); }
    else { const r=rowHp(row,'damage',applied); if(r.error){ ok=false; error=r.error; } else { initOps.patch(row,{hp:r.row.hp,dead:r.row.dead}); undo.push(()=>{ const b=rowHp(row,'set',hp0.cur); if(b.ok) initOps.patch(row,{hp:b.row.hp,dead:b.row.dead}); }); } }
    if(!ok){ results.push({...res0,ok:false,error}); continue; }
    const after=c?rowHpOf({cid:c.id}):rowHpOf(row), dead=c?!!(ops().find(c.id).death&&ops().find(c.id).death.dead):!!row.dead;
    results.push({target:t,ok:true,applied,why,hpAfter:after?after.cur:null,downed:!!after&&after.cur<=0,dead,concentrationCheck:conc}); }
  if(undo.length){ try{ save(); renderLog(); }catch(e){} offerUndo(`${opts.label||'Damage'}: ${results.filter(r=>r.ok).length} target${results.filter(r=>r.ok).length===1?'':'s'} hurt.`,()=>{ for(const u of undo.reverse()) u(); try{ save(); renderLog(); }catch(e){} }); }
  return {ok:results.length>0&&results.every(r=>r.ok),results}; };
/* H7: the area a character's spell covers, read from the spell text (shape, size in feet, save, caster DC, base damage); null if the sheet lacks the spell or it has no cone, line, sphere or cube. */
pd.spellArea=(cid,spellName)=>{ const c=ops().find(cid); if(!c) return null; const n=String(spellName||'').trim().toLowerCase(); if(!n) return null;
  const known=(c.items||[]).some(i=>String(i.name||'').toLowerCase().includes(n)); if(!known&&!(c.spells||[]).some(x=>String(x&&x.name||x).toLowerCase()===n)) return null;   /* the sheet has no spell list yet: a spell is an item (scroll, wand) named for it, or a name in c.spells */
  for(const p of allPacks()) for(const sp of p.spells||[]) if(String(sp.name).toLowerCase()===n) return spellAreaOf(sp,c); return null; };
  return pd;
}
