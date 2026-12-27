"""Writes src/monster-text.js: what the SRD 5.1 says of each monster in words (saves, skills, senses, languages, traits, actions, reactions, legendary actions), for the Book. The numbers stay in the pack.
Usage: python3 -I scripts/packs/srd51-monster-text.py <srd text made by pdf-to-text.mjs> <packs/srd-5.1.pack.json> <output>"""
import json, re, sys
lines = [re.sub(r'^(Armor|Hit)\s+(Class|Points)', r'\1 \2', l.strip()) for l in open(sys.argv[1], encoding='utf8')]
lines = [re.sub(r'^Sense\s+s\s+', 'Senses ', l) for l in lines]
lines = [l for l in lines if l and not l.startswith('=====PAGE') and not re.match(r'^(\d+\s+)?System Reference Document 5\.1(\s+\d+)?$', l)]
mons = {m['name']: m for m in json.load(open(sys.argv[2]))['monsters']}
SIZE = re.compile(r'^(Tiny|Small|Medium|Large|Huge|Gargantuan)\b.*,')
heads = [i for i in range(1, len(lines) - 2) if SIZE.match(lines[i]) and any(re.match(r'^Armor Class\s', x) for x in lines[i + 1:i + 3])]
norm = lambda s: re.sub(r'[^a-z]+', ' ', s.lower().replace('’', '')).strip()
byname = {norm(n): n for n in mons}
def flip(n):
    m = re.match(r'^(.*), (.*)$', n); return f'{m[2]} {m[1]}' if m else n
for n in list(mons): byname.setdefault(norm(flip(n)), n)
FIELD = re.compile(r'^(Saving Throws|Skills|Damage Vulnerabilities|Damage Resistances|Damage Immunities|Condition Immunities|Senses|Languages|Challenge)\s+(.*)$')
START = re.compile(r'^([A-Z][A-Za-z’\'\-]*(?: (?:[A-Z][A-Za-z’\'\-]*|of|the|in|to|and|with|or|from|a|by|for|on|its|as))*(?: \([^)]*\))?)\.\s+(\S.*)$')
SECT = {'Actions': 'actions', 'Reactions': 'reactions', 'Legendary Actions': 'legendary'}
def clean(s):
    s = re.sub(r'-?[\u00ad\u2010\u2011]+(\s*)', lambda m: '-', s); s = re.sub(r'-+ ?(?=[a-z])', '-', s) if '-' in s else s
    s = re.sub(r'\s+([,.;:)])', r'\1', re.sub(r'\s+', ' ', s)); return s.strip()
out, missed = {}, []
for h, i in enumerate(heads):
    raw = lines[i - 1]; name = byname.get(norm(raw))
    if not name: missed.append(raw); continue
    end = heads[h + 1] - 1 if h + 1 < len(heads) else next((k for k in range(i, len(lines)) if lines[k].startswith('Appendix')), i + 40)
    d, field, sect, cur = {}, None, None, None
    for l in lines[i + 1:end]:
        if l.startswith('Appendix') or 'Half-Dragon Template' in l: break   # the text goes on about something else
        f = FIELD.match(l)
        if f and sect is None: field = f[1]; d[field] = f[2]; continue
        if l in SECT: sect = SECT[l]; d[sect] = []; cur = None; field = None; continue
        if field == 'Languages' and d[field] == '—': break   # a creature inside an item (the giant fly) has no Challenge line: the words of the item follow, then half the book
        if field and field != 'Challenge': 
            d[field] += ' ' + l; continue
        if field == 'Challenge' and sect is None: sect = 'traits'; d[sect] = []; field = None
        if sect is None: continue
        s = START.match(l)
        # a new entry starts only where the last one has ended
        if s and (cur is None or re.search(r'[.:!)”"]$', cur[1])): cur = [s[1], s[2]]; d[sect].append(cur)
        elif cur: cur[1] += ' ' + l
        elif sect == 'legendary': d.setdefault('legendaryIntro', ''); d['legendaryIntro'] = clean(d['legendaryIntro'] + ' ' + l)
    r = {}
    for k, v in (('saves', 'Saving Throws'), ('skills', 'Skills'), ('vulnerable', 'Damage Vulnerabilities'), ('resist', 'Damage Resistances'), ('immune', 'Damage Immunities'), ('unfazed', 'Condition Immunities'), ('senses', 'Senses'), ('languages', 'Languages')):
        if d.get(v): r[k] = clean(d[v])
    for k in ('traits', 'actions', 'reactions', 'legendary'):
        if d.get(k): r[k] = [[clean(a), clean(b)] for a, b in d[k]]
    for k in ('legendary', 'reactions', 'actions', 'traits'):   # the heading of the next group ("Golems") hangs on the end of the last entry
        if r.get(k):
            last = r[k][-1]; m = re.match(r'^(.*[.!?”)])\s+[A-Z][^.]{0,40}$', last[1])
            if m: last[1] = m[1]
            break
    for k in ('actions', 'traits'):   # beasts have their description behind the last entry
        if r.get(k):
            m = re.match(r'^(.*?[.)])\s+((?:An?|This)\s+' + re.escape(name.split(',')[0]) + r'\b.*)$', r[k][-1][1], re.I)
            if m and 'Hit:' in m[1]: r[k][-1][1], r['about'] = m[1], m[2]
            break
    if d.get('legendaryIntro'): r['legendaryIntro'] = d['legendaryIntro']
    out[name] = r
with open(sys.argv[3], 'w', encoding='utf8') as f:
    f.write('// What the SRD 5.1 says of its monsters in words (CC-BY-4.0, NOTICE.md). Written by scripts/packs/srd51-monster-text.py; loaded only when the Book is opened.\nexport const TEXT = JSON.parse(' + json.dumps(json.dumps(out, ensure_ascii=False, separators=(',', ':')), ensure_ascii=False) + ');\n')
print(len(out), 'of', len(mons), '; no such monster:', missed[:20], '; without text:', [n for n in mons if n not in out][:40])
longest = sorted(((len(b), n, a) for n, r in out.items() for k in ('traits', 'actions') for a, b in r.get(k, [])), reverse=True)[:12]; print(longest)
print('no actions:', [n for n, r in out.items() if not r.get('actions')][:20])
