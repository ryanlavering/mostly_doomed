#!/usr/bin/env python3
"""PD-420: the traits of the SRD 5.1 stat blocks that add to an attack, as numbers the table can use.
   Usage:  python3 scripts/packs/add-tactics.py srd51.txt packs/srd-5.1.pack.json     (srd51.txt: see make-srd51-pack.py)
           node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
   Per monster, only when the text has it: tactics: {pack: true (Pack Tactics), martial: '2d6' (Martial Advantage), charge: {name, ft, with, damage, type, dc, prone}} (Charge, Pounce, Trampling Charge).
   Every other field of the pack is left alone. Trait blocks whose monster is not in the pack are listed."""
import re, json, sys
SRC, PACK = sys.argv[1], sys.argv[2]
raw=[l.rstrip() for l in open(SRC,encoding='utf-8').read().split('\n') if not l.startswith('=====') and not l.startswith('System Reference Document') and not re.fullmatch(r'\s*\d+\s*',l)]
clean=lambda t: re.sub(r'\s+',' ',t.replace('−','-').replace('–','-').replace('\xad','').replace('‐','-').replace('’',"'")).strip()
key=lambda n: re.sub(r'\s*-\s*','-',clean(n)).replace(' ','').lower()
SIZE=r'^(Tiny|Small|Medium|Large|Huge|Gargantuan)\s'
starts=[i for i in range(1,len(raw)-2) if re.match(SIZE,raw[i]) and (raw[i+1].startswith('Armor Class') or raw[i+2].startswith('Armor Class'))]
ENTRY=re.compile(r"^([A-Z][^.]{1,70})\.\s{2,}(.*)$")
END=re.compile(r'^(Actions|Reactions|Legendary Actions|Challenge)\b')
found={}
for a,b in zip(starts,starts[1:]+[len(raw)]):
    entries=[]; cur=None
    for l in raw[a+1:b-1]:
        if END.match(l): cur=None; continue
        m=ENTRY.match(l)
        if m: cur=[clean(m.group(1)),m.group(2)]; entries.append(cur)
        elif cur: cur[1]+=' '+l
    out={}
    for n,t in entries:
        t=re.sub(r'(\w)- (?=[a-z])',r'\1-',clean(t)); n=re.sub(r' \(.*\)$','',n)
        if n=='Pack Tactics': out['pack']=True
        if n=='Martial Advantage': out['martial']=re.search(r'\((\d+d\d+)\)',t).group(1)
        if n in ('Charge','Pounce','Trampling Charge'):
            m=re.search(r'at least (\d+) feet straight toward .*? hits it with (?:an?|its) ([a-z]+)(?: attack)? on the same turn',t)
            if not m: print('not understood:',raw[a-1],t[:160]); continue
            c={'name':n,'ft':int(m.group(1)),'with':m.group(2)}
            d=re.search(r'extra (?:\d+ )?\((\d+d\d+)\) ([a-z]+) damage',t)
            if d: c.update({'damage':d.group(1),'type':d.group(2)})
            s=re.search(r'DC (\d+) Strength saving throw',t)
            if s: c.update({'dc':int(s.group(1)),'prone':'knocked prone' in t})
            out['charge']=c
    if out: found[key(raw[a-1])]=out
pack=json.load(open(PACK)); n=0
for m in pack['monsters']:
    m.pop('tactics',None); d=found.pop(key(m['name']),None)
    if d: m['tactics']=d; n+=1; print(m['name'],json.dumps(d), '' if 'charge' not in d or any(d['charge']['with'].rstrip('s') in a['name'].lower() for a in m.get('attacks') or []) else '<-- no such attack')
json.dump(pack,open(PACK,'w'),indent=1,ensure_ascii=False); open(PACK,'a').write('\n')
print(n,'monsters with tactics; not in the pack:',', '.join(found) or 'none')
