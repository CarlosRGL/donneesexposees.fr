// Pied de page, le même partout, adapté de brechas.es (MIT). Il mène à toutes les rubriques, y compris à
// celles que le menu n'a pas.
import { esc, link } from "../public/shared.js";
import { PATH as REVIEW, YEAR } from "./bilan.js";
import { PATH as CONNECT } from "./connecter.js";
import { PATH as FLAWS } from "./failles.js";

// Le dépôt public. Le menu (public/index.html) porte la même adresse.
export const SOURCE = "https://github.com/CarlosRGL/donneesexposees.fr";

/** Les rubriques du site, chacune avec le nom et l'adresse de ses pages. Le plan du site les reprend. */
export const sections = [
  [
    "Registre",
    [
      ["Fuites", "/#registre"],
      ["Entreprises", "/entreprises/"],
      ["Institutions", "/institutions/"],
      ["Fuites de A à Z", "/fuites/"],
      ["Statistiques", "/statistiques/"],
      ["Sanctions", "/sanctions/"],
      [`Bilan ${YEAR}`, REVIEW],
      ["Failles de sécurité", FLAWS],
    ],
  ],
  [
    "Pour vous",
    [
      ["Guides", "/guides/"],
      ["Mes services", "/#suivi"],
      ["Connecter votre IA", CONNECT],
      ["Flux RSS", "/rss.xml"],
    ],
  ],
  [
    "Projet",
    [
      ["Sources et méthode", "/methode/"],
      ["Espace presse", "/presse/"],
      ["Mentions légales", "/mentions-legales/"],
      ["Plan du site", "/plan-du-site/"],
    ],
  ],
  [
    "Participer",
    [
      ["Signaler une fuite", "/contact/?sujet=fuite"],
      ["Contact", "/contact/"],
      ["Code source", SOURCE],
    ],
  ],
];

export const anchor = ([name, href]) =>
  href.startsWith("/") ? `<a href="${href}">${name}</a>` : link(href, name);
const titled = (id, title, items) =>
  `<p id="pied-${id}">${title}</p><ul aria-labelledby="pied-${id}">${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
/** `editor` : le nom et l'adresse de l'éditeur du site. */
export const footer = (editor) => `<footer>
      <svg class="empreinte filigrane" viewBox="0 0 72 76" aria-hidden="true"><use href="#empreinte" /></svg>
      <div class="wrap">
        <div class="devise"><a class="brand" href="/"><svg class="empreinte" width="30" viewBox="0 0 72 76" aria-hidden="true"><use href="#empreinte" /></svg>Données exposées</a><p>Registre public des fuites de données personnelles en France</p></div>
        <nav aria-label="Pied de page">${sections
          .map(
            ([title, items], i) =>
              `<div>${titled(i, title, items.map(anchor))}</div>`,
          )
          .join("")}</nav>
        <p class="credit">Réalisé par ${link(editor.url, esc(editor.name))}, sans publicité ni cookie.</p>
      </div>
    </footer>`;
