#!/usr/bin/env python3
"""PD-420: add what the attack lines of the SRD 5.1 stat blocks say beyond "to hit" and the first damage: reach, range, extra damage and the text after the damage (a save, a grapple, poison).
   Usage:  python3 scripts/packs/add-attack-details.py srd51.txt packs/srd-5.1.pack.json     (srd51.txt: see make-srd51-pack.py)
           node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
   Per attack, only when the text has it: reach (feet, when it is not 5; a swarm's 0 is left out, since the table lets nobody share a space), range and long (feet), plus: [{damage, type}], rider (the rest of the text), save: {ability, dc, damage, type, half}.
   An attack is matched by name and to-hit bonus; every other field of the pack is left alone. Attacks with no match are listed (the attack lists of PD-390)."""
import re, json, sys
SRC, PACK = sys.argv[1], sys.argv[2]
raw=[l.rstrip() for l in open(SRC,encoding='utf-8').read().split('\n') if not l.startswith('=====') and not l.startswith('System Reference Document') and not re.fullmatch(r'\s*\d+\s*',l)]
# a name that fills its line, with the attack on the next one (Wererat: Hand Crossbow)
raw=[l+'  ' if re.fullmatch(r"[A-Z][^.]{1,70}\.",l) and re.match(r'(Melee|Ranged)( or Ranged)? (Weapon|Spell) Attack:',n) else l for l,n in zip(raw,raw[1:]+[''])]
clean=lambda t: re.sub(r'\s+',' ',t.replace('−','-').replace('–','-').replace('\xad','').replace('‐','-').replace('’',"'").replace('“','"').replace('”','"')).strip()
key=lambda n: re.sub(r'\s*-\s*','-',clean(n)).replace(' ','').lower()
SIZE=r'^(Tiny|Small|Medium|Large|Huge|Gargantuan)\s'
starts=[i for i in range(1,len(raw)-2) if re.match(SIZE,raw[i]) and (raw[i+1].startswith('Armor Class') or raw[i+2].startswith('Armor Class'))]
ENTRY=re.compile(r"^([A-Z][^.]{1,70})\.\s{2,}(.*)$")
END=re.compile(r'^(Actions|Reactions|Legendary Actions|Challenge)\b')
ATK=re.compile(r'^(Melee or Ranged|Melee|Ranged) (Weapon|Spell) Attack: \+(\d+) to hit, ?(.*?) ?Hit: (.*)$')
AB={'Strength':'str','Dexterity':'dex','Constitution':'con','Intelligence':'int','Wisdom':'wis','Charisma':'cha'}
DMG=r'(?:\d+ )?\(?(\d+d\d+(?: ?[+-] ?\d+)?)\)? ([a-z]+) damage'
found={}
for a,b in zip(starts,starts[1:]+[len(raw)]):
    entries=[]; cur=None
    for l in raw[a+1:b-1]:
        if END.match(l): cur=None; continue
        m=ENTRY.match(l)
        if m: cur=[clean(m.group(1)),m.group(2)]; entries.append(cur)
        elif cur: cur[1]+=' '+l
    for n,t in entries:
        t=re.sub(r'\bH ?it ?:','Hit:',re.sub(r'(\w)- (?=[a-z])',r'\1-',clean(t))); m=ATK.match(t)
        if not m: continue
        how,hit=m.group(4),m.group(5); d={}
        r=re.search(r'reach (\d+) ?ft',how); g=re.search(r'range (\d+)(?:/(\d+))? ?ft',how)
        if r and r.group(1) not in ('0','5'): d['reach']=int(r.group(1))
        if g: d['range']=int(g.group(1)); d.update({'long':int(g.group(2))} if g.group(2) else {})
        first=re.match(DMG,hit) or re.match(r'\d+ [a-z]+ damage',hit)
        if first:
            rest=hit[first.end():]
            alt=re.match(r', or '+DMG+r'( if [^.,]*)',rest)   # "or 6 (1d8 + 2) if used with two hands": the DM's choice, told in the rider
            while True:
                p=re.match(r',? (?:plus|and) '+DMG,rest)
                if not p: break
                d.setdefault('plus',[]).append({'damage':p.group(1).replace(' ',''),'type':p.group(2)}); rest=rest[p.end():]
            rest=re.sub(r'^[.,;]?\s*(and\s+)?','',rest).strip()
        else: rest=hit
        many=re.sub(r'y$','ie',clean(raw[a-1]).split(',')[0].split()[-1].lower())+'s'   # the last action of a block runs into the page's next words: a heading ("Golems") or lore ("assassins are ...")
        rest=''.join(x for x in re.findall(r'[^.]+\.(?:\s|$)',rest))
        lore=re.search(r"(?:^|(?<=\. ))[^.]*\b"+re.escape(many)+r"\b(?! ?')",rest.lower()); rest=(rest[:lore.start()] if lore else rest).strip()
        one=re.escape(clean(raw[a-1]).split(',')[0].lower())
        lore=re.search(r"(?:^|(?<=\. ))(?:an? (?:"+one+r"\b|[a-z -]{0,20}"+one+r" is )|taking its name|smaller than|the majestic|appendix|hand crossbow \()",rest.lower()); rest=(rest[:lore.start()] if lore else rest).strip()
        if rest:
            rest=rest[0].upper()+rest[1:]
            d['rider']=rest if len(rest)<=400 else rest[:397].rsplit(' ',1)[0]+'...'
            s=re.search(r'DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw',rest)
            if s:
                sv={'ability':AB[s.group(2)],'dc':int(s.group(1))}; tail=rest[s.end():].split('. ')[0]
                x=re.match(r',? (?:or take|taking|or be poisoned|or) ?'+DMG+r'(.*)$',tail) or re.match(r', taking '+DMG+r'(.*)$',tail)
                if x: sv.update({'damage':x.group(1).replace(' ',''),'type':x.group(2),'half':'half as much' in x.group(3)})
                d['save']=sv
        found[(key(raw[a-1]),key(n),int(m.group(3)))]=d
pack=json.load(open(PACK)); hit=0; miss=[]; NEW=('reach','range','long','plus','rider','save')
for m in pack['monsters']:
    for a in m.get('attacks') or []:
        for k in NEW: a.pop(k,None)
        d=found.get((key(m['name']),key(a['name']),a['toHit']))
        if d is None: miss.append(f"{m['name']}: {a['name']}"); continue
        a.update(d); hit+=1
json.dump(pack,open(PACK,'w'),indent=1,ensure_ascii=False); open(PACK,'a').write('\n')
print(hit,'attacks matched;',len(miss),'without a match:'); print('; '.join(miss))
