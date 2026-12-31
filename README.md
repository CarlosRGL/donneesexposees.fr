# Données exposées

Le code et les fiches de [donneesexposees.fr](https://donneesexposees.fr), un registre des fuites de données personnelles en France. Chaque fiche donne la date, les données citées, les gestes à faire et les sources.

Le site est réalisé par [Carlos RGL](https://www.carlosrgl.com/fr). L'interface est adaptée de [brechas.es](https://brechas.es/), le registre espagnol de Miguel Ángel Durán (midudev).

## Lancer le site

Il faut Node 24. Le site tourne sans dépendance : `npm ci` installe seulement Playwright et Prettier, pour les tests et la mise en forme.

```sh
npm ci
npm run build
npm run dev    # http://127.0.0.1:4321
```

Pendant que le serveur tourne, `npm test` vérifie les pages, le formulaire et les contrastes dans Google Chrome. La collecte demande Python 3.11 ou plus récent, sans paquet à installer : `python3 scripts/test_collect.py` la teste.

## Ce que contient le dépôt

| Chemin | Rôle |
|---|---|
| `data/approved.json` | Les fiches |
| `data/organismes.json` | Les organismes publics, du CAC 40 ou à plus d'un milliard d'euros de chiffre d'affaires |
| `scripts/build.js` | Génère le site dans `dist/` et refuse une fiche invalide |
| `scripts/server.js` | Sert le site, reçoit le formulaire de contact et lance la collecte |
| `scripts/collect.py` | Relève les flux de presse et les données de la CNIL, de SansTrace et de la base européenne des vulnérabilités |
| `scripts/mcp.js` | Le serveur MCP, à l'adresse `/mcp`, pour interroger le registre depuis un assistant |
| `scripts/pages.js`, `guides.js`, `bilan.js`, `failles.js`, `presse.js`, `connecter.js` | Les textes et les pages |
| `public/` | Le style, les scripts du navigateur, les polices et les images |

Quelques éléments du site n'y sont pas :

- Les logos des organismes, qui appartiennent à leurs titulaires. Sans logo, une fiche affiche l'initiale. `python3 scripts/logo.py <id> <domaine>` en récupère un dans `public/marks/`.
- Les pistes écartées ou en attente de confirmation. Le site ne nomme pas un organisme sur la seule annonce d'un pirate, ce dépôt non plus.
- La configuration du serveur.

## Corriger ou proposer une fiche

Ouvrez un ticket ou une pull request sur `data/approved.json`, avec un lien vers une source publique. Le [formulaire de contact](https://donneesexposees.fr/contact/) convient aussi, surtout pour un droit de réponse.

Un incident entre au registre s'il touche des personnes en France et si l'organisme ou une autorité le confirme. La [méthode](https://donneesexposees.fr/methode/) détaille ces règles. N'envoyez jamais de fichier issu d'une fuite, ni de lien vers un tel fichier ou un forum de revente.

Les fiches sont préparées par un agent d'intelligence artificielle à partir des sources citées, puis validées par l'équipe de Données exposées. Ce travail se fait dans un dépôt privé, recopié ici : une contribution acceptée y est reportée à la main, puis paraît sur le site.

### Format d'une fiche

```json
{
  "id": "exemple-2026",
  "name": "Exemple",
  "title": "120 000 comptes clients exposés, avec des IBAN",
  "date": "2026-12-21",
  "published": "2026-12-22",
  "sector": "E-commerce",
  "tags": ["Identité", "Adresse e-mail", "IBAN"],
  "urls": ["https://exemple.fr/communique"],
  "note": "Selon l'entreprise, **120 000 comptes clients** sont concernés.\n\nLes mots de passe ne seraient pas touchés."
}
```

- `id` : l'organisme et l'année. Il donne l'adresse de la page et ne change plus.
- `title` : 80 caractères au plus, sans le nom de l'organisme.
- `date` : le jour où l'incident a été rendu public, ou `AAAA-MM` si le jour est inconnu. `published` est le jour où la fiche entre au registre.
- `tags` : reprendre les catégories déjà présentes dans le fichier. Le risque affiché en dépend.
- `urls` : en HTTPS, la source la plus directe d'abord.
- `note` : des phrases factuelles, chaque chiffre attribué à sa source. Une ligne vide sépare les paragraphes, `**` met en gras et `- ` ouvre une ligne de liste.

Champs facultatifs :

- `short` : nom court, pour les moteurs de recherche.
- `also` : les clients touchés par la fuite d'un prestataire.
- `provider` : `true` sur la fiche d'un prestataire, son nom sur la fiche d'un client.
- `via` : à la place de `provider`, l'`id` de la fiche du prestataire.
- `start` et `known` : le début de l'intrusion et le jour où l'organisme l'a découverte.
- `entry` : par où le pirate est entré, `faille`, `compte`, `code` ou `tromperie`.
- `recheck` : fiche « À confirmer », avec le jour où sa note sera reprise, même sans fait nouveau.
- `noindex` : `true` si la note répète celle d'une autre fiche.

## Signaler une faille de sécurité

Passez par le [formulaire de contact](https://donneesexposees.fr/contact/), pas par un ticket public.

## Mettre en ligne votre version

Avant d'ouvrir votre site, remplacez l'éditeur (`editor`), les mentions légales et la méthode dans `scripts/pages.js`, puis le nom, le logo et le lien vers le code source (`scripts/pied.js` et `public/index.html`). Les textes actuels nomment Carlos RGL comme responsable du site et des données personnelles.

Le bilan annuel et `data/organismes.json` citent des fiches précises. Si vous les retirez, le build s'arrête et dit lesquelles manquent : corrigez alors `scripts/bilan.js` et ce fichier.

```sh
docker build -t registre .
docker run -p 8080:8080 -v registre:/state -e SITE_URL=https://exemple.fr -e SITE_NAME="Mon registre" registre
```

Placez le conteneur derrière un proxy qui gère HTTPS et ajoute l'adresse du visiteur à la fin de `X-Forwarded-For` : le formulaire et le serveur MCP s'en servent pour limiter les envois.

| Variable | Effet |
|---|---|
| `SITE_URL` | Adresse du site, en `https`. Obligatoire en production |
| `SITE_NAME` | Nom affiché |
| `STATE_DIR` | Dossier des messages reçus et des données collectées |
| `COLLECT=1` | Lance la collecte au démarrage, puis une heure après la fin de chaque passage |
| `INDEXNOW=1` | Signale les pages nouvelles à Bing et aux autres moteurs d'IndexNow |
| `UMAMI_URL`, `UMAMI_WEBSITE_ID` | Mesure d'audience avec Umami |
| `ALERTE_DE`, `ALERTE_MOT_DE_PASSE`, `ALERTE_A` | Copie par e-mail des messages du formulaire. `SMTP_HOST` et `SMTP_PORT` changent le serveur d'envoi |

La collecte remplit une file de pistes, `queue.json`, et ne publie rien. `python3 scripts/collect.py list` l'affiche.

Chaque page interdit au navigateur de charger une ressource d'un autre site (`shield`, dans `scripts/server.js`). Ajoutez-y tout service extérieur que vous utilisez.

## Licences

- Code : [MIT](LICENSE), avec le code repris de brechas.es ([licence d'origine](public/LICENSE-midudev.txt)).
- Fiches : [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr). Citez « Données exposées » avec un lien vers le site ou la fiche.
- Autres données : voir [data/LICENCES.md](data/LICENCES.md).
- Polices : extraits d'Inter et de Source Serif 4, sous [licence OFL](public/OFL.txt).
- Noms et logos des organismes : ils restent à leurs titulaires.
