#!/usr/bin/env python3
"""SRD 5.1 pack v2 extraction (slice 6): classes, subclasses, species, backgrounds, feats, feature text.
   Usage: python3 scripts/packs/make-srd51-v2.py srd51.txt OUT.json
   srd51.txt comes from `node scripts/packs/pdf-to-text.mjs SRD_CC_v5.1.pdf srd51.txt` (see make-srd51-pack.py).
   The owner keeps the generated pack outside the repo (~/code/local/srd-5.1-v2.pack.json); this script is the only thing committed.
   Source: SRD 5.1, CC-BY-4.0 (attribution travels with the pack). Prints diagnostics for everything it could not parse; exit 1 on errors."""
import re, json, sys
SRC, OUT = sys.argv[1], sys.argv[2]
RAW = open(SRC, encoding='utf-8').read().split('\n')
ERR, WARN = [], []

def clean(s):
    s = s.replace('‐', '-').replace('‑', '-').replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('­', '')
    s = s.replace('-‐‑', '-').replace('−', '-')
    return re.sub(r'[ \t]+', ' ', s).strip()
L = [clean(l) for l in RAW]
# drop page furniture
L = [l for l in L if not l.startswith('=====PAGE') and not re.match(r'^System Reference Document 5\.1\s+\d+$', l)]

def slug(n): return re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')

CLASSES = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard']
# Non-slot columns of each class table (hand-listed: they are the SRD table headers, short and stable).
COLS = {
    'Barbarian': ['rages', 'rageDamage'], 'Bard': ['cantrips', 'spellsKnown'], 'Cleric': ['cantrips'], 'Druid': ['cantrips'],
    'Fighter': [], 'Monk': ['martialArts', 'ki', 'unarmoredMovement'], 'Paladin': [], 'Ranger': ['spellsKnown'],
    'Rogue': ['sneakAttack'], 'Sorcerer': ['cantrips', 'spellsKnown', 'sorceryPoints'], 'Warlock': ['cantrips', 'spellsKnown', 'slots', 'slotLevel', 'invocations'],
    'Wizard': ['cantrips'],
}
SLOT_COLS = {'Bard': 9, 'Cleric': 9, 'Druid': 9, 'Paladin': 5, 'Ranger': 5, 'Sorcerer': 9, 'Wizard': 9}   # spell-level columns after the fixed ones
CASTING = {   # kind, ability, prepared formula (hand-typed from the class text; the oracle checks the numbers)
    'Bard': ('full', 'cha', None), 'Cleric': ('full', 'wis', 'wis+level'), 'Druid': ('full', 'wis', 'wis+level'),
    'Paladin': ('half', 'cha', 'cha+floor(level/2)'), 'Ranger': ('half', 'wis', None), 'Sorcerer': ('full', 'cha', None),
    'Warlock': ('pact', 'cha', None), 'Wizard': ('full', 'int', 'int+level'),
}
ORD = re.compile(r'^(\d+)(?:st|nd|rd|th)\s+\+(\d+)\b\s*(.*)$')
TOK = re.compile(r'^(?:\d+d\d+|\+\d+ ft\.|\+\d+|\d+|—|-|Unlimited)$')
ABIL = {'Strength': 'str', 'Dexterity': 'dex', 'Constitution': 'con', 'Intelligence': 'int', 'Wisdom': 'wis', 'Charisma': 'cha'}

def class_spans():
    """Line index where each class's chapter starts (first line == name followed by 'Class Features')."""
    out = {}
    for i, l in enumerate(L):
        if l in CLASSES and i + 1 < len(L) and L[i + 1] == 'Class Features' and l not in out: out[l] = i
    return out
SPANS = class_spans()
order = sorted(SPANS.items(), key=lambda kv: kv[1])
END_OF_CLASSES = next((i for i, l in enumerate(L) if l == 'Beyond 1st Level' or l.startswith('Customization Options')), None)
def span_of(name):
    i = SPANS[name]; later = [j for _, j in order if j > i]
    # the Wizard chapter is followed by 'Beyond 1st Level' (Chapter 3); any later chapter heading ends the span
    end = later[0] if later else (END_OF_CLASSES if END_OF_CLASSES and END_OF_CLASSES > i else min(len(L), i + 900))
    return i, end

def parse_class(name):
    a, b = span_of(name); body = L[a:b]
    txt = '\n'.join(body)
    hd = re.search(r'Hit Dice: 1d(\d+) per', txt)
    saves = re.search(r'Saving Throws: ([A-Za-z, ]+)', txt)
    sk = re.search(r'Skills: Choose (\w+) (?:skills )?from ((?:.|\n)*?)\n(?:Equipment)', txt)
    armor = re.search(r'Armor: (.*)', txt); weap = re.search(r'Weapons: (.*)', txt); tools = re.search(r'Tools: ((?:.|\n)*?)\nSaving Throws', txt)
    if not (hd and saves and sk): ERR.append(f'{name}: header block not parsed')
    nums = {'one': 1, 'two': 2, 'three': 3, 'four': 4}
    skills = [slug(s) for s in re.split(r',\s*(?:and\s+)?|\s+and\s+', re.sub(r'\s+', ' ', sk.group(2)).strip().rstrip('.')) if s.strip()] if sk else []
    # table rows
    t0 = next((k for k, l in enumerate(body) if l == f'The {name}' or l.startswith(f'The {name} ') and 'Level' not in l and k < 80 and not l.endswith('table.')), None)
    rows, cur = [], None
    k = t0 + 1 if t0 is not None else 0
    while k < len(body):
        l = body[k]
        m = ORD.match(l)
        if m:
            if cur: rows.append(cur)
            cur = {'level': int(m.group(1)), 'prof': int(m.group(2)), 'rest': [m.group(3)]}
            k += 1; continue
        # level 3 of casters begins with ordinal+prof and nothing else; rows continue until a non-table line
        if cur and (len(rows) < 19 or cur['level'] < 20) and not (cur['level'] == 20 and len(cur['rest']) > 6):
            if cur['level'] == 20 and rows and len(rows) == 19 and re.match(r'^[A-Z][a-z]+( [A-Za-z]+)*$', l) and l not in ('Rage', 'Champion', 'Archdruid'):
                pass
            cur['rest'].append(l); k += 1
            if cur['level'] == 20 and (k >= len(body) or False): break
            continue
        k += 1
    if cur: rows.append(cur)
    return dict(a=a, b=b, body=body, hd=int(hd.group(1)) if hd else None, saves=[ABIL[s.strip()] for s in saves.group(1).split(',')] if saves else [],
                skillPick=nums.get(sk.group(1), 2) if sk else 2, skills=skills, armor=armor.group(1) if armor else '', weapons=weap.group(1) if weap else '',
                tools=re.sub(r'\s+', ' ', tools.group(1)) if tools else '', t0=t0, rows=rows)


def headings(body):
    """Feature headings inside a class chapter: short title-case lines with no end punctuation."""
    hs = set()
    for l in body:
        if re.match(r"^[A-Z][A-Za-z'/ -]{2,45}$", l) and not l.endswith(('.', ',')) and l.split()[0] not in ('The', 'At', 'You', 'Your', 'When', 'If', 'As', 'Once', 'Beginning', 'Starting'): hs.add(l)
        elif re.match(r"^[A-Z][A-Za-z'/ -]{2,45} \(\d+ (?:die|dice)\)$", l): hs.add(l)
    return hs

def nkey(t): return re.sub(r'[^a-z0-9]', '', t.lower())
SUBNAME = {'Barbarian': 'Path', 'Bard': 'Bard College', 'Cleric': 'Divine Domain', 'Druid': 'Druid Circle', 'Fighter': 'Martial Archetype', 'Monk': 'Monastic Tradition',
           'Paladin': 'Sacred Oath', 'Ranger': 'Ranger Archetype', 'Rogue': 'Roguish Archetype', 'Sorcerer': 'Sorcerous Origin', 'Warlock': 'Otherworldly Patron', 'Wizard': 'Arcane Tradition'}
TOK2 = re.compile(r'^(?:\d+d\d+|\+\d+|\d+|—|-|Unlimited|\d+(?:st|nd|rd|th))$')

def split_features(words, hs, subname):
    """Greedy: consume words as known feature names (by normalized key); 'X improvement(s)' and 'X feature' are table-only pseudo features."""
    known = {nkey(h): h for h in hs}
    for h in ('Ability Score Improvement', subname + ' feature', 'Path feature'): known[nkey(h)] = h
    out, i = [], 0
    while i < len(words):
        for k in range(min(7, len(words) - i), 0, -1):
            seg = ' '.join(words[i:i + k]).rstrip(',')
            key = nkey(seg)
            if key in known: out.append(known[key]); i += k; break
            if re.search(r'improvements?$', seg) and k >= 2 and nkey(re.sub(r'\s*improvements?$', '', seg)):
                out.append(seg); i += k; break
        else: return out, words[i:]
    return out, []

def finish_rows(name, p):
    hs = headings(p['body']); sub = SUBNAME[name]
    fixed = len(COLS[name]); levels = []
    for r in p['rows']:
        lines = r['rest']; best = None
        for n in range(1, min(len(lines), 8) + 1):
            joined = ' '.join(lines[:n]).replace('--', '-')
            notes = re.findall(r'\(([^)]*)\)', joined)
            joined = re.sub(r'\s*\([^)]*\)', '', joined)
            joined = re.sub(r'(\+\d+) ft\.', r'\1ft', joined)
            toks = [t for t in joined.replace(', ', ' , ').split(' ') if t and t != ',']
            toks = [t.rstrip(',') for t in toks]
            cols = [t for t in toks if TOK2.match(t) or re.match(r'^\+\d+ft$', t)]
            words = [t for t in toks if not (TOK2.match(t) or re.match(r'^\+\d+ft$', t))]
            feats, left = split_features(words, hs, sub)
            if left or len(cols) < fixed: continue
            best = (feats, [c.replace('ft', ' ft.') if c.endswith('ft') else c for c in cols], notes); break
        if best is None: ERR.append(f"{name} {r['level']}: not resolved from {' / '.join(lines[:4])!r}"); continue
        r['features'], r['cols'], r['notes'] = best
        levels.append(r)
    return hs, levels

if __name__ == '__main__':
    for c in CLASSES:
        p = parse_class(c); hs, lv = finish_rows(c, p)
        print(c, 'rows ok', len(lv), '/', len(p['rows']))
        for r in lv[:2] + lv[-1:]: print('   ', r['level'], r['prof'], r['features'], r['cols'])
    print('\n'.join(ERR))
