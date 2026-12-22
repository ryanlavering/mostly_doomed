#!/usr/bin/env python3
"""Build the SRD 5.1 pack (monsters + conditions) from the text of the official CC-BY-4.0 SRD 5.1 PDF.
   Usage:  node scripts/packs/pdf-to-text.mjs SRD_CC_v5.1.pdf srd51.txt      (needs: npm i pdfjs-dist)
           python3 scripts/packs/make-srd51-pack.py srd51.txt packs/srd-5.1.pack.json      (add --monsters-only to write just the monster list)
   Source: https://dnd.wizards.com/resources/systems-reference-document  (SRD_CC_v5.1.pdf). The attribution statement below is the one
   the SRD asks for; keep it with every copy of the pack.
   This script is also a template: a stat block parser for another text you are allowed to use goes the same way (see docs/packs/FORMAT.md)."""
import re, json, sys
SRC, OUT = sys.argv[1], sys.argv[2]
lines=open(SRC,encoding='utf-8').read().split('\n')
L=[re.sub(r'\s+',' ',l).strip() for l in lines]
SIZE=r'(Tiny|Small|Medium|Large|Huge|Gargantuan)'
head=re.compile(r'^'+SIZE+r'\s+(.+?(?:\([^)]*\))?),\s*(.+)$')   # "humanoid (human, shapechanger), neutral good": the comma inside the brackets is not the separator
# PD-369: a long alignment wraps onto a second line ("... shapechanger), neutral" / "good"; Werebear, Werewolf): join it so the heading is seen
k=0
while k<len(L)-2:
    if re.match(r'^'+SIZE+r'\s',L[k]) and not L[k+1].startswith('Armor Class') and L[k+2].startswith('Armor Class') and not head.match(L[k+1]): L[k]+=' '+L[k+1]; del L[k+1]
    k+=1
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
        # PD-369: Giant Fly (a block inside the magic items text) has no Challenge line, so its block ends at its Languages line
        if not any(x.startswith('Challenge') for x in blk[:60]):
            lg=next((n for n,x in enumerate(blk) if x.startswith('Languages')),None)
            if lg is not None: blk=blk[:lg+1]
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
    nocr=bool(ac and hp and ab and not ch and name=='Giant Fly')   # PD-369: the SRD gives this block no Challenge; cr and xp are left out, not guessed
    if not(ac and hp and ab and (ch or nocr)):
        print('skipped (no usable stat block):',name,file=sys.stderr); continue   # PD-369: Avatar of Death (hit points = half its summoner's) is the one such block
    atks=[]
    act=txt.split(' Actions ',1)[1] if ' Actions ' in txt else ''
    for a in re.finditer(r'([A-Z][A-Za-z\' ()/\-]*?)\. (Melee|Ranged|Melee or Ranged) (Weapon|Spell) Attack: \+(\d+) to hit,(.*?)Hit: (?:\d+ )?\(([\dd +\-]+)\) ([a-z]+) damage',act):
        atks.append({'name':a.group(1).strip(),'kind':(a.group(2)+' '+a.group(3)).lower(),'toHit':int(a.group(4)),'damage':a.group(6).replace(' ',''),'type':a.group(7)})
    cr=ch.group(1) if ch else None
    out.append({'name':clean(name),'size':size,'type':clean(typ),'alignment':clean(align),'ac':int(ac.group(1)),'acNote':(ac.group(2) or ''),'hp':int(hp.group(1)),'hpDice':hp.group(2).replace(' ',''),'speed':clean(sp.group(1)) if sp else '','abilities':dict(zip(['str','dex','con','int','wis','cha'],[int(ab.group(k)) for k in (1,3,5,7,9,11)])),'initMod':int(ab.group(4)),'cr':cr,'xp':int(ch.group(2).replace(',','')) if ch else None,'passive':int(pp.group(1)) if pp else None,'attacks':atks,'_pos':pos})

def nm(n):
    n=n.replace('\xad','').replace('\u2010','-'); n=re.sub(r'\s*-\s*','-',n); return re.sub(r'\s+',' ',n).strip()
monsters=[]
for m in out:
    m['name']=nm(m['name']); m['acNote']=m['acNote'].strip(); del m['_pos']
    if not m['acNote']: del m['acNote']
    if m['cr'] is None: del m['cr'], m['xp']
    if m['passive'] is None: del m['passive']
    if not m['attacks']: del m['attacks']
    monsters.append(m)
monsters.sort(key=lambda m:m['name'].lower())
if len(sys.argv)>3 and sys.argv[3]=='--monsters-only':   # PD-369: write just the monster list (used by add-missing-monsters.py), skip the rest
    json.dump(monsters,open(OUT,'w',encoding='utf-8'),indent=1,ensure_ascii=False); print(len(monsters),'monsters ->',OUT); sys.exit(0)
# conditions (Appendix PH-A)
i0=next(i for i,l in enumerate(L) if l=='Appendix PH-A:'); i1=next(i for i,l in enumerate(L) if l=='Appendix PH-B:')
names=['Blinded','Charmed','Deafened','Exhaustion','Frightened','Grappled','Incapacitated','Invisible','Paralyzed','Petrified','Poisoned','Prone','Restrained','Stunned','Unconscious']
cur=None; sect={}
for l in L[i0+15:i1]:
    if l.startswith('=====') or l.startswith('System Reference Document') or l.startswith('If you note any errors'): continue
    if l in names: cur=l; sect[cur]=[]; continue
    if cur: sect[cur].append(l)
conditions=[{'name':n,'rules':[re.sub(r'\s+',' ',p.replace('\xad','').replace('\u2010','-')).strip() for p in re.split(r'•',' '.join(sect.get(n,[]))) if p.strip()]} for n in names]

# ---------- spells, equipment and magic items ----------
def fix(t):
    t=t.replace('\xad','');
    for c in '\u2010\u2011\u2012\u2013\u2212': t=t.replace(c,'-')
    t=re.sub(r'=====PAGE \d+=====\s*System Reference Document 5\.1\s+\d+','',t); t=t.replace('Vicio us','Vicious')
    t=re.sub(r'-{2,}','-',t); t=re.sub(r'(\w)\s*-\s*(\w)',r'\1-\2',t); return re.sub(r'\s+',' ',t).strip()
SKIP=lambda l: l.startswith('=====') or l.startswith('System Reference Document') or l.startswith('If you note any errors')
def body(lines): return [l for l in lines if not SKIP(l)]
# class spell lists: "Bard Spells" ... "Cantrips (0 Level)" / "1st Level"
classes_of={}
si=next(i for i,l in enumerate(L) if l=='Spell Lists')
cur_class=None
for l in L[si:next(i for i,l in enumerate(L) if l.startswith('Casting Time:'))]:
    m=re.match(r'^(Bard|Cleric|Druid|Paladin|Ranger|Sorcerer|Warlock|Wizard) Spells$',l)
    if m: cur_class=m.group(1); continue
    if cur_class and not SKIP(l) and not re.match(r'^(Cantrips \(0 Level\)|\d(st|nd|rd|th) Level)$',l) and not l.endswith('Spell Descriptions') and len(l)<40: classes_of.setdefault(fix(l),set()).add(cur_class)
# the PDF sometimes breaks a field label mid-word ("Compone nts:"); repair them
def _lab(l):
    m=re.match(r'^([A-Za-z ]{4,16}):(\s.*)?$',l)
    if not m: return l
    flat=m.group(1).replace(' ','').lower()
    for flatkey,key in (('castingtime','Casting Time'),('range','Range'),('components','Components'),('component','Components'),('duration','Duration')):
        if flat==flatkey: return key+':'+(m.group(2) or '')
    return l
L=[_lab(l) for l in L]
spells=[]
ci=[i for i,l in enumerate(L) if l.startswith('Casting Time:')]
LV=re.compile(r'^(?:(\d)(?:st|nd|rd|th)-level (\w+)(?: \((ritual)\))?|(\w+) cantrip)$')
for k,i in enumerate(ci):
    name=fix(L[i-2]); lv=LV.match(fix(L[i-1]))
    if not lv: continue
    level=int(lv.group(1)) if lv.group(1) else 0; school=(lv.group(2) or lv.group(4)).lower(); ritual=bool(lv.group(3))
    end=(ci[k+1]-2) if k+1<len(ci) else len(L)
    if k+1==len(ci): end=next((x for x in range(i,len(L)) if L[x]=='Traps'),end)   # the last spell runs into the next chapter
    head={}; j=i
    for key in ('Casting Time','Range','Components','Duration'):
        txt=L[j][len(key)+1:].strip(); j+=1
        while j<end and not any(L[j].startswith(x+':') for x in ('Casting Time','Range','Components','Duration')) and not (key=='Duration' and (len(L[j])>0 and (L[j-1].endswith('.') or L[j-1].startswith('Duration') ) and False)):
            if key!='Duration' and re.match(r'^(Range|Components|Duration):',L[j]): break
            if key=='Duration': break
            txt+=' '+L[j]; j+=1
        head[key]=fix(txt)
    desc=fix(' '.join(body(L[j:end])))
    higher=''; hm=re.search(r'At Higher Levels\.? ?(.*)$',desc)
    if hm: higher=hm.group(1); desc=desc[:hm.start()].strip()
    sp={'name':name,'level':level,'school':school,'castingTime':head['Casting Time'],'range':head['Range'],'components':head['Components'],'duration':head['Duration'],'text':desc[:3500]}
    if ritual: sp['ritual']=True
    if 'oncentration' in head['Duration']: sp['concentration']=True
    if higher: sp['higher']=higher[:1200]
    cl=sorted(classes_of.get(name,[]))
    if cl: sp['classes']=cl
    spells.append(sp)
spells.sort(key=lambda x:(x['level'],x['name']))
# weapons, armor, gear tables
def rows_between(start_pat, end_pat, rowre, categories):
    i0=next(i for i,l in enumerate(L) if re.match(start_pat,l)); out=[]; cat=''
    for l in L[i0:i0+200]:
        if re.match(end_pat,l): break
        if l in categories: cat=l; continue
        m=rowre.match(l)
        if m: out.append((cat,m))
    return out
weapons=[]
wi=next(i for i,l in enumerate(L) if l.startswith('Name Cost Damage Weight Properties'))
cat=''
for l in L[wi:wi+80]:
    if l in ('Simple Melee Weapons','Simple Ranged Weapons','Martial Melee Weapons','Martial Ranged Weapons'): cat=l.replace(' Weapons','').lower(); continue
    m=re.match(r'^(.+?) (\d[\d,]* [cgesp]p) (\d+d\d+ [a-z]+|—) ([\d/]+ lb\.|—)\s*(.*)$',l)
    if m and cat:
        w={'name':fix(m.group(1)),'category':cat,'cost':m.group(2),'weight':m.group(4)}
        if m.group(3)!='—': d=m.group(3).split(' '); w['damage']=d[0]; w['damageType']=d[1]
        if m.group(5): w['properties']=fix(m.group(5))
        weapons.append(w)
armor=[]
ai=next(i for i,l in enumerate(L) if l.startswith('Armor Cost Armor Class (AC) Strength Stealth Weight'))
cat=''
for l in L[ai:ai+40]:
    if l in ('Light Armor','Medium Armor','Heavy Armor','Shield'): cat=l.lower().replace(' armor',''); continue
    m=re.match(r'^(.+?) (\d[\d,]* [cgesp]p) (\+?\d+(?: \+ Dex modifier(?: \(max 2\))?)?) (—|Str \d+) (—|Disadvantage) ([\d/]+ lb\.)$',l)
    if m and cat: armor.append({'name':fix(m.group(1)),'category':cat,'cost':m.group(2),'ac':m.group(3),'strength':m.group(4) if m.group(4)!='—' else '','stealth':m.group(5) if m.group(5)!='—' else '','weight':m.group(6)})
gear=[]
gi=next(i for i,l in enumerate(L) if l=='Adventuring Gear')
seen=set()
for l in L[gi:gi+420]:
    m=re.match(r'^(.+?) (\d[\d,]* [cgesp]p) (—|[\d./]+(?: ?lb\.)?)$',l)
    if m and not any(x['name']==fix(m.group(1)) for x in gear) and len(m.group(1))<50 and not re.match(r'^\d',m.group(1)): gear.append({'name':fix(m.group(1)),'cost':m.group(2),'weight':m.group(3) if m.group(3)!='—' else ''})
# magic items
TYPE=re.compile(r'^(Armor|Potion|Ring|Rod|Scroll|Staff|Wand|Weapon|Wondrous item)(?: \(([^)]*)\))?, (very rare|rarity varies|common|uncommon|rare|legendary|artifact)\b.*$')
magic=[]
mi=next(i for i,l in enumerate(L) if l=='Magic Items A - Z')
# type lines sometimes wrap over two or three lines; join them when the joined form matches
HEAD=re.compile(r'^(Armor|Potion|Ring|Rod|Scroll|Staff|Wand|Weapon|Wondrous item)\b')
L2=L[:mi+1]; i=mi+1
while i<len(L):
    l=L[i]
    if HEAD.match(l) and not TYPE.match(l) and len(l)<100:
        for n in (1,2):
            if i+n<len(L):
                jn=' '.join([l]+L[i+1:i+1+n])
                if TYPE.match(re.sub(r'\s*\(requires attunement[^)]*\)','',jn).strip()) or TYPE.match(jn):
                    L2.append(jn); i+=n+1; break
        else:
            L2.append(l); i+=1
        continue
    L2.append(l); i+=1
L=L2
idx=[i for i in range(mi,len(L)) if TYPE.match(re.sub(r'\s*\(requires attunement[^)]*\)','',L[i]).strip()) or TYPE.match(L[i])]
for k,i in enumerate(idx):
    j=i-1
    while j>0 and (SKIP(L[j]) or not L[j]): j-=1
    name=fix(L[j])
    if j>1 and re.search(r' (and|of|the|against|to|from|in|on|with)$',L[j-1]): name=fix(L[j-1]+' '+L[j])   # a name wrapped over two lines
    t=TYPE.match(re.sub(r'\s*\(requires attunement[^)]*\)','',L[i]).strip()) or TYPE.match(L[i])
    end=idx[k+1]-1 if k+1<len(idx) else min(len(L),i+60)
    txt=fix(' '.join(body(L[i+1:end])))
    it={'name':name,'type':fix(t.group(1)+(' ('+t.group(2)+')' if t.group(2) else '')),'rarity':t.group(3),'attunement':'requires attunement' in L[i],'text':txt[:3000]}
    magic.append(it)
print(len(spells),'spells,',len(weapons),'weapons,',len(armor),'armor,',len(gear),'gear,',len(magic),'magic items')
pack={'format':'pretty-dice-pack','version':1,'id':'srd-5.1','name':'D&D 5e SRD 5.1',
 'license':{'name':'CC-BY-4.0','url':'https://creativecommons.org/licenses/by/4.0/legalcode','redistributable':True,
  'attribution':'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.'},
 'monsters':monsters,'conditions':conditions,'spells':spells,'weapons':weapons,'armor':armor,'gear':gear,'magicItems':magic}
json.dump(pack,open(OUT,'w',encoding='utf-8'),indent=1,ensure_ascii=False)
print(len(monsters),'monsters,',len(conditions),'conditions ->',OUT)
