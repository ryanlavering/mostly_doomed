#!/usr/bin/env python3
"""PD-390: bring the attack lists and types of the SRD 5.1 pack in line with the stat blocks: missing attacks are added, attacks that belong to a neighbour go, and types cut at a comma are whole again.
   Usage:  python3 scripts/packs/fix-attack-lists.py srd51.txt packs/srd-5.1.pack.json [--write]     (without --write it only lists the changes)
           then add-attack-details.py (reach, range, riders) and build-pack-module.mjs
   Flat damage ("Hit: 1 piercing damage") becomes 1d1, since a pack attack must have dice. Attacks without damage (a web) are left out. Nothing else is touched."""
import re, json, sys
SRC, PACK = sys.argv[1], sys.argv[2]
raw=[l.rstrip() for l in open(SRC,encoding='utf-8').read().split('\n') if not l.startswith('=====') and not l.startswith('System Reference Document') and not re.fullmatch(r'\s*\d+\s*',l)]
# a name that fills its line, with the attack on the next one (Wererat: Hand Crossbow)
raw=[l+'  ' if re.fullmatch(r"[A-Z][^.]{1,70}\.",l) and re.match(r'(Melee|Ranged)( or Ranged)? (Weapon|Spell) Attack:',n) else l for l,n in zip(raw,raw[1:]+[''])]
clean=lambda t: re.sub(r'\s+',' ',t.replace('−','-').replace('–','-').replace('\xad','').replace('‐','-').replace('’',"'").replace('“','"').replace('”','"')).strip()
key=lambda n: re.sub(r'\s*-+\s*','-',clean(n)).replace(' ','').lower()
SIZE=r'^(Tiny|Small|Medium|Large|Huge|Gargantuan)\s'
starts=[i for i in range(1,len(raw)-2) if re.match(SIZE,raw[i]) and (raw[i+1].startswith('Armor Class') or raw[i+2].startswith('Armor Class'))]
ENTRY=re.compile(r"^([A-Z][^.]{1,70})\.\s{2,}(.*)$")
ATK=re.compile(r'^(Melee or Ranged|Melee|Ranged) (Weapon|Spell) Attack: \+(\d+) to hit')
DMG=re.compile(r'Hit: (?:(\d+) \((\d+d\d+(?: ?[+-] ?\d+)?)\)|(\d+)) ([a-z]+) damage')
pack=json.load(open(PACK)); ms={key(m['name']):m for m in pack['monsters']}
for a,b in zip(starts,starts[1:]+[len(raw)]):
    m=ms.get(key(raw[a-1]))
    if not m: continue
    line=clean(raw[a]+('' if raw[a+1].startswith('Armor') else ' '+raw[a+1])); t=re.match(r'\w+ (.*), ([^,]+)$',line)
    if t:
        ty,al=clean(t.group(1)),re.sub('--','-',clean(t.group(2)))
        if (ty,al)!=(m.get('type'),m.get('alignment')): print(f"TYPE {m['name']}: {m.get('type')} / {m.get('alignment')} -> {ty} / {al}"); m['type'],m['alignment']=ty,al
    en=[]; cur=None
    for l in raw[a+1:b-1]:
        x=ENTRY.match(l)
        if x: cur=[clean(x.group(1)),x.group(2)]; en.append(cur)
        elif cur: cur[1]+=' '+l
    want=[]
    for n,v in en:
        v=re.sub(r'\bH ?it ?:','Hit:',clean(v)); h=ATK.match(v); d=DMG.search(v) if h else None
        if h: want.append((n,int(h.group(3)),h,d))
    names={(key(n),hit) for n,hit,_,_ in want}; have=m.get('attacks') or []
    for x in have:
        if x['name'].startswith('Actions ') and (key(x['name'][8:]),x['toHit']) in names: print(f"NAME {m['name']}: {x['name']}"); x['name']=x['name'][8:]
    if want:
        for x in [x for x in have if (key(x['name']),x['toHit']) not in names]: print(f"GONE {m['name']}: {x['name']} +{x['toHit']} {x['damage']}"); have.remove(x)
    got={(key(x['name']),x['toHit']) for x in have}
    for n,hit,h,d in want:
        if (key(n),hit) in got: continue
        if not d: print(f"SKIP {m['name']}: {n} (no damage)"); continue
        x={'name':n[:40],'kind':f'{h.group(1)} {h.group(2)}'.lower(),'toHit':hit,'damage':(d.group(2) or d.group(3)+'d1').replace(' ',''),'type':d.group(4)}; got.add((key(n),hit))
        print(f"ADD  {m['name']}: {json.dumps(x)}"); have.append(x)
    if have: m['attacks']=have
if '--write' in sys.argv: json.dump(pack,open(PACK,'w'),indent=1,ensure_ascii=False); open(PACK,'a').write('\n')
