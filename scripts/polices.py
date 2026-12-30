"""Refait les deux polices du site à partir des originaux de Google Fonts (licence OFL).

    pip install fonttools brotli
    python3 scripts/polices.py Inter[opsz,wght].ttf SourceSerif4[opsz,wght].ttf

Originaux : github.com/google/fonts, dossiers ofl/inter et ofl/sourceserif4.
Le serveur garde les polices en cache 30 jours : changer VERSION, puis les adresses dans
public/style.css, public/bilan.css et scripts/test.js, quand le contenu change.
"""

import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

VERSION = 2
# Latin-1 sauf le trait d'union conditionnel, puis œ, Œ, Ÿ, la ponctuation, l'espace fine insécable, l'euro, les flèches et ✓.
CHARACTERS = [
    *range(0x20, 0x7F),
    *range(0xA0, 0xAD),
    *range(0xAE, 0x100),
    *map(ord, "ŒœŸ–—‘’‚“”„…\u202f€−←↑→↓↗✓"),
]
# La licence de Source Serif réserve son nom : les versions modifiées en portent un autre.
FONTS = [
    ("RegistroSans", {"opsz": 14, "wght": (400, 700)}),
    ("RegistroSerif", {"opsz": 32, "wght": (400, 600)}),
]

for path, (name, axes) in zip(sys.argv[1:], FONTS, strict=True):
    font = TTFont(path)
    options = subset.Options(layout_features=["kern", "tnum"], notdef_outline=True)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=CHARACTERS)
    subsetter.subset(font)
    font = instantiateVariableFont(font, axes)
    for record in list(font["name"].names):
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = name
    font.flavor = "woff2"
    target = f"public/{name}-{VERSION}.woff2"
    font.save(target)
    missing = "".join(chr(c) for c in CHARACTERS if c not in font.getBestCmap())
    print(target, "sans", repr(missing) if missing else "aucun manque")
