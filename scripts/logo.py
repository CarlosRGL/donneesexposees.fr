"""Logo d'une fiche, repris de l'icône du site officiel de l'organisme.

    python3 scripts/logo.py                          liste les fiches sans logo
    python3 scripts/logo.py <id> <domaine>           enregistre public/marks/<id>.png
    python3 scripts/logo.py <id> <id d'une fiche>    reprend le logo d'une autre fiche
    python3 scripts/logo.py <id> <image.png>         prend une image trouvée à la main

L'icône vient du cache de favicons de Google : quelques Ko, et les sites qui refusent les robots
y figurent aussi. Le script ne sait pas si le domaine est le bon : regarder l'image.
"""
import json
import struct
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

MARKS = Path("public/marks")
ICON = "https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=64&url=https://"
MIN = 32  # le logo s'affiche sur 34 px : en dessous, il est flou


def icon(domain):
    try:
        with urlopen(ICON + domain, timeout=15) as answer:
            data = answer.read()
    except HTTPError as error:
        raise SystemExit(f"Pas d'icône pour {domain} (HTTP {error.code})")
    return check(data, domain)


def check(data, source):
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit(f"L'image de {source} n'est pas un PNG")
    size = min(struct.unpack(">II", data[16:24]))
    if size < MIN:
        raise SystemExit(f"Image de {source} trop petite ({size} px) : chercher plus grand")
    return data


def main(args):
    rows = json.loads(Path("data/approved.json").read_text(encoding="utf-8"))
    missing = [x for x in rows if not (MARKS / f"{x['id']}.png").exists()]
    if not args:
        for x in missing:
            print(x["id"], x["name"], sep="\t")
        return
    if len(args) != 2:
        raise SystemExit(__doc__)
    name, source = args
    if name not in [x["id"] for x in missing]:
        raise SystemExit(f"{name} : fiche inconnue, ou logo déjà présent")
    known = MARKS / f"{source}.png"
    target = MARKS / f"{name}.png"
    if known.exists():
        data = known.read_bytes()
    elif source.endswith(".png"):
        data = check(Path(source).read_bytes(), source)
    else:
        data = icon(source)
    target.write_bytes(data)
    print(f"{target} : à regarder avant de le committer")


if __name__ == "__main__":
    main(sys.argv[1:])
