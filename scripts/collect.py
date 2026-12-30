"""Private RSS review queue and validated public data snapshots. Python 3.11+."""
import csv
import hashlib
import io
import json
import os
import re
import sys
import tarfile
import time
from collections import Counter
from datetime import datetime, timedelta, timezone, date
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

ROOT = Path(os.environ.get("STATE_DIR", ".veille"))
FEEDS = {
    "CNIL": "https://www.cnil.fr/fr/rss.xml",
    "CERT-FR": "https://www.cert.ssi.gouv.fr/actualite/feed/",
    "IT-Connect": "https://www.it-connect.fr/feed/",
    "Numerama": "https://www.numerama.com/feed/",
    "LeMagIT": "https://www.lemagit.fr/rss/ContentSyndication.xml",
    "ZATAZ": "https://www.zataz.com/feed/",
    "Next": "https://next.ink/feed/",
    "Le Monde Informatique": "https://www.lemondeinformatique.fr/flux-rss/thematique/securite/rss.xml",
    "Clubic": "https://www.clubic.com/feed/antivirus-securite-informatique.rss",
    "01net": "https://www.01net.com/actualites/feed/",
    "UnderNews": "https://www.undernews.fr/feed",
    "Silicon": "https://www.silicon.fr/feed",
    "Generation NT": "https://www.generation-nt.com/export/rss.xml",
    "BFM Tech": "https://www.bfmtv.com/rss/tech/",
    "pwn.watch": "https://pwn.watch/t/france/feed.xml",
}
# Le flux RSS de Bonjour la fuite s'arrête à 10 entrées et en perd les jours chargés : lire ses fichiers sources.
BLF = "Bonjour la fuite"
BLF_FILES = "https://framagit.org/aeris/bonjour-la-fuite/-/archive/main/bonjour-la-fuite-main.tar.gz?path=leaks"
# Sources sans filtre sur le titre, et dont l'ancre distingue les entrées : chaque entrée de Bonjour la fuite est une fuite,
# et pwn.watch ne liste sous « France » que quelques cyberattaques, avec des titres en anglais que PATTERN ne reconnaît pas.
UNFILTERED = {BLF, "pwn.watch"}
LEAST = 800  # l'archive ne fait que grandir : moins de fuites, c'est un téléchargement incomplet
KEEP_DAYS = 90
PATTERN = re.compile(r"fuites? (?:massive[s]? )?de (?:donn|fichiers|renseignements)|violation[s]? de donn|exfiltr|vol de donn|données (?:personnelles )?(?:dérob|expos|comprom|volé|divulgu|piraté)|victime d.un[e]? (?:cyberattaque|intrusion)"
                     r"|fuite présumée|une fuite menace|fuites? de (?:plus de |près de )?\d|données d['’]\S+ (?:dérob|volé)|dit avoir volé|intrusion chez"
                     r"|\bcyberattaque (?:chez|frappe|au|à|de la|du|d['’]|contre)|cyberattaques en série contre"
                     r"|(?:subi|après|suspicion de) (?:une )?cyberattaque|\bpiratage (?:du|de la|des|d['’])", re.I)
API = "https://www.data.gouv.fr/api/1/datasets/notifications-a-la-cnil-de-violations-de-donnees-a-caractere-personnel/"


def fetch(url, limit=4000000):
    with urlopen(Request(url, headers={"User-Agent": "RegistreFR/1.0"}), timeout=20) as res:
        data = res.read(limit + 1)
        if len(data) > limit or not res.url.startswith("https://"):
            raise ValueError("Réponse refusée")
        return data


def save(name, value):
    tmp = ROOT / (name + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2))
    tmp.replace(ROOT / name)


def load(name, default):
    path = ROOT / name
    return json.loads(path.read_text()) if path.exists() else default


def collect_feed(source, data, queue):
    if b"<!DOCTYPE" in data.upper():
        raise ValueError("DTD refusée")
    items = ET.fromstring(data).findall("./channel/item")
    if not items:
        raise ValueError("Flux vide")
    for item in items:
        title = (item.findtext("title") or "").strip()
        url = urlsplit((item.findtext("link") or "").strip())
        if not relevant(source, title) or url.scheme != "https" or not url.hostname:
            continue
        link = urlunsplit((url.scheme, url.netloc, url.path, url.query.split("utm_")[0].rstrip("&"),
                           url.fragment if source in UNFILTERED else ""))
        key = hashlib.sha256(link.encode()).hexdigest()[:20]
        queue.setdefault(key, dict(source=source, title=title[:350], url=link,
                                   published=item.findtext("pubDate"), status="pending"))["seen"] = date.today().isoformat()


def parse_leak(text):
    """Une fuite de Bonjour la fuite. Sous-ensemble de YAML suffisant pour ces fichiers : le conteneur n'a pas PyYAML."""
    leak, field = {}, None
    clean = lambda v: v[1:-1].replace("''", "'") if len(v) > 1 and v[0] == v[-1] and v[0] in "'\"" else v
    for line in text.splitlines():
        if not line.strip() or line.startswith(("---", "#")):
            continue
        top = re.match(r"([a-z_]+):\s*(.*)$", line)
        if top:
            field, value = top[1], top[2].strip()
            leak[field] = value if value not in ("", "|", ">", "|-", ">-") else []
        elif re.match(r"\s*- ", line):
            leak[field].append(line.strip()[2:].strip())
        elif isinstance(leak[field], str):
            leak[field] += " " + line.strip()
        elif re.match(r"\s+href:", line):
            leak[field][-1] = line.split("href:", 1)[1].strip()
        elif leak[field]:
            leak[field][-1] += " " + line.strip()
        else:
            leak[field] = line.strip()
    return {k: [clean(x) for x in v] if isinstance(v, list) else clean(v) for k, v in leak.items()}


def leaks(archive):
    """Pistes de l'archive, lue en mémoire : aucun fichier n'est écrit sur le disque."""
    found = {}
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
        for member in tar:
            if not member.isfile() or not member.name.endswith(".yml") or member.size > 50000:
                continue
            leak = parse_leak(tar.extractfile(member).read().decode())
            day = date.fromisoformat(leak["date"]).isoformat()
            # Même adresse que le flux RSS, pour garder les clés des pistes déjà traitées.
            name = leak["processor"].replace("'", "’")
            url = "https://bonjourlafuite.eu.org/#" + quote(f"{name}-{day}", safe="!~*'()")
            links = [x if x.startswith("http") else "https://bonjourlafuite.eu.org/" + x for x in leak.get("links", [])]
            # L'ancre de la page, elle, garde l'apostrophe droite.
            anchor = "https://bonjourlafuite.eu.org/#" + quote(f"{leak['processor']}-{day}", safe="!~*'()")
            found[hashlib.sha256(url.encode()).hexdigest()[:20]] = dict(
                source=BLF, title=name[:350], url=anchor, published=day, status="pending",
                statut=leak.get("status") or "confirmed", sensible=leak.get("sensitive") == "true",
                prestataire=leak.get("subcontractor") or None, volume=leak.get("volume") or None,
                donnees=leak.get("data") or [], preuves=links)
    if len(found) < LEAST:
        raise ValueError("Archive incomplète")
    return found


def collect_leaks(archive, queue):
    """Fuites des KEEP_DAYS derniers jours. Les plus anciennes se lisent avec « veille.py rattrapage »."""
    limit = date.fromordinal(date.today().toordinal() - KEEP_DAYS).isoformat()
    for key, lead in leaks(archive).items():
        if lead["published"] >= limit:
            queue[key] = lead | dict(status=queue.get(key, lead)["status"], seen=date.today().isoformat())


def relevant(source, title):
    return source in UNFILTERED or bool(PATTERN.search(title))


def prune(queue):
    """Retire les pistes absentes des flux depuis KEEP_DAYS jours, pour que la file ne grossisse pas sans fin."""
    limit = date.fromordinal(date.today().toordinal() - KEEP_DAYS).isoformat()
    for key in [k for k, x in queue.items() if x.setdefault("seen", date.today().isoformat()) < limit]:
        del queue[key]


SPLIT = re.compile(r",(?! )")
HEAD = ["Date de réception", "Secteur", "Natures", "Nombre de personnes", "Typologies", "sensibles", "Origines", "Causes", "Information"]
BANDS = {
    "Entre 0 et 5 personnes": "0 à 5 personnes",
    "Entre 6 et 50 personnes": "6 à 50 personnes",
    "Entre 51 et 300 personnes": "51 à 300 personnes",
    "Entre 301 et 5000 personnes": "301 à 5\u00a0000 personnes",
    "Plus de 5000 personnes": "Plus de 5\u00a0000 personnes",
}
LABELS = {
    "Etat civil": "État civil",
    "Données relatives à des informations financières, économiques": "Données financières",
    "NIR": "Numéro de sécurité sociale",
    "La violation concerne d'autres données": "Autres données",
    "Les données concernées ne sont pas connues pour le moment": "Pas encore connues",
    "Piratage, logiciel malveillant et/ou hameçonnage": "Piratage, logiciel malveillant ou hameçonnage",
    "Données personnelles envoyées à un mauvais destinataire": "Envoi à un mauvais destinataire",
    "Données de la mauvaise personne affichées sur le portail du client": "Données d’un autre client affichées",
    "Equipement perdu ou volé": "Équipement perdu ou volé",
    "Commerce ; réparation d'automobiles et de motocycles": "Commerce et réparation automobile",
}


def label(value):
    value = re.sub(r"\s*\([^)]*\)", "", value.replace("''", "'")).strip()
    return LABELS.get(value, value).replace("'", "’")


def parse_cnil(text):
    """Série mensuelle et répartitions annuelles du CSV de la CNIL."""
    rows = csv.reader(io.StringIO(text), delimiter=";")
    next(rows)
    head = next(rows)
    if len(head) != len(HEAD) or any(name not in cell for name, cell in zip(HEAD, head)):
        raise ValueError("Schéma CNIL modifié")
    counts, years = Counter(), {}
    for row in rows:
        datetime.strptime(row[0], "%Y-%m")
        counts[row[0]] += 1
        year = years.setdefault(row[0][:4], {k: Counter() for k in ("n", "secteurs", "personnes", "donnees", "origines")})
        year["n"]["total"] += 1
        year["n"]["malveillant"] += "malveillant" in row[7]
        year["n"]["sensibles"] += row[5] == "Oui"
        year["secteurs"][label(row[1])] += 1
        year["personnes"][BANDS[row[3]]] += 1
        for field, cell in (("donnees", row[4]), ("origines", row[6])):
            for value in SPLIT.split(cell):
                if value:
                    year[field][label(value)] += 1
    stats = {}
    for name, year in sorted(years.items()):
        if any(len(year[k]) > 40 for k in ("secteurs", "donnees", "origines")):
            raise ValueError("Schéma CNIL modifié")
        stats[name] = dict(n=year["n"]["total"], malveillant=year["n"]["malveillant"], sensibles=year["n"]["sensibles"],
                           personnes=[[v, year["personnes"][v]] for v in BANDS.values()],
                           **{k: [list(x) for x in year[k].most_common()] for k in ("origines", "secteurs", "donnees")})
    return dict(sorted(counts.items())), stats


def cnil():
    resources = json.loads(fetch(API))["resources"]
    url = max((x for x in resources if x["format"] == "csv"), key=lambda x:x["last_modified"])["url"]
    if not url.startswith("https://static.data.gouv.fr/resources/notifications-a-la-cnil-"):
        raise ValueError("Source CNIL inconnue")
    return parse_cnil(fetch(url, 80000000).decode("utf-8-sig"))


def sanctions():
    data = json.loads(fetch("https://sanstrace.fr/observatoire/fuites.json"))
    result = []
    for x in data["evenements"]:
        if x["type"] != "sanction":
            continue
        url = urlsplit(x["source"])
        date.fromisoformat(x["date"])
        if (url.scheme != "https" or url.netloc not in {"www.cnil.fr", "www.legifrance.gouv.fr"}
                or not isinstance(x["organisme"], str) or not x["attribution"]
                or (x["montant_euros"] is not None and not isinstance(x["montant_euros"], (int,float)))):
            raise ValueError("Décision invalide")
        result.append(dict(name=x["organisme"], date=x["date"], amount=x["montant_euros"],
                           url=url.geturl(), attribution=x["attribution"]))
    return result


# Base européenne des vulnérabilités, tenue par l'ENISA. Elle reprend les failles numérotées dans le monde entier.
# Elle refuse (403 ou 429) une adresse qui envoie trop de requêtes, une vingtaine en une minute depuis le serveur.
# D'où la pause entre elles et, après un refus, l'attente avant de reprendre. En secondes.
EUVD = "https://euvdservices.enisa.europa.eu/api/search?"
PAUSE, REFUSED = 10, 120


def product(names, brand):
    """Nom court des produits touchés : leur début commun, sans la marque, la version ni les parenthèses."""
    names = [re.split(r"\s(?=\d|\(|AND\b|[Vv]ersion\b|[–—-]\s)", name)[0].split() for name in names if name != "n/a"]
    common = []
    for words in zip(*names):
        if len(set(words)) > 1:
            break
        common.append(words[0])
    return " ".join(common[1:] if common and common[0].lower() == brand else common)[:60]


def flaws(old, today, limit=900):
    """Failles publiées par mois et par logiciel, et celles que des pirates exploitent. « Un an » : 365 jours.

    La recherche de chaque logiciel est dans data/logiciels.json. Elle porte sur l'éditeur (vendor) ou le produit,
    sauf pour WordPress, dont les extensions ont des centaines d'éditeurs, et pour Firefox, car Mozilla ne remplit
    pas ces champs : l'organisme qui a numéroté la faille (assigner) les remplace. `limit` : durée en secondes.
    """
    software = json.loads(Path("data/logiciels.json").read_text())
    since, late, sent = today - timedelta(days=364), time.monotonic() + limit, 0
    months = [f"{y}-{m:02}" for y in range(today.year - 4, today.year + 1) for m in range(1, 13) if (y, m) <= (today.year, today.month)]
    # Les mois anciens ne changent presque plus. Ceux qui étaient récents au dernier relevé sont comptés de nouveau.
    stale = (date.fromisoformat(old["jour"]) - timedelta(days=60)).isoformat()[:7] if old else ""

    def search(**query):
        nonlocal sent
        problem = "trop lente"
        while time.monotonic() < late:
            time.sleep(PAUSE)
            sent += 1
            try:
                return json.loads(fetch(EUVD + urlencode(query)))
            except HTTPError as exc:
                if exc.code not in (403, 429):
                    raise
                problem = f"refus {exc.code} à la requête {sent}"
                exc.close()
                time.sleep(REFUSED)
        raise TimeoutError("Base européenne : " + problem)

    def published(start, end, **query):
        return search(fromDate=start, toDate=end, page=0, size=1, **query)["total"]

    def month(key):
        first = date.fromisoformat(key + "-01")
        return published(first, (first + timedelta(days=31)).replace(day=1) - timedelta(days=1))

    new = dict(jour=today.isoformat(), total=published(since, today),
               avant=published(since - timedelta(days=365), since - timedelta(days=1)), exploitees=0,
               mois={k: month(k) if k >= stale else old["mois"][k] for k in months},
               logiciels={k: dict(failles=published(since, today, **x["recherche"]), exploitees=0) for k, x in software.items()})
    exploited, page, total = {}, 0, 1
    while page * 100 < min(total, 2000):
        answer = search(exploited="true", fromKEVDate=since, toKEVDate=today, page=page, size=100)
        exploited |= {x["id"]: x for x in answer["items"]}
        page, total = page + 1, answer["total"]
    recent = []
    for x in exploited.values():
        day = datetime.strptime(x["exploitedSince"], "%b %d, %Y, %I:%M:%S %p").date()
        # Une faille exploitée depuis des années peut n'entrer que maintenant dans la liste européenne.
        if day < since:
            continue
        new["exploitees"] += 1
        names = [p["product"]["name"] for p in x["enisaIdProduct"]]
        fields = dict(vendor=[v["vendor"]["name"] for v in x["enisaIdVendor"]], product=names, assigner=[x["assigner"]])
        # Même règle que la recherche de la base : le nom contient le mot cherché, majuscules ou non.
        concerned = [k for k, y in software.items() if all(any(word in name.lower() for word in words.split(",") for name in fields[field])
                                                           for field, words in y["recherche"].items())]
        for name in concerned:
            new["logiciels"][name]["exploitees"] += 1
        if concerned:
            recent.append(dict(cve=next(iter(re.findall(r"CVE-\d{4}-\d+", x["aliases"])), x["id"]), logiciel=concerned[0],
                               produit=product(names, concerned[0]), jour=day.isoformat()))
    new["recentes"] = sorted(recent, key=lambda x: (x["jour"], [int(n) for n in re.findall(r"\d+", x["cve"])]), reverse=True)[:8]
    # Si la base ne comprenait plus un filtre, elle répondrait zéro, ou le même total à toutes les questions.
    year = list(new["mois"].values())[-13:]
    if (len(exploited) != total or len(new["recentes"]) < 8 or not .9 * sum(year[1:]) < new["total"] < 1.1 * sum(year)
            or not all(0 < x["failles"] < new["total"] / 2 for x in new["logiciels"].values())):
        raise ValueError("Comptes incohérents")
    return new


def run():
    ROOT.mkdir(exist_ok=True, parents=True)
    queue = load("queue.json", {})
    report = {}
    for source, url in FEEDS.items():
        try:
            before = len(queue)
            collect_feed(source, fetch(url), queue)
            report[source] = len(queue)-before
        except Exception as exc:
            report[source] = str(exc)
    try:
        before = len(queue)
        collect_leaks(fetch(BLF_FILES), queue)
        report[BLF] = len(queue)-before
    except Exception as exc:
        report[BLF] = str(exc)
    prune(queue)
    save("queue.json", queue)
    fresh = lambda name: (ROOT / name).exists() and time.time()-(ROOT / name).stat().st_mtime < 86400
    for name, function in [("cnil.json", cnil), ("sanctions.json", sanctions)]:
        try:
            stats = name == "cnil.json"
            if fresh(name) and (not stats or (ROOT / "cnil-stats.json").exists()):
                report[name] = "cache"
                continue
            new = function()
            if stats:
                new, stats = new
            old = load(name, json.loads((Path("data") / name).read_text()))
            if len(new) < len(old) or (name == "cnil.json" and (not set(old)<=set(new) or sum(new.values()) < .95*sum(old.values()))):
                raise ValueError("Export potentiellement incomplet")
            save(name, new)
            if stats:
                save("cnil-stats.json", stats)
            report[name] = len(new)
        except Exception as exc:
            report[name] = str(exc)
    try:
        if not fresh("failles.json"):
            save("failles.json", flaws(load("failles.json", json.loads(Path("data/failles.json").read_text())), date.today()))
            report["failles.json"] = "à jour"
        else:
            report["failles.json"] = "cache"
    except Exception as exc:
        report["failles.json"] = str(exc)
    report["checked"] = datetime.now(timezone.utc).isoformat()
    save("status.json", report)
    print(json.dumps(report, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    if len(sys.argv)>1 and sys.argv[1]=="list":
        for key, x in load("queue.json", {}).items():
            if not (ROOT / ("done-"+key)).exists() and x["status"]=="pending" and relevant(x["source"], x["title"]):
                print(key, x["source"], x["title"], x["url"])
    elif len(sys.argv)==3 and sys.argv[1]=="dismiss":
        key=sys.argv[2]
        if not re.fullmatch("[a-f0-9]{20}",key) or key not in load("queue.json",{}):
            sys.exit("Identifiant inconnu")
        (ROOT / ("done-"+key)).touch()
    elif len(sys.argv)==3 and sys.argv[1]=="failles":
        # « failles 2026 » : l'année civile seule, pour le bilan. Les 365 jours finissent alors le 31 décembre.
        ROOT, end = Path("data"), date(int(sys.argv[2]), 12, 31)
        whole = flaws(load("failles.json", {}), end, 3600)
        save(f"failles-{end.year}.json", {**whole, "jour": min(end, date.today()).isoformat()})
    elif len(sys.argv)>1 and sys.argv[1]=="failles":
        # Refait le fichier du dépôt, affiché tant que le serveur n'a pas fait son propre relevé.
        ROOT = Path("data")
        save("failles.json", flaws(load("failles.json", {}), date.today(), 3600))
    else:
        run()
