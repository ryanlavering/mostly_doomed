# Repairs words split mid-word by PDF extraction. Usage: HUNSPELL_DIC=en_US.dic python3 fix-split-words.py in.json out.json
import json,re,collections,sys
import os
S=os.environ.get('WORDLIST_DIR','.')+'/'
voc=set()
for l in open(os.environ['HUNSPELL_DIC'],encoding='utf8',errors='ignore'):
    w=l.strip().split('/')[0].lower()
    if w.isalpha(): voc.add(w)
p=json.load(open(sys.argv[1]))
strs=[]
def walk(o):
    if isinstance(o,str): strs.append(o)
    elif isinstance(o,list):
        for x in o: walk(x)
    elif isinstance(o,dict):
        for x in o.values(): walk(x)
walk(p)
c=collections.Counter(w.lower() for t in strs for w in re.findall(r"[A-Za-z]+",t))
def known(w,strict=False):
    w=w.lower()
    if w in voc or (not strict and c[w]>=5): return True
    for suf in ('s','es','ed','d','ing','er','est','ly','ies'):
        if w.endswith(suf) and (w[:-len(suf)] in voc or w[:-len(suf)]+'e' in voc or w[:-len(suf)]+'y' in voc): return True
    return False
common={'a','i','an','as','at','be','by','do','go','he','if','in','is','it','me','my','no','of','on','or','so','to','up','us','we','the','and','you','can','any','all','are','but','for','not','one','out','who','its','new','may','has','had','her','his','him','how','two','per'}
fixes=collections.Counter()
DENY={('a','DC'),('the','s'),('th','or'),('as','St'),('Ice','S'),('f','t'),('r','d'),('e','the'),('re','in'),('a','t'),('e','a'),('The','s'),('S','trength')}
rx=re.compile(r"(?<!['’A-Za-z])([A-Za-z]+) ([A-Za-z]+)\b")
def fixstr(t):
    def rep(m):
        a,b=m.group(1),m.group(2)
        j=a+b
        if (a,b) in DENY or (a.lower(),b.lower()) in DENY: return m.group(0)
        if not known(j,True): return m.group(0)
        if m.start()>0 and t[m.start()-1] in "'’": return m.group(0)
        # a fragment is suspicious if not a known word, or is short non-common
        sa=(not known(a)) or (len(a)<=2 and a.lower() not in common)
        sb=(b.lower() in ('est','ed','ing','ly','ness','ment') or not known(b)) or (len(b)<=2 and b.lower() not in common)
        if (sa or sb) and not (a.lower() in common and b.lower() in common):
            # guard: both known real words and joined also common word counts
            fixes[(a,b)]+=1
            return j
        return m.group(0)
    prev=None
    while prev!=t:
        prev=t; t=rx.sub(rep,t)
    return t
def apply(o):
    if isinstance(o,str): return fixstr(o)
    if isinstance(o,list): return [apply(x) for x in o]
    if isinstance(o,dict): return {k:apply(v) for k,v in o.items()}
    return o
q=apply(p)
for (a,b),n in fixes.most_common(): print(a,b,n)
print(sum(fixes.values()),file=sys.stderr)
if len(sys.argv)>2: json.dump(q,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
