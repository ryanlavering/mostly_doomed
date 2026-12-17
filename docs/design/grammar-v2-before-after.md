# Face block v2: before and after (PD-294 review)

"After" column: what the current build prints (checked against the parser, 2026-12-15). "Before" column: from `custom-set-grammar.md` (Revision 2026-12-13) and the test diff in commit 18e48c2; not re-run on the old build.

| Example | Before | After |
|---|---|---|
| **Face source: packs and seeds** | | |
| `d6{noto}` | shuffled with the implicit seed 1 | natural pack order, prints `1d6{noto}` |
| `d6{noto#1}` | same as `{noto}` | scrambled by seed 1, prints `1d6{noto#1}` (saved text and bags unchanged) |
| `d6{pack=noto;seed=3}` | not supported | full form, prints `1d6{noto#3}` |
| `d6{noto&memes#3}` | pack union | unchanged, prints `1d6{memes&noto#3}` (names sorted) |
| **Picks and slices** | | |
| `d6{noto[12]}` | not supported | glyph 12 of the pack, prints `1d6{noto:boat}` |
| `d6{noto[1:6]}` | not supported | first six glyphs, prints `1d6{noto:sun,noto:moon,...}` |
| `d6{noto[2]=5,"cat"}` | not supported | picks, labels and values mix, prints `1d6{noto:moon=5,"cat"}` |
| **Literal labels** | | |
| `d6{"a","b"*2=7}` | bare-word labels, no counts or values | quoted labels, `*count` then `=value`, prints as typed |
| `d3~d6{"Red","Green","Blue sky"}` | not possible (no labels on mapped dice) | word die on a mapped die, prints `1d3~d6{"Red","Green","Blue sky"}` |
| **Options and old flags** | | |
| `3d6{noto#3;same}` | `3d6{noto#3!same}` | `;same`, prints `3d6{noto#3;same}` |
| `d6{noto#1!same}` | valid | error: `The old ! flags are gone: !same is now ;same (e.g. {noto#1;same})...` |
| `d6{noto#1!ordered}` | pack order, then scrambled | same error; `!ordered` is dropped, leave the seed off |
| `d6{noto#1;noto:cat=7}` | per-glyph override in the `;` clause | error: `Unknown face option ... (use same or seed=N)`; use a list item `noto:cat=7` |
| **Errors on lists** | | |
| `d6{"a",...,"g"}` (7 items) | n/a | `7 faces listed for a d6` |
| `d3~d6{"a","b","c","d"}` | n/a | `4 faces listed for a d3` (logical sides) |
| `d6{"a"=7*2}` | n/a | `Write the count before the value: "a"*2=7` |
| **Variants** | | |
| `d6~trapezohedron{noto#1}` | printed after the block: `1d6{noto#1}~trapezohedron` | prints before the block: `1d6~trapezohedron{noto#1}` |
| `d6{noto#1}~trapezohedron` | the only order | still parses, normalises to `1d6~trapezohedron{noto#1}` |
| `d6~tr` | full variant name only | shortest unique prefix, prints `1d6~trapezohedron` (ambiguous prefix: error listing candidates) |
| `d6#tr` | not supported | `#` stands for `~` (phone typing), prints `1d6~trapezohedron` |
| `d6#tr{noto#1}` | not supported | prints `1d6~trapezohedron{noto#1}`; `#` inside the block is still the seed |

Roundness variants (`~name=NN`) do not get prefix matching.
