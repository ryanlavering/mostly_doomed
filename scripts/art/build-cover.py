#!/usr/bin/env python3
"""MD-172: furniture, barrels and graves for the squares of cover, as dots in src/map/art/cover.js (no picture to load: tiles.js paints them).
Run:  python3 -I scripts/art/build-cover.py <kenney tiny dungeon folder> <crawl/tiles clone>
Sources, both CC0 (NOTICE.md): kenney.nl/assets/tiny-dungeon; github.com/crawl/tiles for the large pieces of 2 by 2 squares (MD-174), 32 dots wide, in 20 colours each. Rows of a tile are left out or repeated, so that half cover is lower than three quarters; the dark edge is made one dot thinner and the colours are toned down, so that the tokens stay the brightest."""
import os, re, sys
from PIL import Image
TD, CRAWL = sys.argv[1:3]; HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'map', 'art')
R = lambda a, b: list(range(a, b + 1))
# name: (tile, its rows from the top down); they stand on the lower edge of the square
PICS = {
 'table': (72, [0, 1, 2, 3, 4, 5, 9, 10, 12, 13, 14, 15]), 'stool': (73, R(5, 13)), 'shelf': (63, R(0, 15)), 'cabinet': (75, R(0, 15)), 'chest': (89, R(0, 15)),
 'sack': (66, [1, 2, 3, 4, 8, 9, 12, 13, 14, 15]), 'barrel': (82, [1, 2, 3, 4, 8, 9, 10, 13, 14, 15]),
 'stone': (65, [2, 3, 4, 6, 7, 8, 9, 10, 11, 14]), 'tomb': (65, [1, 2, 3, 4, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 14]), 'cross': (64, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13, 14, 14]),
}
def tone(c): g = sum(c) / 3; return '#%02x%02x%02x' % tuple(round((v * .88 + g * .12) * .8) for v in c)
def cut(n, rows):
    a = Image.open(f'{TD}/Tiles/tile_{n:04d}.png').convert('RGBA'); g = [[a.getpixel((x, y)) for x in range(16)] for y in rows]; g = [[(0, 0, 0, 0)] * 16 for _ in range(16 - len(g))] + g
    bare = lambda x, y: not 0 <= x < 16 or y < 0 or (y < 16 and g[y][x][3] == 0)
    off = {(x, y) for y in range(16) for x in range(16) if g[y][x][3] and max(g[y][x][:3]) < 75 and any(bare(x + p, y + q) for p, q in ((1, 0), (-1, 0), (0, 1), (0, -1)))}
    return [['.' if (x, y) in off or not c[3] else tone(c[:3]) for x, c in enumerate(r)] for y, r in enumerate(g)]
pal = []; out = []
for name, (n, rows) in PICS.items():
    g = cut(n, rows)
    for r in g:
        for c in r:
            if c != '.' and c not in pal: pal.append(c)
    out.append(f"  {name}: '" + '/'.join(''.join('.' if c == '.' else chr(97 + pal.index(c)) for c in r) for r in g) + "',")
N = CRAWL + '/releases/Nov-2015/'
LARGE = {'fountain': 'dngn/blue_fountain', 'fountain2': 'dngn/blue_fountain2', 'dry': 'dngn/dry_fountain', 'angel': 'dngn/statues/statue_angel', 'coffin': 'UNUSED/features/sarcophagus_open', 'princess': 'dngn/statues/statue_princess', 'cat': 'dngn/statues/statue_cat', 'mermaid': 'dngn/statues/statue_mermaid', 'dragon': 'dngn/statues/statue_dragon', 'sword': 'dngn/statues/statue_sword', 'archer': 'dngn/statues/statue_archer', 'column': 'dngn/statues/crumbled_column_3', 'stump': 'dngn/statues/crumbled_column_6', 'wraith': 'dngn/statues/statue_wraith', 'twins': 'dngn/statues/statue_twins', 'elephant': 'dngn/statues/statue_elephant', 'centaur': 'dngn/statues/statue_centaur', 'orb': 'dngn/statues/statue_orb', 'pillar': 'dngn/statues/crumbled_column_1', 'tree': 'dngn/trees/mangrove1', 'tree2': 'dngn/trees/mangrove3'}
UNKNOWN = set(re.findall(r'^- (\S+\.png)', open(CRAWL + '/TILES_UNDER_UNKNOWN_LICENSE.md').read(), re.M)); big = []
for name, f in LARGE.items():
    assert os.path.basename(f) + '.png' not in UNKNOWN, f + ': licence not known'
    im = Image.open(N + f + '.png').convert('RGBA'); assert im.size == (32, 32); on = [[im.getpixel((x, y))[3] > 127 for x in range(32)] for y in range(32)]
    q = im.convert('RGB').quantize(20, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB'); p = []; rows = []
    for y in range(32):
        r = ''
        for x in range(32):
            if not on[y][x]: r += '.'; continue
            c = tone(q.getpixel((x, y)))
            if c not in p: p.append(c)
            r += chr(97 + p.index(c))
        rows.append(r)
    big.append(f"  {name}: [{p!r}, '{'/'.join(rows)}'],")
open(os.path.join(HERE, 'cover.js'), 'w').write("// Written by scripts/art/build-cover.py from Kenney's Tiny Dungeon and the Dungeon Crawl tiles (both CC0); change that, not this. 16 by 16 dots each: a letter is a colour of PAL, a point nothing.\nexport const PAL = " + repr(pal) + ";\nexport const PICS = {\n" + '\n'.join(out) + "\n};\n/* 32 by 32 dots: [colours, rows] */\nexport const LARGE = {\n" + '\n'.join(big) + "\n};\n")
