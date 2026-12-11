#!/usr/bin/env python3
"""Build the SRD 5.1 pack (monsters + conditions) from the text of the official CC-BY-4.0 SRD 5.1 PDF.
   Usage:  node scripts/packs/pdf-to-text.mjs SRD_CC_v5.1.pdf srd51.txt      (needs: npm i pdfjs-dist)
           python3 scripts/packs/make-srd51-pack.py srd51.txt packs/srd-5.1.pack.json
   Source: https://dnd.wizards.com/resources/systems-reference-document  (SRD_CC_v5.1.pdf). The attribution statement below is the one
   the SRD asks for; keep it with every copy of the pack.
   This script is also a template: a stat block parser for another text you are allowed to use goes the same way (see docs/packs/FORMAT.md)."""
import re, json, sys
SRC, OUT = sys.argv[1], sys.argv[2]
lines=open(SRC,encoding='utf-8').read().split('\n')
L=[re.sub(r'\s+',' ',l).strip() for l in lines]
SIZE=r'(Tiny|Small|Medium|Large|Huge|Gargantuan)'
head=re.compile(r'^'+SIZE+r'\s+(.+?),\s*(.+)$')
mons=[]
i=0
while i<len(L):
    m=head.match(L[i])
    if m and i+1<len(L) and L[i+1].startswith('Armor Class'):
        name=L[i-1]
        # collect block until next head or page-level heading
        j=i+1; blk=[]
        while j<len(L) and not (head.match(L[j]) and j+1<len(L) and L[j+1].startswith('Armor Class')):
            blk.append(L[j]); j+=1
        mons.append((name,m.group(1),m.group(2),m.group(3),blk,i)); i=j; continue
    i+=1
def clean(t): return re.sub(r'\s+',' ',t.replace('−','-').replace('–','-')).strip()
out=[]
for name,size,typ,align,blk,pos in mons:
    txt=' '.join(x for x in blk if not x.startswith('=====') and not x.startswith('System Reference Document'))
    txt=clean(txt)
    sp_=lambda w:r'\s?'.join(w)
    for w in ('Challenge','Armor Class','Hit Points'):
        txt=re.sub(r'\s?'.join(c if c!=' ' else '\\s' for c in w),w,txt)
    txt=re.sub(r'S\s?T\s?R\s+D\s?E\s?X\s+C\s?O\s?N\s+I\s?N\s?T\s+W\s?I\s?S\s+C\s?H\s?A','STR DEX CON INT WIS CHA',txt)
    def fixab(m):
        seg=m.group(2); seg=re.sub(r'(?<=\d) (?=\d)','',seg); seg=re.sub(r'\(\s*([+-])\s*(\d+)\s*\)',r'(\1\2)',seg); return m.group(1)+seg
    txt=re.sub(r'(STR DEX CON INT WIS CHA )(.{0,90})',fixab,txt); txt=re.sub(r'X\s?P\)',"XP)",txt)
    txt=re.sub(r'(\d), (\d{3})',r'\1,\2',txt); txt=re.sub(r'\(\s*([+-]\d+)\s*\)',r'(\1)',txt)
    g=lambda p:(re.search(p,txt) or [None,None])
    ac=re.search(r'Armor Class (\d+)(?: \(([^)]*)\))?',txt)
    hp=re.search(r'Hit Points (\d+) \(([\dd +\-]+)\)',txt)
    sp=re.search(r'Speed (.*?) STR',txt)
    ab=re.search(r'STR DEX CON INT WIS CHA (\d+) \(([+-]\d+)\) (\d+) \(([+-]\d+)\) (\d+) \(([+-]\d+)\) (\d+) \(([+-]\d+)\) (\d+) \(([+-]\d+)\) (\d+) \(([+-]\d+)\)',txt)
    ch=re.search(r'Challenge (\d+/\d+|\d+|—|-) \(([\d,]+) XP\)',txt)
    pp=re.search(r'passive Perception (\d+)',txt)
    if not(ac and hp and ab and ch): continue
    atks=[]
    act=txt.split(' Actions ',1)[1] if ' Actions ' in txt else ''
    for a in re.finditer(r'([A-Z][A-Za-z\' ()/\-]*?)\. (Melee|Ranged|Melee or Ranged) (Weapon|Spell) Attack: \+(\d+) to hit,(.*?)Hit: (?:\d+ )?\(([\dd +\-]+)\) ([a-z]+) damage',act):
        atks.append({'name':a.group(1).strip(),'kind':(a.group(2)+' '+a.group(3)).lower(),'toHit':int(a.group(4)),'damage':a.group(6).replace(' ',''),'type':a.group(7)})
    cr=ch.group(1); 
    out.append({'name':clean(name),'size':size,'type':clean(typ),'alignment':clean(align),'ac':int(ac.group(1)),'acNote':(ac.group(2) or ''),'hp':int(hp.group(1)),'hpDice':hp.group(2).replace(' ',''),'speed':clean(sp.group(1)) if sp else '','abilities':dict(zip(['str','dex','con','int','wis','cha'],[int(ab.group(k)) for k in (1,3,5,7,9,11)])),'initMod':int(ab.group(4)),'cr':cr,'xp':int(ch.group(2).replace(',','')),'passive':int(pp.group(1)) if pp else None,'attacks':atks,'_pos':pos})

def nm(n):
    n=n.replace('\xad','').replace('\u2010','-'); n=re.sub(r'\s*-\s*','-',n); return re.sub(r'\s+',' ',n).strip()
monsters=[]
for m in out:
    m['name']=nm(m['name']); m['acNote']=m['acNote'].strip(); del m['_pos']
    if not m['acNote']: del m['acNote']
    if m['passive'] is None: del m['passive']
    if not m['attacks']: del m['attacks']
    monsters.append(m)
monsters.sort(key=lambda m:m['name'].lower())
# conditions (Appendix PH-A)
i0=next(i for i,l in enumerate(L) if l=='Appendix PH-A:'); i1=next(i for i,l in enumerate(L) if l=='Appendix PH-B:')
names=['Blinded','Charmed','Deafened','Exhaustion','Frightened','Grappled','Incapacitated','Invisible','Paralyzed','Petrified','Poisoned','Prone','Restrained','Stunned','Unconscious']
cur=None; sect={}
for l in L[i0+15:i1]:
    if l.startswith('=====') or l.startswith('System Reference Document') or l.startswith('If you note any errors'): continue
    if l in names: cur=l; sect[cur]=[]; continue
    if cur: sect[cur].append(l)
conditions=[{'name':n,'rules':[re.sub(r'\s+',' ',p.replace('\xad','').replace('\u2010','-')).strip() for p in re.split(r'•',' '.join(sect.get(n,[]))) if p.strip()]} for n in names]
pack={'format':'pretty-dice-pack','version':1,'id':'srd-5.1','name':'D&D 5e SRD 5.1 (monsters and conditions)',
 'license':{'name':'CC-BY-4.0','url':'https://creativecommons.org/licenses/by/4.0/legalcode','redistributable':True,
  'attribution':'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.'},
 'monsters':monsters,'conditions':conditions}
json.dump(pack,open(OUT,'w',encoding='utf-8'),indent=1,ensure_ascii=False)
print(len(monsters),'monsters,',len(conditions),'conditions ->',OUT)
