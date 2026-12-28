"""Writes src/rulesets/pf2/bestiary.js from the Monster Core records of github.com/foundryvtt/pf2e (commit 25a5cf4244dd54fcbbe295640f5d2a1af546a2d5,
packs/pf2e/pathfinder-monster-core/*.json), numbers only: no descriptions, no special abilities, plain names. The credit is in NOTICE.md.
Usage: python3 -I scripts/packs/pf2-monsters.py <folder with the json files> <output file>"""
import json, os, sys

NAMES = """Giant Rat|Goblin Warrior|Kobold Warrior|Skeleton Guard|Zombie Shambler|Giant Centipede|Viper|Guard Dog|Animated Broom|Eagle|Orc Scrapper|Goblin Commando|Goblin Dog|Hobgoblin Soldier|Kobold Scout|Wolf|Hunting Spider|Hyena
Ghoul Stalker|Plague Zombie|Lizardfolk Defender|Orc Veteran|Animated Armor|Boar|Bugbear Prowler|Crocodile|Giant Bat|Ghoul Soldier|Skeletal Champion|Orc Commander|Zombie Brute|Wererat|Leopard|Giant Viper|Dire Wolf|Grizzly Bear|Ogre Warrior
Skeletal Giant|Giant Scorpion|Hell Hound|Wight|Animated Statue|Lion|Werewolf|Minotaur Hunter|Ogre Glutton|Gargoyle|Tiger|Hobgoblin Archer|Cyclops|Forest Troll|Harpy|Yeti""".replace('\n', '|').split('|')
SIZE = {'tiny': 'Tiny', 'sm': 'Small', 'med': 'Medium', 'lg': 'Large', 'huge': 'Huge'}
KIND = [('undead', 'undead'), ('construct', 'construct'), ('animal', 'beast'), ('fiend', 'fiend'), ('giant', 'giant'), ('goblin', 'humanoid (goblinoid)'), ('hobgoblin', 'humanoid (goblinoid)'), ('bugbear', 'humanoid (goblinoid)'), ('orc', 'humanoid (orc)'), ('kobold', 'humanoid (kobold)'), ('beast', 'monstrosity'), ('humanoid', 'humanoid')]
BAND = {'Skeletal Champion': 'bones', 'Skeletal Giant': 'bones', 'Goblin Dog': 'goblins', 'Dire Wolf': 'wolves', 'Viper': 'snakes', 'Giant Viper': 'snakes', 'Animated Broom': 'armor', 'Animated Statue': 'armor', 'Ogre Glutton': 'orcs', 'Ogre Warrior': 'orcs'}
HARM = {'acid', 'bleed', 'cold', 'electricity', 'fire', 'poison', 'bludgeoning', 'piercing', 'slashing', 'physical', 'mental', 'force', 'sonic', 'vitality', 'void'}


def far(q):
    if q.get('range') and q['range'].get('increment'): return q['range']['increment']
    return next((int(t.split('-')[1]) for t in q['traits']['value'] if t.startswith('thrown-')), 0)


def strike(i):
    q = i['system']; rolls = list(q['damageRolls'].values())
    if not rolls: return None
    r, reach = far(q), next((int(t.split('-')[1]) for t in q['traits']['value'] if t.startswith('reach-')), 5)
    a = {'name': i['name'], 'kind': 'ranged' if r else 'melee', 'toHit': q['bonus']['value'], 'damage': rolls[0]['damage'], 'type': rolls[0]['damageType']}
    if r: a.update(range=r, long=2 * r)   # one range increment, then a second at -2
    elif reach > 5: a['reach'] = reach
    if rolls[1:]: a['plus'] = [{'damage': x['damage'], 'type': x['damageType']} for x in rolls[1:]]
    return a


def record(j):
    s = j['system']; a = s['attributes']; traits = s['traits']['value']; pub = s['details']['publication']
    assert pub['license'] == 'ORC' and 'Monster Core' in pub['title'], (j['name'], pub)
    m = {'name': j['name'], 'system': 'pf2', 'size': SIZE[s['traits']['size']['value']], 'type': next((k for t, k in KIND if t in traits), 'monstrosity'), 'cr': s['details']['level']['value'], 'ac': a['ac']['value'], 'hp': a['hp']['max'],
         'speed': ', '.join([f"{a['speed']['value']} ft."] + [f"{o['type']} {o['value']} ft." for o in a['speed'].get('otherSpeeds', [])]),
         'mods': {k: s['abilities'][k]['mod'] for k in ('str', 'dex', 'con', 'int', 'wis', 'cha')}, 'saves': {'con': s['saves']['fortitude']['value'], 'dex': s['saves']['reflex']['value'], 'wis': s['saves']['will']['value']},
         'passive': 10 + s['perception']['mod'], 'sight': 60 if any(x['type'] == 'darkvision' for x in s['perception']['senses']) else 0, 'attacks': [x for x in map(strike, [i for i in j['items'] if i['type'] == 'melee']) if x]}
    if j['name'] in BAND: m['band'] = BAND[j['name']]
    immune = [x['type'] for x in a.get('immunities', []) if x['type'] in HARM]
    mindless = 'mindless' in traits   # nothing that works on the mind works on it
    if mindless: immune.append('mental')
    if immune: m['immune'] = immune
    ignores = [x['type'] for x in a.get('immunities', []) if x['type'] in ('paralyzed', 'unconscious')] + (['frightened', 'fleeing', 'fascinated', 'confused'] if mindless else [])
    if ignores: m['ignores'] = ignores
    # [type, how much, ...what it does not stop]
    for key, src in (('soak', 'resistances'), ('weak', 'weaknesses')):
        if a.get(src): m[key] = [[x['type'], x['value'], *(x.get('exceptions') or [])] for x in a[src]]
    if a.get('hardness'): m['hard'] = a['hardness']['value']
    return m


by = {}
for f in os.listdir(sys.argv[1]):
    with open(os.path.join(sys.argv[1], f)) as h: j = json.load(h)
    if j.get('type') == 'npc': by[j['name']] = j
out = sorted((record(by[n]) for n in NAMES), key=lambda m: (m['cr'], m['name']))
with open(sys.argv[2], 'w') as h:
    h.write('// Monsters of the second edition, levels -1 to 5: numbers from Monster Core (NOTICE.md), written by scripts/packs/pf2-monsters.py; change that, not this. `cr` is the level; `mods` and `saves` are bonuses;\n'
            '// `soak` and `weak` are [type, how much, ...what gets past it]; `hard` is Hardness; `sight` is how far it sees in the dark. Their special abilities are not here yet.\nexport const BESTIARY = [\n')
    h.write(''.join('  ' + json.dumps(m, separators=(',', ':')) + ',\n' for m in out) + '];\n')
print(len(out), 'creatures')
