#!/usr/bin/env python3
"""MD-172: furniture, barrels and graves for the squares of cover, as dots in src/map/art/cover.js (no picture to load: tiles.js paints them).
Run:  python3 -I scripts/art/build-cover.py <kenney tiny dungeon folder>
Source: kenney.nl/assets/tiny-dungeon, CC0 (NOTICE.md). Rows of a tile are left out or repeated, so that half cover is lower than three quarters; the dark edge is made one dot thinner and the colours are toned down, so that the tokens stay the brightest."""
import os, sys
from PIL import Image
TD = sys.argv[1]; HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'map', 'art')
R = lambda a, b: list(range(a, b + 1))
# name: (tile, its rows from the top down); they stand on the lower edge of the square
PICS = {
 'table': (72, [0, 1, 2, 3, 4, 5, 9, 10, 12, 13, 14, 15]), 'stool': (73, R(5, 13)), 'shelf': (63, R(0, 15)), 'cabinet': (75, R(0, 15)),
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
open(os.path.join(HERE, 'cover.js'), 'w').write("// Written by scripts/art/build-cover.py from Kenney's Tiny Dungeon (CC0); change that, not this. 16 by 16 dots each: a letter is a colour of PAL, a point nothing.\nexport const PAL = " + repr(pal) + ";\nexport const PICS = {\n" + '\n'.join(out) + "\n};\n")
