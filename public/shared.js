import { normalizar } from "./search.js";
export const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const date = (s, month = "short") =>
  new Date(s + "T00:00:00Z".replace("T", s.length === 7 ? "-01T" : "T"))
    .toLocaleDateString("fr-FR", {
      timeZone: "UTC",
      day: s.length > 7 ? "numeric" : undefined,
      month,
      year: "numeric",
    })
    .replace(/^1 /, "1er ");
export const slugify = (s) =>
  normalizar(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
export const slug = (x) => slugify(x.name) + "-" + x.id;
// Minuscule initiale, sauf pour un sigle : « Mot de passe », mais « IBAN ».
export const lower = (s) =>
  s.replace(/^\p{Lu}(?=[\p{Ll}’'])/u, (c) => c.toLowerCase());
export const risk = (x) => {
  let s = normalizar(x.tags.join(" "));
  return /sante|medical|patient|carte de paiement|handicap|jeton|cle d|judiciaire/.test(
    s,
  )
    ? 3
    : /iban|rib|mot de passe|securite sociale|identite.{0,3}piece|piece d|bancaire|mineur|fiscal|credit|sepa/.test(
          s,
        )
      ? 2
      : /non precise/.test(s)
        ? 0
        : 1;
};
export const levels = ["Indéterminé", "Modéré", "Élevé", "Très élevé"];
export const badge = (x) =>
  '<span class="risk r' + risk(x) + '">' + levels[risk(x)] + "</span>";
export function group(items, key) {
  const groups = Object.create(null);
  for (const item of items) (groups[key(item)] ??= []).push(item);
  return groups;
}
// Le logo de l'organisme, ou son initiale à défaut.
export const mark = (x) =>
  x.logo
    ? `<img src="/marks/${x.id}.png" width="34" height="34" loading="lazy" alt="">`
    : `<i style="--h:${(x.name.charCodeAt(0) * 31) % 360}">${esc(x.name.slice(0, 1).toUpperCase())}</i>`;
/** Ce que l'on sait de l'organisme : pictogramme, nom court et détail. Vient de data/organismes.json. */
export const labels = (x) =>
  [
    x.cac40 && [
      "cac40",
      x.cac40 === x.name ? "CAC 40" : x.cac40 + " · CAC 40",
      x.cac40 === x.name
        ? "Entreprise du CAC 40"
        : `Groupe ${x.cac40}, coté au CAC 40`,
    ],
    x.public && [
      "public",
      ...(x.public === "entreprise"
        ? [
            "Entreprise publique",
            "Entreprise publique : plus de la moitié de son capital est public",
          ]
        : [
            "Organisme public",
            "Organisme public : une administration, une collectivité ou un établissement qui en dépend",
          ]),
    ],
    x.milliard && [
      "milliard",
      "Plus d’un milliard d’euros",
      "Plus d’un milliard d’euros de chiffre d’affaires par an",
    ],
  ].filter(Boolean);
export const pictogram = (name) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
// Une fiche « À confirmer » : l'attaque est établie, pas le vol de données. Son champ `recheck` donne le
// jour de la prochaine vérification, pour la veille : il ne s'affiche pas. Elle ne compte dans aucun chiffre du registre.
export const confirmed = (x) => !x.recheck;
/** Nombre de fiches confirmées, ou d'organismes qui en ont une. */
export const count = (list) =>
  list.filter((x) => (x.items || [x]).some(confirmed)).length;
export const doubt = `<span class="confirmer">${pictogram("confirmer")}À confirmer</span>`;
export const DOUBT = "Vol de données non confirmé";
const icons = (x) =>
  labels(x)
    .map(
      ([name, , detail]) =>
        `<span class="icone" role="img" aria-label="${esc(detail)}" data-detail="${esc(detail)}">${pictogram(name)}</span>`,
    )
    .join("");
// Une fuite est nouvelle si elle a été rendue publique hier ou aujourd'hui, à l'heure de Paris.
const recent = [0, 1].map((ago) =>
  new Date(Date.now() - ago * 864e5).toLocaleDateString("sv-SE", {
    timeZone: "Europe/Paris",
  }),
);
/** Nom de l'organisme, avec ses pictogrammes et les étiquettes « À confirmer » et « Nouvelle ». */
const named = (x, { logo = x, known = icons(x), unsure, isNew }) =>
  `<strong>${mark(logo)}<span class="nom">${esc(x.name)}${known && ` <span class="icones">${known}</span>`}${unsure ? " " + doubt : ""}${isNew ? ' <span class="nouvelle">Nouvelle</span>' : ""}</span></strong>`;
// Sur un écran tactile, rien n'affiche le détail d'un pictogramme : cette légende l'explique.
const legend = `<ul class="legende-liste">${[
  ["cac40", "Groupe du CAC 40"],
  ["public", "Public"],
  ["milliard", "Plus d’un milliard d’euros par an"],
]
  .map(([name, text]) => `<li>${pictogram(name)}${text}</li>`)
  .join("")}</ul>`;
// Colonnes des listes, adaptées de brechas.es (MIT). Celles qui trient ont une clé, une comparaison
// croissante et le texte de leurs deux sens. `desc` : le premier clic trie du plus grand au plus petit.
const byDate = (name) => ({
    key: "date",
    name,
    desc: true,
    compare: (a, b) => a.date.localeCompare(b.date),
    ways: [
      "de la plus ancienne à la plus récente",
      "de la plus récente à la plus ancienne",
    ],
  }),
  byName = {
    key: "nom",
    name: "Organisme",
    compare: (a, b) => a.name.localeCompare(b.name, "fr"),
    ways: ["de A à Z", "de Z à A"],
  },
  bySize = (key, name, value) => ({
    key,
    name,
    desc: true,
    compare: (a, b) => value(a) - value(b),
    ways: ["du plus faible au plus élevé", "du plus élevé au plus faible"],
  });
export const columns = {
  fuites: [
    byDate("Date"),
    byName,
    { name: "Ce qui s’est passé" },
    {
      ...bySize("risque", 'Risque<span class="wide"> estimé</span>', risk),
      extra:
        '<a class="q" href="/methode/#risque" aria-label="Comment le risque est estimé">?</a>',
    },
  ],
  organismes: [
    byName,
    bySize("nombre", "Fuites", (x) => count(x.items)),
    byDate("Dernière"),
  ],
  sanctions: [
    byDate("Date"),
    byName,
    bySize("montant", "Montant", (x) => x.amount ?? -1),
  ],
};
// À égalité, la plus récente d'abord.
export function sorted(list, cols, { key, desc }) {
  const { compare } = cols.find((c) => c.key === key);
  return [...list].sort(
    (a, b) =>
      (desc ? compare(b, a) : compare(a, b)) || b.date.localeCompare(a.date),
  );
}
/** Titres d'une liste. `live` : des boutons, écoutés par app.js. Sinon, du texte de la même taille. */
export const head = (cols, sort = { key: "date", desc: true }, live) =>
  cols
    .map(({ key, name, desc, ways, extra = "" }) => {
      if (!key) return `<span>${name}</span>`;
      const on = key === sort.key,
        look = `class="tri${on ? " actif" : ""}${on && !sort.desc ? " monte" : ""}"`,
        label = `${name.replace(/<.*?>/g, "")}, ${on ? "" : "trier "}${ways[+!!(on ? sort.desc : desc)]}`;
      return `<span>${
        live
          ? `<button type="button" ${look} data-tri="${key}" aria-pressed="${on}" aria-label="${label}">${name}</button>`
          : `<span ${look}>${name}</span>`
      }${extra}</span>`;
    })
    .join("");
export const fineTable = (list, sort, live) =>
  `<div class="table fine"><div class="row head">${head(columns.sanctions, sort, live)}</div>${list
    .map(
      (x) =>
        `<a class="row externe" rel="noreferrer" href="${esc(x.url)}"><time>${date(x.date)}</time><strong>${esc(x.name)}</strong><span>${x.amount == null ? "Non renseigné" : x.amount.toLocaleString("fr-FR") + " €"}</span></a>`,
    )
    .join("")}</div>`;
// Les données les plus sensibles d'abord : ce sont elles qui expliquent le niveau de risque.
export const bySensitivity = (tags) =>
  [...tags].sort((a, b) => risk({ tags: [b] }) - risk({ tags: [a] }));
export const sensitive = (tag) => risk({ tags: [tag] }) > 1;
/** Une fuite. `live` : dans le navigateur, qui seul connaît la date du jour. */
export function row(x, live) {
  const tags = bySensitivity(x.tags),
    cited = tags.slice(0, 3).map((t, i) => {
      const text = esc(i ? lower(t) : t);
      return sensitive(t) ? `<span class="sensible">${text}</span>` : text;
    });
  return `<a class="row fuite" href="/fuites/${slug(x)}/"><time>${date(x.date)}</time>${named(x, { unsure: x.recheck, isNew: live && recent.includes(x.date) })}${x.title ? `<span class="titre">${esc(x.title)}</span>` : ""}<span class="tags">${x.recheck ? DOUBT : cited.join(", ")}${tags.length > 3 ? ` <small>+${tags.length - 3}</small>` : ""}</span>${badge(x)}</a>`;
}
export const table = (list, sort, live) =>
  `${legend}<div class="table"><div class="row fuite head">${head(columns.fuites, sort, live)}</div>${list.map((x) => row(x, live)).join("")}</div>`;
const institution = ({ items: [x] }) => x.public === "organisme";
/** Des organismes. Une seule fiche : la ligne y mène. Plusieurs : elle s'ouvre sur elles. */
export function orgTable(list, sort, live) {
  // Dans la liste des institutions, dire de chacune qu'elle est publique n'apprendrait rien.
  const known = !list.every(institution),
    line = ({ items, date: last }) => {
      const [x, ...others] = items,
        n = count(items),
        said = n
          ? ` fuite${n > 1 ? "s" : ""}${others.length ? ", la dernière" : ""} le`
          : " fuite confirmée, attaque du",
        cells = `${named(x, {
          logo: items.find((y) => y.logo),
          known: known ? icons(x) : "",
          unsure: !n,
        })}<span>${n}<span class="sr">${said}</span></span><time>${date(last)}</time>`;
      return others.length
        ? `<details class="org"><summary class="row">${cells}</summary>${items.map((y) => row(y, live)).join("")}</details>`
        : `<a class="row" href="/fuites/${slug(x)}/">${cells}</a>`;
    };
  return `${known ? legend : ""}<div class="table orgs"><div class="row head">${head(columns.organismes, sort, live)}</div>${list.map(line).join("")}</div>`;
}
/** Les trois listes du registre : les fiches, puis les organismes avec les leurs, la plus récente en premier. */
export function split(rows) {
  const orgs = Object.entries(group(rows, (x) => x.name)).map(
    ([name, items]) => ({ name, items, date: items[0].date }),
  );
  return {
    registre: rows,
    entreprises: orgs.filter((org) => !institution(org)),
    institutions: orgs.filter(institution),
  };
}
const pages = {
  registre: ["Fuites", "/", "liste"],
  entreprises: ["Entreprises", "/entreprises/"],
  institutions: ["Institutions", "/institutions/"],
};
/** Un onglet par liste, avec son nombre de lignes, sauf si elles sont toutes à confirmer. `query` : la
    recherche en cours, qui passe d'une liste à l'autre dans l'ancre de l'adresse. Le navigateur n'envoie
    jamais cette partie au serveur. */
export const tabs = (lists, current, query) =>
  `<nav class="tabs" aria-label="Listes">${Object.entries(pages)
    .map(([id, [name, path, anchor]]) => {
      const hash = query || anchor,
        n = count(lists[id]);
      return `<a ${id === current ? 'aria-current="page"' : `href="${path}${hash ? "#" + esc(hash) : ""}"`}>${name}${n || !lists[id].length ? ` <small>${n}</small>` : ""}</a>`;
    })
    .join("")}</nav>`;
