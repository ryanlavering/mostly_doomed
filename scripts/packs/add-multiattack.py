#!/usr/bin/env python3
"""MD-86: add the Multiattack of the SRD 5.1 stat blocks to the pack.
   Usage:  python3 scripts/packs/add-multiattack.py srd51.txt packs/srd-5.1.pack.json     (srd51.txt: see make-srd51-pack.py)
           node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
   multi: a list of ways to spend the Attack action, each a list of attacks: a name of the monster's own attacks, "A|B" for a choice, "*m" any melee attack, "*r" any ranged or thrown one, "*" any.
   Plain wordings are read from the text; the others are written out in ODD, each after its text. Left out, since the pack has not the attack or the rule cannot be kept: SKIP."""
import re, json, sys
SRC, PACK = sys.argv[1], sys.argv[2]
raw=[l.rstrip() for l in open(SRC,encoding='utf-8').read().split('\n') if not l.startswith('=====') and not l.startswith('System Reference Document') and not re.fullmatch(r'\s*\d+\s*',l)]
clean=lambda t: re.sub(r'\s+',' ',t.replace('−','-').replace('–','-').replace('\xad','').replace('‐','-').replace('’',"'")).strip()
key=lambda n: re.sub(r'\W','',n).lower()
N={'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'seven':7}
ODD={
 'Centaur':[['Pike','Hooves'],['Longbow']*2], 'Barbed Devil':[['Claw','Claw','Tail'],['Hurl Flame']*2], 'Horned Devil':[['Fork|Hurl Flame','Fork|Hurl Flame','Tail|Hurl Flame']], 'Erinyes':[['*']*3],
 'Dragon Turtle':[['Bite','Claw','Claw'],['Bite','Tail']], 'Drider':[['Longsword|Bite','Longsword','Longsword'],['Longbow|Bite','Longbow','Longbow']], 'Fire Elemental':[['Touch']*2],
 'Violet Fungus':[['Rotting Touch']*2],   # 1d4 of them: about two
 'Efreeti':[['Scimitar']*2,['Hurl Flame']*2], 'Grick':[['Tentacles','Beak']],   # the beak only after a hit, in the text
 'Half-Red Dragon Veteran':[['Longsword','Longsword','Shortsword']], 'Veteran':[['Longsword','Longsword','Shortsword']],
 'Hydra':[['Bite']*5],   # as many as it has heads
 'Lizardfolk':[['Bite','Heavy Club|Spiked Shield|Javelin'],['Heavy Club','Spiked Shield|Javelin'],['Javelin','Spiked Shield']],
 'Werebear':[['Claw (Bear or Hybrid Form Only)']*2,['Greataxe (Humanoid or Hybrid Form Only)']*2], 'Manticore':[['Bite','Claw','Claw'],['Tail Spike']*3],
 'Medusa':[['Snake Hair','Shortsword','Shortsword'],['Longbow']*2], 'Oni':[['Claw (Oni Form Only)']*2,['Glaive']*2], 'Vampire Spawn':[['Claws','Claws|Bite']],
 'Wight':[['Longsword|Life Drain','Longsword'],['Longbow']*2], 'Xorn':[['Claw','Claw','Claw','Bite']], 'Bandit Captain':[['Scimitar','Scimitar','Dagger'],['Dagger']*2],
 'Gladiator':[['*m']*3,['*r']*2], 'Scout':[['*m']*2,['*r']*2], 'Behir':[['Bite','Constrict']], 'Lamia':[['Claws','Dagger']], 'Purple Worm':[['Bite','Tail Stinger']],
}
SKIP={'Tyrannosaurus Rex':'its two attacks need two targets','Gibbering Mouther':'one attack','Mummy':'one attack','Mummy Lord':'one attack','Roper':'the tendrils are not in the pack'}
starts=[i for i in range(1,len(raw)-2) if re.match(r'^(Tiny|Small|Medium|Large|Huge|Gargantuan)\s',raw[i]) and (raw[i+1].startswith('Armor Class') or raw[i+2].startswith('Armor Class'))]
pack=json.load(open(PACK,encoding='utf-8')); by={key(m['name']):m for m in pack['monsters']}
for m in pack['monsters']: m.pop('multi',None)
def named(m,word):
    w=re.sub(r's$','',word.lower()); hit=[a['name'] for a in m['attacks'] if re.sub(r's$','',re.sub(r'\s*\(.*','',a['name']).lower())==w]
    return hit[0] if hit else None
def read(m,t):
    t=t.split('. ')[0] if 'then makes' not in t else t[t.index('then makes'):]
    w=re.search(r'makes (\w+) (?:([a-z ]+) )?attacks?(?: with its (\w+))?(.*)',t)
    if not w or w.group(1) not in N: return None
    n,kind,own,rest=N[w.group(1)],w.group(2),w.group(3),w.group(4)
    if ':' in rest:
        out=[]
        for q,names in re.findall(r'(one|two|three|four|five|six) with its ([a-z ]+?)(?=,| and |\.|$)',rest):
            got=[x for x in (named(m,p.strip()) for p in names.split(' or ')) if x]
            if not got: return None
            out+=['|'.join(got)]*N[q]
        return [out] if len(out)==n else None
    if kind in ('melee',): return [['*m']*n]
    x=named(m,kind or own or ''); return [[x]*n] if x else None
done=set(); bad=[]
for a,b in zip(starts,starts[1:]+[len(raw)]):
    m=by.get(key(clean(raw[a-1]))); body=raw[a+1:b-1]
    for i,l in enumerate(body):
        if not m or not l.startswith('Multiattack.') or m['name'] in done: continue
        for x in body[i+1:]:
            if re.match(r"^([A-Z][^.]{1,70})\.(\s{2,}|$)",x) or re.match(r'^(Actions|Reactions|Legendary Actions)\b',x): break
            l+=' '+x
        t=clean(l)[13:]; done.add(m['name'])
        if m['name'] in SKIP: print('left out:',m['name'],'-',SKIP[m['name']]); continue
        odd=next((v for k,v in ODD.items() if key(k)==key(m['name'])),None); got=odd or read(m,t)
        if not got: bad.append((m['name'],t)); continue
        names={x['name'] for x in m['attacks']}; miss=[p for way in got for s in way for p in s.split('|') if p[0]!='*' and p not in names]
        if miss: bad.append((m['name'],miss)); continue
        m['multi']=got; print(('* ' if odd else '  ')+m['name'],json.dumps(got),'|',t[:110])
# the heading of the Water Elemental was not seen when the pack was made: its attack stood with the Fire Elemental
fire,water=by['fireelemental'],by['waterelemental']; fire['attacks']=[a for a in fire['attacks'] if a['name']!='Slam']
for a in fire['attacks']: a['rider']=a['rider'].replace(' , swim 90 ft.','')
water['multi']=[['Slam','Slam']]
print(sum('multi' in m for m in pack['monsters']),'monsters with multi; not read:',bad or 'none')
if '--dry' not in sys.argv: json.dump(pack,open(PACK,'w',encoding='utf-8'),indent=1,ensure_ascii=False); open(PACK,'a').write('\n')
