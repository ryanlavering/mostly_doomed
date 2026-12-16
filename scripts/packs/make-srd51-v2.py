#!/usr/bin/env python3
"""SRD 5.1 pack v2 extraction (slice 6): classes, subclasses, species, backgrounds, feats, feature text.
   Usage: python3 scripts/packs/make-srd51-v2.py srd51.txt OUT.json
   srd51.txt comes from `node scripts/packs/pdf-to-text.mjs SRD_CC_v5.1.pdf srd51.txt` (see make-srd51-pack.py).
   Output goes to ~/code/local/srd-5.1-v2.pack.json; scripts/packs/merge-v2.mjs folds it into the bundled packs/srd-5.1.pack.json.
   Source: SRD 5.1, CC-BY-4.0 (attribution travels with the pack). Prints diagnostics for everything it could not parse; exit 1 on errors."""
import re, json, sys, os
SRC, OUT = sys.argv[1], sys.argv[2]
RAW = open(SRC, encoding='utf-8').read().split('\n')
ERR, WARN = [], []

def clean(s):
    s = s.replace('‐', '-').replace('‑', '-').replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('­', '')
    s = s.replace('-‐‑', '-').replace('−', '-')
    s = re.sub(r'\.   +', '.\x01', s)   # 'Label.   text' (run-in heading) keeps a marker; plain runs of spaces collapse
    return re.sub(r'[ \t]+', ' ', s).strip()
L = [clean(l) for l in RAW]
# drop page furniture
L = [l for l in L if not l.startswith('=====PAGE') and not re.match(r'^System Reference Document 5\.1\s+\d+$', l)]

def slug(n): return re.sub(r'[^a-z0-9]+', '-', n.lower().replace("'", '')).strip('-')

CLASSES = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard']
# Non-slot columns of each class table (hand-listed: they are the SRD table headers, short and stable).
COLS = {
    'Barbarian': ['rages', 'rageDamage'], 'Bard': ['cantrips', 'spellsKnown'], 'Cleric': ['cantrips'], 'Druid': ['cantrips'],
    'Fighter': [], 'Monk': ['martialArts', 'ki', 'unarmoredMovement'], 'Paladin': [], 'Ranger': ['spellsKnown'],
    'Rogue': ['sneakAttack'], 'Sorcerer': ['sorceryPoints', 'cantrips', 'spellsKnown'], 'Warlock': ['cantrips', 'spellsKnown', 'slots', 'slotLevel', 'invocations'],
    'Wizard': ['cantrips'],
}
MINCOLS = {'Barbarian': 2, 'Bard': 2, 'Cleric': 1, 'Druid': 1, 'Monk': 3, 'Rogue': 1, 'Sorcerer': 3, 'Warlock': 4, 'Wizard': 1}   # columns a row always has (a wrapped feature name must not end the row early)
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
    sk = re.search(r'Skills: Choose (\w+) (?:skills )?from ((?:.|\n)*?)\n(?:Equipment)', txt) or re.search(r'Skills: Choose (any) (\w+)(\s*)', txt)
    armor = re.search(r'Armor: (.*)', txt); weap = re.search(r'Weapons: (.*)', txt); tools = re.search(r'Tools: ((?:.|\n)*?)\nSaving Throws', txt)
    if not (hd and saves and sk): ERR.append(f'{name}: header block not parsed')
    nums = {'one': 1, 'two': 2, 'three': 3, 'four': 4}
    skills = [slug(s) for s in re.split(r',\s*(?:and\s+)?|\s+and\s+', re.sub(r'\s+', ' ', sk.group(2)).strip().rstrip('.')) if s.strip()] if sk else []
    # table rows: an ordinal line starts a row; the row runs to the next ordinal line (row 20: at most 6 more lines)
    t0 = next((k for k, l in enumerate(body) if (l == f'The {name}' or l.startswith(f'The {name} ')) and k < 80 and not l.endswith('table.')), None)
    rows, cur = [], None
    k = t0 + 1 if t0 is not None else 0; tend = -1; s20 = -1
    while k < len(body):
        m = ORD.match(body[k])
        if m:
            if cur: rows.append(cur)
            cur = {'level': int(m.group(1)), 'prof': int(m.group(2)), 'rest': [m.group(3)], 'at': k}
        elif cur and len(cur['rest']) < (7 if cur['level'] == 20 else 12): cur['rest'].append(body[k])
        k += 1
        if cur and cur['level'] == 20 and len(cur['rest']) >= 7: break
    if cur: rows.append(cur)
    return dict(a=a, b=b, body=body, hd=int(hd.group(1)) if hd else None, saves=[ABIL[s.strip()] for s in saves.group(1).split(',')] if saves else [],
                skillPick=nums.get(sk.group(1), 2) if sk else 2, skills=skills, armor=armor.group(1) if armor else '', weapons=weap.group(1) if weap else '',
                tools=re.sub(r'\s+', ' ', tools.group(1)) if tools else '', t0=t0, rows=rows)


def headings(body):
    """Feature headings inside a class chapter: short title-case lines with no end punctuation."""
    hs = set()
    for l in body:
        if re.match(r"^[A-Z][A-Za-z'/ -]{1,45}$", l) and not l.endswith(('.', ',')) and l.split()[0] not in ('The', 'At', 'You', 'Your', 'When', 'If', 'As', 'Once', 'Beginning', 'Starting'): hs.add(l)
        elif re.match(r"^[A-Z][A-Za-z'/ -]{2,45} \(\d+ (?:die|dice)\)$", l): hs.add(l)
    return hs

def nkey(t): return re.sub(r'[^a-z0-9]', '', t.lower())
SUBNAME = {'Barbarian': 'Path', 'Bard': 'Bard College', 'Cleric': 'Divine Domain', 'Druid': 'Druid Circle', 'Fighter': 'Martial Archetype', 'Monk': 'Monastic Tradition',
           'Paladin': 'Sacred Oath', 'Ranger': 'Ranger Archetype', 'Rogue': 'Roguish Archetype', 'Sorcerer': 'Sorcerous Origin', 'Warlock': 'Otherworldly Patron', 'Wizard': 'Arcane Tradition'}
TOK2 = re.compile(r'^(?:\d+d\d+|\+\d+|\d+|—|-|Unlimited|\d+(?:st|nd|rd|th))$')

def split_features(words, hs, subname):
    """Greedy: consume words as known feature names (by normalized key); 'X improvement(s)' and 'X feature' are table-only pseudo features."""
    known = {}
    for h in sorted(hs, key=len): known[nkey(h)] = h   # the longer spelling wins: the class table lost the apostrophe ("Thieves Cant"), the heading keeps it ("Thieves' Cant")
    for h in ('Ability Score Improvement', subname + ' feature', 'Path feature'): known[nkey(h)] = h
    out, i = [], 0
    while i < len(words):
        for k in range(min(7, len(words) - i), 0, -1):
            seg = ' '.join(words[i:i + k]).rstrip(',')
            key = nkey(seg)
            alt = key[:-1] if key.endswith('s') else key + 's'
            if key in known or alt in known: out.append(known.get(key) or known[alt]); i += k; break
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
            joined = ' '.join(lines[:n]).replace('--', '-').replace('\x01', ' ')
            if joined.rstrip().endswith(',') and n < len(lines): continue   # a trailing comma means the feature list goes on (Rogue 1: 'Expertise, Sneak Attack,' / "Thieves' Cant")
            notes = re.findall(r'\(([^)]*)\)', joined)
            joined = re.sub(r'\s*\([^)]*\)', '', joined)
            joined = re.sub(r'(\+\d+) ft\.', r'\1ft', joined)
            toks = [t for t in joined.replace(', ', ' , ').split(' ') if t and t != ',']
            toks = [t.rstrip(',') for t in toks]
            cols = [t for t in toks if TOK2.match(t) or re.match(r'^\+\d+ft$', t)]
            words = [t for t in toks if not (TOK2.match(t) or re.match(r'^\+\d+ft$', t))]
            feats, left = split_features(words, hs, sub)
            if left or len(cols) < MINCOLS.get(name, 0): continue
            best = (feats, [c.replace('ft', ' ft.') if c.endswith('ft') else c for c in cols], notes); best_n = n; break
        if best is None: ERR.append(f"{name} {r['level']}: not resolved from {' / '.join(lines[:4])!r}"); continue
        r['features'], r['cols'], r['notes'] = best; r['nlines'] = best_n
        levels.append(r)
    return hs, levels

SUBCLASS = {'Barbarian': 'Path of the Berserker', 'Bard': 'College of Lore', 'Cleric': 'Life Domain', 'Druid': 'Circle of the Land', 'Fighter': 'Champion', 'Monk': 'Way of the Open Hand',
            'Paladin': 'Oath of Devotion', 'Ranger': 'Hunter', 'Rogue': 'Thief', 'Sorcerer': 'Draconic Bloodline', 'Warlock': 'The Fiend', 'Wizard': 'School of Evocation'}
LEVEL_RE = re.compile(r'(\d+)(?:st|nd|rd|th) level')

LEVEL_OVERRIDE = {'Circle Spells': 3}   # the text lists 3rd, 5th, 7th and 9th level together

def build_class(name):
    p = parse_class(name); hs, rows = finish_rows(name, p); body = p['body']
    p['tend'] = rows[-1]['at'] + rows[-1]['nlines'] if rows else -1
    for r in rows: r.pop('at', None); r.pop('nlines', None)
    table_feats = {f for r in rows for f in r['features'] if not f.endswith(' feature') and not re.search(r'improvements?$', f) and f != 'Ability Score Improvement'}
    sub_i = next((i for i, l in enumerate(body) if l == SUBCLASS[name]), None)
    if sub_i is None: ERR.append(f'{name}: subclass heading {SUBCLASS[name]!r} not found')
    t_a, t_b = (p['t0'] or 0), p['tend']   # the class table's lines: row 20 start plus the lines its features used
    marks = []   # (line index, name, owner)
    for i, l in enumerate(body):
        if l in table_feats and not (t_a <= i < t_b) and (sub_i is None or i < sub_i) and not any(m[1] == l for m in marks): marks.append((i, l, 'class'))   # not inside the class table: its wrapped cells (Barbarian 'Rage') are not headings
        elif sub_i is not None and i > sub_i and l in hs and not any(m[1] == l for m in marks) and not re.match(r'^(Hit|Proficienc|Equipment)', l): marks.append((i, l, 'sub'))
    marks.sort()
    feats = {}
    for j, (i, n, owner) in enumerate(marks):
        end = marks[j + 1][0] if j + 1 < len(marks) else len(body)
        if owner == 'class' and sub_i is not None and i < sub_i < end: end = sub_i
        feats[n] = (owner, ' '.join(body[i + 1:end]).strip())
    for n in table_feats:
        if n not in feats: ERR.append(f'{name}: feature {n!r} is in the table but has no text')
    return p, rows, feats, sub_i, marks

SPECIES = ['Dwarf', 'Elf', 'Halfling', 'Human', 'Dragonborn', 'Gnome', 'Half-Elf', 'Half-Orc', 'Tiefling']
SUBRACES = {'Dwarf': 'Hill Dwarf', 'Elf': 'High Elf', 'Halfling': 'Lightfoot', 'Gnome': 'Rock Gnome'}
TRAIT = re.compile(r"^([A-Z][A-Za-z' ()/-]{2,45})\.\x01(.*)$")
SPECIAL = {'Ability Score Increase', 'Age', 'Alignment', 'Size', 'Speed', 'Languages'}

def paragraphs(lines):
    out = []
    for l in lines:
        m = TRAIT.match(l)
        if m: out.append([m.group(1), m.group(2)])
        elif out: out[-1][1] += ' ' + l
    return [(n, re.sub(r'\s+', ' ', t).strip()) for n, t in out]

def asi_of(text):
    got = {}
    for m in re.finditer(r'[Yy]our (\w+) score increases by (\d)', text): got[ABIL[m.group(1)]] = int(m.group(2))
    if re.search(r'ability scores each increase by 1', text): got = {k: 1 for k in ABIL.values()}
    if 'two other ability scores' in text: got['other2'] = 1
    if 'Charisma score increases by 2' in text and 'two other' in text: got['cha'] = 2
    return got

def species_blocks():
    start = next(i for i, l in enumerate(L) if l == 'Dwarf'); end = SPANS['Barbarian']
    idx = {}
    for sp in SPECIES:
        for i in range(start, end):
            if L[i] == sp and sp not in idx: idx[sp] = i; break
    for sp in SPECIES:
        if sp not in idx: ERR.append(f'species {sp} not found')
    return start, end, idx

def build_species(features):
    start, end, idx = species_blocks(); out = []
    marks = sorted((i, sp) for sp, i in idx.items())
    for j, (i, sp) in enumerate(marks):
        stop = marks[j + 1][0] if j + 1 < len(marks) else end
        seg = L[i + 1:stop]; sub = SUBRACES.get(sp); si = next((k for k, l in enumerate(seg) if sub and l == sub), None)
        main = paragraphs(seg[:si] if si is not None else seg); subp = paragraphs(seg[si + 1:]) if si is not None else []
        rec = {'id': slug(sp), 'name': sp, 'asi': {}, 'size': None, 'speed': None, 'features': []}
        for n, t in main:
            if n == 'Ability Score Increase': rec['asi'] = asi_of(t)
            elif n == 'Speed': m = re.search(r'(\d+) feet', t); rec['speed'] = int(m.group(1)) if m else None
            elif n == 'Size': m = re.search(r'size is (\w+)', t); rec['size'] = m.group(1) if m else None
            elif n not in SPECIAL or n == 'Languages':
                fid = slug(n) if n != 'Languages' else slug(sp) + '-languages'
                rec['features'].append(fid); features.append({'id': fid, 'name': n, 'source': sp, 'species': slug(sp), 'text': t})
        if rec['speed'] is None: ERR.append(f'{sp}: no speed')
        if rec['size'] is None: ERR.append(f'{sp}: no size')
        if sub:
            if si is None: ERR.append(f'{sp}: sub-race {sub} not found')
            else:
                sr = {'id': slug(sub), 'name': sub, 'asi': {}, 'features': []}
                for n, t in subp:
                    if n == 'Ability Score Increase': sr['asi'] = asi_of(t)
                    elif n in ('Speed',): m = re.search(r'(\d+) feet', t); sr['speed'] = int(m.group(1)) if m else None
                    elif n not in SPECIAL or n == 'Languages':
                        fid = slug(n) + ('-' + slug(sub) if n == 'Languages' else ''); sr['features'].append(fid); features.append({'id': fid, 'name': n, 'source': sub, 'species': slug(sp), 'subspecies': slug(sub), 'text': t})
                rec['sub'] = [sr]
        out.append(rec)
    return out

def build_background(features):
    i = next((k for k, l in enumerate(L) if l == 'Acolyte' and k > 4000), None)
    if i is None: ERR.append('Acolyte not found'); return []
    seg = L[i + 1:i + 60]; txt = ' '.join(seg)
    sk = re.search(r'Skill Proficiencies: ([A-Za-z, ]+?) Languages:', txt); lg = re.search(r'Languages: (.*?) Equipment:', txt)
    eq = re.search(r'Equipment: (.*?) Feature: ', txt); ft = re.search(r'Feature: ([A-Za-z\' ]+?) (As an acolyte.*?)(?: Feats| Suggested| $)', txt)
    if not (sk and lg and eq and ft): ERR.append('Acolyte block not parsed'); return []
    fid = slug(ft.group(1)); features.append({'id': fid, 'name': ft.group(1), 'source': 'Acolyte', 'background': 'acolyte', 'text': ft.group(2).strip()})
    langs = {'two': 2}.get(lg.group(1).split()[0].lower(), 0)
    return [{'id': 'acolyte', 'name': 'Acolyte', 'skills': [slug(x) for x in sk.group(1).split(',')], 'languages': langs, 'equipment': eq.group(1).strip(), 'features': [fid]}]

def build_feats(features):
    i = next((k for k, l in enumerate(L) if l == 'Grappler' and k > 4000), None)
    if i is None: ERR.append('Grappler not found'); return []
    seg = []
    for l in L[i + 1:i + 40]:
        if l.startswith('Using Ability') or l == 'Using Ability Scores': break
        seg.append(l)
    txt = ' '.join(seg); pre = re.match(r'Prerequisite: (.*?) You', txt)
    body = txt[pre.end() - 3:] if pre else txt
    features.append({'id': 'grappler', 'name': 'Grappler', 'source': 'Feat', 'feat': 'grappler', 'text': body.strip()})
    return [{'id': 'grappler', 'name': 'Grappler', 'prerequisite': pre.group(1) if pre else '', 'features': ['grappler']}]

if __name__ == '__main__':
    classes, subclasses, features = [], [], []
    for c in CLASSES:
        p, rows, feats, sub_i, marks = build_class(c)
        cols = COLS[c]; table = []
        for r in rows:
            vals = list(r['cols']); named = {}
            if c == 'Sorcerer' and r['level'] == 1 and len(vals) == 3: vals.insert(0, '—')   # the SRD's empty Sorcery Points cell is a dash the PDF text drops
            for nm in cols:
                if vals: named[nm] = vals.pop(0)
            slots = [int(v) for v in vals if v.isdigit()] if SLOT_COLS.get(c) else []
            table.append({'level': r['level'], 'prof': r['prof'], 'features': [slug(f) for f in r['features']], 'cols': named, 'slots': slots, **({'notes': r['notes']} if r['notes'] else {})})
        classes.append({'id': slug(c), 'name': c, 'hitDie': p['hd'], 'saves': p['saves'], 'skills': {'pick': p['skillPick'], 'from': p['skills']},
                        'prof': {'armor': p['armor'], 'weapons': p['weapons'], 'tools': p['tools']},
                        'casting': ({'kind': CASTING[c][0], 'ability': CASTING[c][1], 'prepared': CASTING[c][2]} if c in CASTING else None),
                        'subclassLabel': SUBNAME[c], 'table': table})
        sub_id = slug(SUBCLASS[c]); sublist = []; intro = []
        first_sub = min((r['level'] for r in rows if any(f.endswith(' feature') for f in r['features'])), default=3)
        for n, (owner, text) in feats.items():
            if owner == 'class':
                first = next((r['level'] for r in rows if n in r['features']), 1)
                features.append({'id': slug(n), 'name': n, 'source': f'{c} {first}', 'class': slug(c), 'level': first, 'text': text})
            else:
                m = LEVEL_RE.search(text); lv = LEVEL_OVERRIDE.get(n, int(m.group(1)) if m else None)
                if lv is None and sublist:   # a sub-heading (a spell table, a dragon type): it belongs to the feature above
                    pn, plv, ptext = sublist[-1]; sublist[-1] = (pn, plv, ptext + ' ' + n + '. ' + text); continue
                if lv is None: intro.append(n + '. ' + text); continue   # spell lists and tenets before the first real feature stay as the subclass intro
                sublist.append((n, lv, text))
        subclasses.append({'id': sub_id, 'class': slug(c), 'name': SUBCLASS[c], 'intro': ' '.join(intro), 'table': [{'level': lv, 'features': [slug(n)]} for n, lv, _ in sublist if lv]})
        for n, lv, text in sublist: features.append({'id': slug(n), 'name': n, 'source': f'{SUBCLASS[c]} {lv or "?"}', 'subclass': sub_id, 'level': lv, 'text': text})
    species = build_species(features); backgrounds = build_background(features); feats = build_feats(features)
    # a name that two classes or species share (Unarmored Defense, Extra Attack, Darkvision...) gets the owner appended, so ids are unique
    from collections import Counter
    cnt = Counter(f['id'] for f in features); dups = {i for i, n in cnt.items() if n > 1}
    def owner_of(f): return f.get('class') or f.get('species') or f.get('subclass') or f.get('background') or f.get('feat')
    for f in features:
        if f['id'] in dups: f['_old'] = f['id']; f['id'] = f['id'] + '-' + owner_of(f)
    for c in classes:
        for r in c['table']: r['features'] = [(f + '-' + c['id'] if f in dups else f) for f in r['features']]
    for sp in species:
        sp['features'] = [(f + '-' + sp['id'] if f in dups else f) for f in sp['features']]
        for sb in sp.get('sub', []): sb['features'] = [(f + '-' + sp['id'] if f in dups else f) for f in sb['features']]
    for sc in subclasses:
        for r in sc['table']: r['features'] = [(f + '-' + sc['id'] if f in dups else f) for f in r['features']]
    for f in features: f.pop('_old', None)
    v1 = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'packs', 'srd-5.1.pack.json')))   # id, name and the attribution come from the v1 pack
    out = {'format': 'pretty-dice-pack', 'version': 2, 'id': v1['id'] + '-v2', 'name': v1['name'] + ' (rules v2)', 'license': v1['license'], 'classes': classes, 'subclasses': subclasses, 'species': species, 'backgrounds': backgrounds, 'feats': feats, 'features': features}
    open(OUT, 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=1).replace('\\u0001', ' '))
    print('classes', len(classes), 'subclasses', len(subclasses), 'species', len(species), 'backgrounds', len(backgrounds), 'feats', len(feats), 'features', len(features))
    for w in WARN: print('warn:', w)
    for e in ERR: print('ERROR:', e)
    sys.exit(1 if ERR else 0)
