#!/usr/bin/env python3
"""PD-368: add damage resistances, immunities and vulnerabilities to the monsters of the SRD 5.1 pack, read from the text of the official PDF.
   Usage:  python3 scripts/packs/add-resistances.py srd51.txt packs/srd-5.1.pack.json     (srd51.txt: see make-srd51-pack.py)
           node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
   Each entry is a damage type, or a type with a condition: "piercing (nonmagical)", "(nonmagical, not silvered)", "(nonmagical, not adamantine)".
   Stops when a line of the text is not understood, so nothing is dropped in silence."""
import re, json, sys
SRC, PACK = sys.argv[1], sys.argv[2]
L=[re.sub(r'\s+',' ',l).strip() for l in open(SRC,encoding='utf-8').read().split('\n')]
clean=lambda t: re.sub(r'\s+',' ',t.replace('−','-').replace('–','-').replace('\xad','').replace('‐','-').replace('’',"'")).strip()
name=lambda n: re.sub(r'\s*-\s*','-',clean(n)).replace(' ','').lower()   # the text layer puts stray spaces in some names
head=re.compile(r'^(Tiny|Small|Medium|Large|Huge|Gargantuan)\s+(.+?),\s*(.+)$')
k=0
while k<len(L)-2:   # PD-369: a long alignment wraps onto a second line (Werebear, Bandit); join it so the heading is seen
    if re.match(r'^(Tiny|Small|Medium|Large|Huge|Gargantuan)\s',L[k]) and not L[k+1].startswith('Armor Class') and L[k+2].startswith('Armor Class') and not head.match(L[k+1]): L[k]+=' '+L[k+1]; del L[k+1]
    k+=1
starts=[i for i in range(len(L)-1) if head.match(L[i]) and L[i+1].startswith('Armor Class')]
NEXT=r'(?:Saving Throws|Skills|Damage Vulnerabilities|Damage Resistances|Damage Immunities|Condition Immunities|Sense ?s)\b'
LABELS=(('resist','Damage Resistances'),('immune','Damage Immunities'),('vulnerable','Damage Vulnerabilities'))
TYPES='acid bludgeoning cold fire force lightning necrotic piercing poison psychic radiant slashing thunder'.split()
SKIP={"piercing from magic weapons wielded by good creatures"}   # Rakshasa: depends on who holds the weapon, the DM's call
def parse(v):
    out=[]
    for part in v.split(';'):
        part=part.strip()
        if part in SKIP: continue
        m=re.match(r"^(.*?) from nonmagical attacks(?: (?:that aren't|not made with) (silvered|adamantine)(?: weapons)?)?$",part)
        cond=f" (nonmagical{', not '+m.group(2) if m.group(2) else ''})" if m else ''
        for t in re.split(r',\s*(?:and\s+)?|\s+and\s+',m.group(1) if m else part):
            if t not in TYPES: sys.exit(f'not understood: {v!r} ({t!r})')
            out.append(t+cond)
    return out
found={}
for a,b in zip(starts,starts[1:]+[len(L)]):
    txt=clean(' '.join(x for x in L[a+1:b] if not x.startswith('=====') and not x.startswith('System Reference Document'))).split(' Challenge ')[0]
    r={}
    for k,lab in LABELS:
        m=re.search(lab+r' (.*?) (?='+NEXT+')',txt)
        if m:
            p=parse(m.group(1))
            if p: r[k]=p
        elif lab in txt: sys.exit(f'{L[a-1]}: {lab} has no end')
    found[name(L[a-1])]=r
pack=json.load(open(PACK)); n=0; missing=[]
for m in pack['monsters']:
    for k,_ in LABELS: m.pop(k,None)
    r=found.get(name(m['name']))
    if r is None: missing.append(m['name']); continue
    m.update(r); n+=bool(r)
if missing: sys.exit(f'no stat block for {missing}')
json.dump(pack,open(PACK,'w'),indent=1,ensure_ascii=False); open(PACK,'a').write('\n')
print(n,'of',len(pack['monsters']),'monsters have resistances, immunities or vulnerabilities')
