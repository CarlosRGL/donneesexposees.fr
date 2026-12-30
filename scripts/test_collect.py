import io
import json
import tarfile
from datetime import date
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qsl, urlsplit
import collect

collect.PAUSE = collect.REFUSED = 0

class CollectTest(unittest.TestCase):
    def test_duplicates_and_noise(self):
        queue = {}
        for query in ["", "?utm_source=test"]:
            collect.collect_feed("CNIL", f"""<rss><channel>
            <item><title>Fuite de données chez Exemple</title><link>https://www.cnil.fr/test{query}</link></item>
            <item><title>Serveurs piratés</title><link>https://www.cnil.fr/autre</link></item>
            </channel></rss>""".encode(), queue)
        self.assertEqual(len(queue), 1)
        self.assertEqual(next(iter(queue.values()))["status"], "pending")

    def test_title_filter(self):
        for title in [
            "Le paiement en ligne des amendes est suspendu après la fuite de 2,7 millions de PV",
            "12,5 millions de numéros de Sécurité sociale issus du piratage d'Almerys seraient en téléchargement gratuit",
            "Le stationnement résidentiel de Lyon a subi une cyberattaque qui a compromis des données personnelles",
            "Cyberattaque : les données d’AlphaTango dérobées",
            "Carte de presse : une fuite menace les journalistes",
        ]:
            self.assertTrue(collect.relevant("Clubic", title), title)
        for title in [
            "Technics EAH-A1000 : j’ai passé 10 heures de vol avec ce petit bijou de hi-fi nomade",
            "Cybersécurité : le Parlement adopte la transposition de NIS 2",
            "Cyberattaques : l’IA utilisée pour cibler près de 80 agences gouvernementales américaines",
            "Meta aurait partagé 90 To de livres piratés sur BitTorrent",
        ]:
            self.assertFalse(collect.relevant("Clubic", title), title)

    def test_unfiltered_feed_and_pruning(self):
        queue = {}
        collect.collect_feed("Bonjour la fuite", """<rss><channel>
        <item><title>Exemple</title><link>https://bonjourlafuite.eu.org/#Exemple-2026-12-21</link></item>
        <item><title>Autre</title><link>https://bonjourlafuite.eu.org/#Autre-2026-12-21</link></item>
        </channel></rss>""".encode(), queue)
        self.assertEqual(len(queue), 2)
        self.assertTrue(all(collect.relevant(x["source"], x["title"]) for x in queue.values()))
        next(iter(queue.values()))["seen"] = "2020-01-01"
        collect.prune(queue)
        self.assertEqual([x["title"] for x in queue.values()], ["Autre"])

    def test_english_feed_is_not_filtered(self):
        item = "<rss><channel><item><title>[medium] ENGIE discloses breach of French customer data</title><link>https://pwn.watch/i/engie</link></item></channel></rss>"
        queue = {}
        collect.collect_feed("Clubic", item.encode(), queue)
        self.assertEqual(queue, {})
        collect.collect_feed("pwn.watch", item.encode(), queue)
        self.assertEqual([x["url"] for x in queue.values()], ["https://pwn.watch/i/engie"])

    def archive(self, **files):
        out = io.BytesIO()
        with tarfile.open(fileobj=out, mode="w:gz") as tar:
            for name, text in files.items():
                info = tarfile.TarInfo(f"bonjour-la-fuite-main-leaks/leaks/{name}.yml")
                info.size = len(text.encode())
                tar.addfile(info, io.BytesIO(text.encode()))
        return out.getvalue()

    def test_leaks_archive(self):
        today = date.today().isoformat()
        archive = self.archive(
            crosscall="---\nprocessor: Crosscall\nsubcontractor: Yotpo\ndate: 2026-12-23\ndata:\n- Nom, prénom\n- 'Diplômes,\n  niveau d’expérience'\nlinks:\n- img/crosscall.png\n",
            humanite="---\n# commentaire\nprocessor: L'Humanité\ndate: 2026-12-18\nstatus: claimed\nlinks:\n- text: Source\n  href: https://exemple.fr/a\n",
            recente=f"---\nprocessor: Exemple\ndate: {today}\nsensitive: true\ndata:\n - Santé\n",
            ancienne="---\nprocessor: Ancien\ndate: 2020-01-01\n")
        with patch.object(collect, "LEAST", 4):
            found = collect.leaks(archive)
            # Clés calculées par la collecte quand elle lisait le flux RSS : elles ne doivent pas changer.
            self.assertEqual(found["98923c595d170c711c56"]["preuves"], ["https://bonjourlafuite.eu.org/img/crosscall.png"])
            self.assertEqual(found["98923c595d170c711c56"]["donnees"], ["Nom, prénom", "Diplômes, niveau d’expérience"])
            self.assertEqual((found["b81bf811bf9c374f6661"]["statut"], found["b81bf811bf9c374f6661"]["preuves"]), ("claimed", ["https://exemple.fr/a"]))
            # Le titre prend l'apostrophe typographique, l'ancre garde celle de la page.
            self.assertEqual((found["b81bf811bf9c374f6661"]["title"], found["b81bf811bf9c374f6661"]["url"]),
                             ("L’Humanité", "https://bonjourlafuite.eu.org/#L'Humanit%C3%A9-2026-12-18"))
            key = next(k for k, x in found.items() if x["title"] == "Exemple")
            queue = {key: dict(status="done")}
            collect.collect_leaks(archive, queue)
        self.assertNotIn("Ancien", [x["title"] for x in queue.values()])
        self.assertEqual((queue[key]["status"], queue[key]["sensible"], queue[key]["seen"]), ("done", True, today))
        with self.assertRaises(ValueError):
            collect.leaks(archive)

    def test_invalid_export_preserves_snapshot(self):
        with TemporaryDirectory() as tmp, patch.object(collect,"ROOT",Path(tmp)), patch.object(collect,"FEEDS",{}), patch.object(collect,"fetch",side_effect=OSError("hors ligne")), patch.object(collect,"cnil",return_value=({},{})),patch.object(collect,"sanctions",return_value=[]):
            collect.save("cnil.json", {"2026-01": 888})
            collect.os.utime(Path(tmp)/"cnil.json",(1,1))
            collect.run()
            self.assertEqual(collect.load("cnil.json",{}),{"2026-01":888})
            self.assertFalse((Path(tmp)/"sanctions.json").exists())
            self.assertFalse((Path(tmp)/"cnil-stats.json").exists())

    def flaws(self, known, old, count=None, refused={}):
        """Un relevé du 30 décembre 2026 avec une fausse base européenne : cent failles par jour, une par jour et par logiciel.

        `refused` : le code HTTP des requêtes refusées, d'après leur numéro."""
        asked = []

        def fetch(url, limit=0):
            query = dict(parse_qsl(urlsplit(url).query))
            asked.append(query)
            if len(asked) in refused:
                raise HTTPError(url, refused[len(asked)], "", {}, None)
            if "exploited" in query:
                start = int(query["page"]) * int(query["size"])
                return json.dumps(dict(items=known[start:start + 100], total=len(known))).encode()
            days = (date.fromisoformat(query["toDate"]) - date.fromisoformat(query["fromDate"])).days + 1
            narrow = {"vendor", "product", "assigner"} & set(query)
            return json.dumps(dict(items=[], total=(count or (lambda days, narrow: days * (1 if narrow else 100)))(days, narrow))).encode()

        with patch.object(collect, "fetch", fetch):
            return collect.flaws(old, date(2026, 12, 30)), asked

    def exploited(self, number, since, vendor="Exemple", products=("n/a",), assigner="mitre"):
        return dict(id=f"EUVD-2026-{number}", aliases=f"GHSA-aaaa\nCVE-2026-{number}\n", exploitedSince=since + ", 12:00:00 AM", assigner=assigner,
                    enisaIdVendor=[dict(vendor=dict(name=vendor))], enisaIdProduct=[dict(product=dict(name=x)) for x in products])

    def test_flaws(self):
        windows = ("Windows 10 Version 1607", "Windows Server 2016 (Server Core installation)")
        known = [self.exploited(n, "Feb 1, 2026") for n in range(300, 410)] + [
            self.exploited(200, "Dec 30, 2025", "Microsoft", windows),  # un jour trop tôt
            self.exploited(201, "Dec 31, 2025", "Microsoft", windows),
            self.exploited(202, "Dec 22, 2026", "Apple", ("iOS and iPadOS",)),
            self.exploited(99, "Dec 23, 2026", "Google", ("Chrome",)),
            self.exploited(1000, "Dec 23, 2026", "Broadcom", ("VMware ESXi", "VMware ESXi 8.0")),
            self.exploited(204, "Nov 1, 2026", "Crocoblock", ("JetFormBuilder",), "Patchstack"),
            self.exploited(205, "Oct 1, 2026", "Google", ("Pixel",)),  # ni Chrome ni Android
            self.exploited(206, "Sep 1, 2026", "SAP_SE", ("SAP NetWeaver",)), self.exploited(207, "Sep 1, 2026", "sapientorius"),
            self.exploited(208, "Aug 1, 2026", "Linux", ("Linux", "Linux")), self.exploited(209, "Jul 1, 2026", "Cisco", ("Cisco A", "Cisco B"))]
        new, asked = self.flaws(known, {})
        self.assertEqual((new["jour"], new["total"], new["avant"], new["exploitees"]), ("2026-12-30", 36500, 36500, 120))
        self.assertEqual([(x["fromDate"], x["toDate"]) for x in asked[:2]], [("2025-12-31", "2026-12-30"), ("2024-12-31", "2025-12-30")])
        self.assertEqual((len(new["mois"]), new["mois"]["2022-01"], new["mois"]["2024-02"], new["mois"]["2026-12"]), (60, 3100, 2900, 3100))
        self.assertEqual({k: x["exploitees"] for k, x in new["logiciels"].items() if x["exploitees"]},
                         dict(microsoft=1, apple=1, chrome=1, vmware=1, wordpress=1, sap=1, linux=1, cisco=1))
        # De la plus récente à la plus ancienne, puis par numéro : 1000 passe avant 99.
        self.assertEqual([(x["cve"], x["logiciel"], x["produit"], x["jour"]) for x in new["recentes"]], [
            ("CVE-2026-1000", "vmware", "ESXi", "2026-12-23"), ("CVE-2026-99", "chrome", "", "2026-12-23"),
            ("CVE-2026-202", "apple", "iOS and iPadOS", "2026-12-22"), ("CVE-2026-204", "wordpress", "JetFormBuilder", "2026-11-01"),
            ("CVE-2026-206", "sap", "NetWeaver", "2026-09-01"), ("CVE-2026-208", "linux", "", "2026-08-01"),
            ("CVE-2026-209", "cisco", "", "2026-07-01"), ("CVE-2026-201", "microsoft", "Windows", "2025-12-31")])
        # Le lendemain, seuls les trois derniers mois sont redemandés. Après une longue panne, le mois resté incomplet l'est aussi.
        for day, first in [("2026-12-29", "2026-10"), ("2026-05-15", "2026-03")]:
            old = new | dict(jour=day, mois={k: 3000 for k in new["mois"]})
            again, asked = self.flaws(known, old)
            months = {x["fromDate"][:7] for x in asked if x.get("fromDate", "").endswith("-01")}
            self.assertEqual(months, {k for k in new["mois"] if k >= first})
            self.assertEqual((again["mois"]["2026-02"], again["mois"][first]), (3000, 3100))
        # Une base qui ne répond plus à la question posée ne remplace pas les derniers nombres.
        for count in [lambda days, narrow: 0 if narrow else days * 100, lambda days, narrow: days * 100, lambda days, narrow: 500_000]:
            with self.assertRaises(ValueError):
                self.flaws(known, old, count)
        with self.assertRaises(ValueError):
            self.flaws([known[0]] * 150, old)

    def test_flaws_waits_after_a_refusal(self):
        known = [self.exploited(n, "Dec 1, 2026", "Linux") for n in range(300, 400)]
        old, _ = self.flaws(known, {})
        expected, asked = self.flaws(known, old)
        clock = [0]
        def sleep(seconds):
            clock[0] += seconds

        with (patch.multiple(collect, PAUSE=10, REFUSED=120), patch.object(collect.time, "sleep", sleep),
              patch.object(collect.time, "monotonic", lambda: clock[0])):
            # Deux refus de suite : la même requête est renvoyée, et le relevé est complet.
            new, sent = self.flaws(known, old, refused={5: 429, 6: 403})
            self.assertEqual((new, sent), (expected, asked[:4] + [asked[4]] * 3 + asked[5:]))
            self.assertEqual(clock[0], 10 * len(sent) + 2 * 120)
            # Des refus sans fin arrêtent le relevé après un quart d'heure, une autre erreur tout de suite.
            clock[0] = 0
            with self.assertRaisesRegex(TimeoutError, "refus 429 à la requête 11"):
                self.flaws(known, old, refused=dict.fromkeys(range(5, 100), 429))
            self.assertEqual(clock[0], 950)
            with self.assertRaises(HTTPError) as error:
                self.flaws(known, old, refused={3: 500})
            error.exception.close()
            self.assertEqual(clock[0], 950 + 3 * 10)

    def test_flaws_snapshot_survives_a_failure(self):
        with TemporaryDirectory() as tmp, patch.object(collect, "ROOT", Path(tmp)), patch.object(collect, "FEEDS", {}), patch.object(collect, "fetch", side_effect=OSError("hors ligne")):
            collect.run()
            self.assertEqual(collect.load("status.json", {})["failles.json"], "hors ligne")
            self.assertFalse((Path(tmp) / "failles.json").exists())
            # Un relevé de moins d'un jour n'est pas refait, un plus ancien l'est, et reste en place si la base ne répond pas.
            snapshot = json.loads(Path("data/failles.json").read_text())
            collect.save("failles.json", snapshot)
            collect.run()
            self.assertEqual(collect.load("status.json", {})["failles.json"], "cache")
            collect.os.utime(Path(tmp) / "failles.json", (1, 1))
            with patch.object(collect, "flaws", return_value=snapshot | dict(jour="2099-01-01")):
                collect.run()
            self.assertEqual((collect.load("status.json", {})["failles.json"], collect.load("failles.json", {})["jour"]), ("à jour", "2099-01-01"))
            collect.os.utime(Path(tmp) / "failles.json", (1, 1))
            collect.run()
            self.assertEqual((collect.load("status.json", {})["failles.json"], collect.load("failles.json", {})["jour"]), ("hors ligne", "2099-01-01"))

    def test_cnil_breakdowns(self):
        head = "Date de réception;Secteur;Natures;Nombre de personnes;Typologies;Données sensibles;Origines;Causes;Information"
        rows = [
            "2026-01;Activités financières et d''assurance;x;Plus de 5000 personnes;Etat civil (ex : nom, sexe),NIR (Numéro d'Inscription au Répertoire);Oui;Piratage, logiciel malveillant (par exemple rançongiciel) et/ou hameçonnage,Autre;Acte externe malveillant;x",
            "2026-02;Administration publique;x;Entre 0 et 5 personnes;;;Autre;Acte interne accidentel;x",
        ]
        counts, stats = collect.parse_cnil("\n".join(["note", head] + rows))
        self.assertEqual(counts, {"2026-01": 1, "2026-02": 1})
        year = stats["2026"]
        self.assertEqual((year["n"], year["malveillant"], year["sensibles"]), (2, 1, 1))
        self.assertEqual(year["origines"], [["Autre", 2], ["Piratage, logiciel malveillant ou hameçonnage", 1]])
        self.assertEqual(dict(year["donnees"]), {"État civil": 1, "Numéro de sécurité sociale": 1})
        self.assertIn(["Activités financières et d’assurance", 1], year["secteurs"])
        self.assertEqual(year["personnes"][-1], ["Plus de 5\u00a0000 personnes", 1])
        with self.assertRaises(ValueError):
            collect.parse_cnil("note\nDate de réception;Secteur\n2026-01;x")


if __name__=="__main__":
    unittest.main()
