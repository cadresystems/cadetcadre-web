"""Builds src/fonts/cadetcadre-digits-<weight>.woff2.

Rajdhani has no tabular figures (no 'tnum' feature: its 1 is 334 units wide,
its 4 is 541), so `font-variant-numeric: tabular-nums` does nothing to it and
display numbers jump as they change. This cuts Rajdhani down to the ten digits
and centers each on the widest digit's width. fonts.css serves the result for
0-9 only, everything else still comes from Rajdhani.

Rajdhani is under the SIL Open Font License (no reserved name), which allows
this; the license ships next to the files as OFL.txt.

Run:  pip install fonttools brotli && python scripts/tabular-digits.py
"""
import shutil
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'node_modules/@fontsource/rajdhani'
OUT = ROOT / 'src/fonts'
FAMILY = 'CadetCadre Digits'

for weight in (500, 600, 700):
    font = TTFont(SRC / f'files/rajdhani-latin-{weight}-normal.woff2')
    options = subset.Options(hinting=False, layout_features=[], name_IDs=[0, 1, 2, 4, 6, 13, 14])
    cut = subset.Subsetter(options)
    cut.populate(text='0123456789')
    cut.subset(font)

    cmap, hmtx, glyf = font.getBestCmap(), font['hmtx'], font['glyf']
    digits = [cmap[ord(c)] for c in '0123456789']
    width = max(hmtx[g][0] for g in digits)
    for g in digits:
        advance, bearing = hmtx[g]
        shift = (width - advance) // 2
        glyf[g].coordinates.translate((shift, 0))
        glyf[g].recalcBounds(glyf)
        hmtx[g] = (width, bearing + shift)

    for record in font['name'].names:
        if record.nameID in (1, 4):
            record.string = FAMILY
        elif record.nameID == 6:
            record.string = f'CadetCadreDigits-{weight}'
    font.flavor = 'woff2'
    font.save(OUT / f'cadetcadre-digits-{weight}.woff2')
    print(weight, 'digit width', width)

shutil.copy(SRC / 'LICENSE', OUT / 'OFL.txt')
