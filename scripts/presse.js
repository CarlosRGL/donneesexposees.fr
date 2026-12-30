// La page /presse/ et le tableau à télécharger. Tous les nombres viennent des fiches et de la CNIL :
// ne pas en écrire à la main. Les deux captures ne se mettent pas à jour seules (voir README).
import { fmt } from "../public/editorial.js";
import {
  confirmed,
  date,
  esc,
  levels,
  link,
  risk,
  slug,
} from "../public/shared.js";
import {
  closing,
  millions,
  outsourcing,
  PATH as REVIEW,
  YEAR,
  yearly,
} from "./bilan.js";
import { editor } from "./pages.js";

export const CSV = "/data/donnees-exposees.csv";
const LICENCE = "https://creativecommons.org/licenses/by/4.0/deed.fr";
const SHOTS = "2026-12-30";

// Point-virgule et marque UTF-8 : Excel en français sépare les colonnes et garde les accents.
// L'apostrophe empêche un tableur de lire une cellule comme une formule.
const cell = (value) =>
  `"${String(value)
    .replace(/^[=+\-@\t\r]/, "'$&")
    .replaceAll('"', '""')}"`;
const listed = (all) => all.filter((x) => x.published && confirmed(x));
/** Toutes les fiches publiées et confirmées, de la plus récente à la plus ancienne. */
export function csv(all, base) {
  const address = (x) => `${base}/fuites/${slug(x)}/`,
    // Le prestataire figure aussi sur sa propre ligne : un tri sur son nom réunit ses clients et lui.
    provider = (x) =>
      x.via ? find(x.via).name : x.provider === true ? x.name : x.provider,
    find = (id) => all.find((x) => x.id === id);
  const lines = [
    [
      "Organisme",
      "Fuite",
      "Date",
      "Secteur",
      "Données citées",
      "Risque estimé",
      "Prestataire",
      "Fiche du prestataire",
      "Autres organismes touchés",
      "Sources",
      "Fiche",
    ],
    ...listed(all).map((x) => [
      x.name,
      x.title,
      x.date,
      x.sector,
      x.tags.join(", "),
      levels[risk(x)],
      provider(x) || "",
      x.via ? address(find(x.via)) : "",
      (x.also || []).join(", "),
      x.urls.join(" "),
      address(x),
    ]),
  ];
  return (
    "\ufeff" + lines.map((line) => line.map(cell).join(";") + "\r\n").join("")
  );
}

/** `national` : notifications reçues par la CNIL, par mois. `size` : octets du tableau. */
export function press(all, national, size) {
  const rows = yearly(all),
    closed = closing(rows),
    { leaks, outsourced } = outsourcing(rows),
    serious = rows.filter((x) => risk(x) > 1).length,
    relay = (url) => new URL(url).hostname === "bonjourlafuite.eu.org",
    months = Object.keys(national)
      .filter((k) => k.startsWith(YEAR))
      .sort(),
    sum = (year) =>
      fmt(months.reduce((s, k) => s + (national[year + k.slice(4)] || 0), 0)),
    until = date(months.at(-1), "long"),
    shot = (file, alt, text, name) =>
      `<div><figure role="figure" aria-label="${text}"><img src="/presse/${file}.png" width="2880" height="1800" loading="lazy" alt="${alt}"><figcaption>${text}</figcaption></figure><p class="aide"><a href="/presse/${file}.png" download="donnees-exposees-${file}.png">Télécharger l’image de ${name}</a></p></div>`,
    figures = [
      [
        `${fmt(leaks)} fuites`,
        `dans le registre pour ${YEAR}, décrites par ${fmt(rows.length)} fiches : un organisme et son prestataire ont parfois chacun la leur. La sélection n’est pas exhaustive : ce nombre ne donne pas le total des fuites en France.`,
      ],
      [
        `${Object.keys(millions).length} fuites`,
        `d’un million ou plus de personnes, de comptes ou de fiches, d’après l’organisme touché ou l’administration responsable. Le registre n’additionne pas ces volumes, car une même personne peut figurer dans plusieurs fuites.`,
      ],
      [
        `${fmt(outsourced)} fuites`,
        `passées par un prestataire, d’après une source. Ce compte est approximatif, car des organismes ne parlent pas de leur prestataire. <a href="${REVIEW}#lire">Comment ces fuites sont comptées</a>`,
      ],
      [
        `${fmt(serious)} fiches`,
        `où figure au moins une donnée à risque élevé ou très élevé : mot de passe, IBAN, pièce d’identité ou donnée de santé, par exemple. <a href="/methode/#risque">Comment le risque est estimé</a>`,
      ],
      [
        `${sum(YEAR)} notifications`,
        `reçues par la CNIL de janvier à ${until}, contre ${sum(YEAR - 1)} sur les mêmes mois de ${YEAR - 1}. Un même incident peut en produire plusieurs. <a href="/statistiques/">Les statistiques de la CNIL</a>`,
      ],
    ];
  return {
    title: "Espace presse",
    description: `Présentation du site, chiffres de ${YEAR}, méthode, images et tableau des fuites de données à télécharger, pour les journalistes.`,
    content:
      `<article><h1>Espace presse</h1><p>Pour les journalistes qui veulent citer le registre ou en parler. Vous pouvez reprendre les textes, les images et le tableau de cette page en citant Données exposées.</p>
<h2>Le site en trois phrases</h2><blockquote><p>Données exposées est un registre gratuit des fuites de données personnelles confirmées en France. Chaque fiche donne la date, les données citées, les gestes à faire et les liens vers les sources. ${esc(editor.name)}, développeur, l’a mis en ligne en décembre 2026 et le tient à titre personnel, sans publicité.</p></blockquote>
<h2>Les chiffres de ${YEAR}</h2><p>Registre arrêté au ${closed}. Les listes et les graphiques sont dans <a href="${REVIEW}">le bilan ${YEAR}</a>.</p><dl class="gestes">${figures.map(([n, text]) => `<div><dt>${n}</dt><dd>${text}</dd></div>`).join("")}</dl><p>Le registre ne permet pas de comparer deux mois ou deux années, car la collecte a commencé en décembre 2026 et couvre moins bien les fuites plus anciennes.</p>
<h2>La méthode</h2><p>Une fuite entre au registre si un organisme touché ou une autorité la confirme. Une revendication de pirates ne suffit pas. Aucun fichier volé n’est ouvert ni téléchargé.</p><p>Quand une attaque est établie mais pas le vol de données, la fiche porte l’étiquette « À confirmer ». Elle ne compte dans aucun chiffre de cette page et ne figure pas dans le tableau. <a href="/methode/#a-confirmer">Quand cette étiquette est utilisée</a></p><p>Un agent d’intelligence artificielle prépare les fiches à partir des sources citées. ${esc(editor.name)} les valide avant leur publication.</p><p>La première source est ${link("https://bonjourlafuite.eu.org/", "Bonjour la fuite")}, qui publie les messages envoyés par les organismes aux personnes touchées. Sur les ${fmt(rows.length)} fiches de ${YEAR}, ${fmt(rows.filter((x) => x.urls.some(relay)).length)} la citent et ${fmt(rows.filter((x) => x.urls.every(relay)).length)} n’ont pas d’autre source. <a href="/methode/">Toute la méthode</a></p>
<h2>Le tableau des fuites</h2><p>Les ${fmt(listed(all).length)} fiches confirmées du registre, toutes années confondues, avec leur date, leur secteur, les données citées, le risque estimé, le prestataire et les adresses des sources. La date est en général celle où la fuite a été rendue publique. Le fichier s’ouvre dans un tableur et suit les mises à jour du site.</p><p>La colonne « Prestataire » est vide si aucune source ne parle d’un prestataire. Elle indique « inconnu » si son nom n’est pas confirmé. Une adresse dans « Fiche du prestataire » signale deux fiches pour une même fuite : n’en comptez qu’une.</p><p>Le tableau est sous licence ${link(LICENCE, "CC BY 4.0")}. Vous pouvez le copier, le modifier et le publier, même à des fins commerciales, si vous citez « Données exposées » avec un lien vers le site, donnez le lien de la licence et signalez vos modifications.</p><p><a class="bouton" href="${CSV}" download>Télécharger le tableau (CSV, ${fmt(Math.ceil(size / 1024))} Ko)</a></p>
<h2>Les images</h2><div class="captures">${shot("accueil", "Page d’accueil de Données exposées, avec la recherche et les fuites les plus graves des 30 derniers jours", "La page d’accueil.", "la page d’accueil")}${shot("fiche", "Fiche de la fuite chez France Titres (ANTS), avec ce qui s’est passé et les données citées", "La fiche de la fuite chez France Titres (ANTS).", "la fiche")}</div><p>Captures du ${date(SHOTS, "long")}. Les logos des organismes appartiennent à leurs titulaires.</p><p>Logo du site : <a href="/presse/logo.png" download="donnees-exposees-logo.png">PNG</a>, <a href="/logo.svg" download="donnees-exposees-logo.svg">SVG</a></p>
<h2>Citation et contact</h2><p>Pour citer le registre : « Données exposées, registre arrêté au ${closed} », avec un lien vers la page citée.</p><p>Pour une question, un entretien ou une erreur, écrivez à ${esc(editor.name)} par le <a href="/contact/">formulaire de contact</a>.</p></article>`
        .replace(/ (?=[?!»]|[:;] )/g, "\u00a0")
        .replaceAll("« ", "«\u00a0"),
  };
}
