import { cover, context } from "../public/editorial.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import {
  esc,
  date,
  slug,
  lower,
  split,
  table,
  bySensitivity,
  confirmed,
  DOUBT,
} from "../public/shared.js";
import { detail } from "../public/fiche.js";
import {
  themes,
  browse,
  listing,
  organisms,
  index,
  theme,
  statistics,
  sanctions,
  method,
  legal,
  plan,
  contact,
  received,
  offline,
  editor,
  team,
} from "./pages.js";
import { review, traced, PATH as REVIEW, YEAR } from "./bilan.js";
import { flaws, PATH as FLAWS } from "./failles.js";
import { press, csv, CSV } from "./presse.js";
import { connect, PATH as CONNECT } from "./connecter.js";
import { PATH as MCP } from "./mcp.js";
import { footer } from "./pied.js";
import { KEY } from "./indexnow.js";
import { guides, guidesIndex, guidePage, matching, CHECKED } from "./guides.js";
const read = (f) => fs.readFileSync(f, "utf8");
const prod = process.env.NODE_ENV === "production";
if (prod && !process.env.SITE_URL?.startsWith("https://"))
  throw Error("SITE_URL HTTPS obligatoire");
const approved = JSON.parse(read("data/approved.json"));
// Ce que l'on sait des organismes, par nom de fiche : voir labels(), dans shared.js.
const known = JSON.parse(read("data/organismes.json"));
const about = ({ name }) => ({
  ...(known.cac40[name] && { cac40: known.cac40[name] }),
  ...(known.organismes_publics.includes(name) && { public: "organisme" }),
  ...(known.entreprises_publiques.includes(name) && { public: "entreprise" }),
  ...(known.milliard.includes(name) && { milliard: true }),
});
const rows = [
  ...approved,
  // L'échantillon de travail de l'IDDN n'est ni en production, ni dans le dépôt public.
  ...(prod || !fs.existsSync("data/incidents.json")
    ? []
    : JSON.parse(read("data/incidents.json")).filter(
        (x) => !approved.some((y) => y.id === x.id),
      )),
]
  .map((x) => ({
    ...x,
    ...about(x),
    logo: fs.existsSync("public/marks/" + x.id + ".png"),
  }))
  .sort((a, b) => b.date.localeCompare(a.date));
if (
  new Set(rows.map(slug)).size !== rows.length ||
  rows.some((x) => !x.urls.length || !/^[a-z0-9-]+$/.test(x.id))
)
  throw Error("Fiche invalide ou dupliquée");
// `via` mène à la fiche d'un prestataire : ni absente, ni celle d'un autre client, ni la fiche elle-même.
const loose = rows.filter(({ via, provider }) =>
  via === undefined
    ? ![undefined, true].includes(provider) && !provider?.trim?.()
    : provider !== undefined ||
      rows.find((x) => x.id === via)?.provider !== true,
);
if (loose.length)
  throw Error(
    "Champ via ou provider invalide : " + loose.map((x) => x.id).join(", "),
  );
// `recheck`, le jour où reprendre la note, marque une fiche à confirmer : aucune donnée n'est établie.
const unsure = rows.filter(
  ({ recheck, published, tags }) =>
    recheck !== undefined &&
    (!/^20\d\d-\d\d-\d\d$/.test(recheck) ||
      Number.isNaN(Date.parse(recheck)) ||
      !(recheck > published) ||
      tags.join() !== "Données non précisées"),
);
if (unsure.length)
  throw Error("Champ recheck invalide : " + unsure.map((x) => x.id).join(", "));
// `start`, `known` et `entry` servent au bilan : dates de l'intrusion et de sa détection, porte d'entrée.
const untraced = rows.filter((x) => !traced(x));
if (untraced.length)
  throw Error(
    "Champ start, known ou entry invalide : " +
      untraced.map((x) => x.id).join(", "),
  );
// Mise en forme des notes : une ligne vide entre deux paragraphes, « - » en tête de chaque ligne de liste,
// et des ** par paires, dans un même paragraphe ou une même ligne.
const misshapen = rows.filter(({ note = "" }) =>
  note
    .split(/\n\n|\n- /)
    .some(
      (part) =>
        (note && !part.trim()) ||
        part !== part.trim() ||
        part.includes("\n") ||
        !/^(?:[^*]|\*\*[^\s*](?:[^*]*[^\s*])?\*\*)*$/.test(part),
    ),
);
if (misshapen.length)
  throw Error(
    "Note mal mise en forme : " + misshapen.map((x) => x.id).join(", "),
  );
for (const { id, note = "" } of rows)
  if (note.length > 300 && !note.includes("\n"))
    console.warn(`${id} : note d’un seul bloc, la couper en paragraphes`);
const names = new Set(rows.map((x) => x.name)),
  orphans = Object.values(known)
    .flatMap((list) => (Array.isArray(list) ? list : Object.keys(list)))
    .filter((name) => !names.has(name));
if (orphans.length)
  throw Error("organismes.json, noms sans fiche : " + orphans.join(", "));
const base = new URL(process.env.SITE_URL || "http://127.0.0.1:4321").origin;
const brand = process.env.SITE_NAME || "Données exposées";
fs.cpSync("public", "dist", { recursive: true });
fs.rmSync("dist/fuites", { recursive: true, force: true });
// L'adresse d'un script ou d'un style contient l'empreinte de son contenu : /app.js?v=Xk3f9aQ2bL. Elle
// change avec lui, donc server.js laisse le navigateur le garder un an. Les imports suivent la même règle.
const assets = new Map();
function asset(name) {
  if (!assets.has(name)) {
    const text = read("public/" + name).replace(
      /^(import |\} from |import .* from )"\.\/([\w-]+\.js)"/gm,
      (_, start, file) => `${start}"${asset(file)}"`,
    );
    fs.writeFileSync("dist/" + name, text);
    const hash = createHash("sha1").update(text).digest("base64url");
    assets.set(name, `/${name}?v=${hash.slice(0, 10)}`);
  }
  return assets.get(name);
}
// Jour de mise en ligne le plus récent parmi des fiches, ou une date donnée si elle est plus récente.
const latest = (list, since = "") =>
  list.reduce((max, x) => (x.published > max ? x.published : max), since) ||
  undefined;
const template = read("public/index.html")
  .replace(
    /(href|src)="\/([\w-]+\.(?:css|js))"/g,
    (_, name, file) => `${name}="${asset(file)}"`,
  )
  .replace("<!--pied-->", () => footer(editor))
  .replace(
    '<html lang="fr">',
    '<html lang="fr" data-brand="' + esc(brand) + '">',
  )
  .replaceAll("Données exposées", () => esc(brand))
  .replace(
    "<!--maj-->",
    `Dernière fiche ajoutée le ${date(latest(rows), "long")}.`,
  );
// Rubrique du menu d'une page : la page elle-même, ou celle dont elle dépend. Une fiche ou une liste
// par secteur dépend du registre.
const menu = [
  ...template.split("</header>")[0].matchAll(/<li>\s*<a href="([^"]+)"/g),
].map(([, href]) => href);
function located(path) {
  const own = path === "/" ? "/#registre" : path,
    section = menu.includes(own)
      ? own
      : path.startsWith("/fuites/")
        ? "/#registre"
        : menu.find((href) => path.startsWith(href));
  return section
    ? template.replace(
        `<a href="${section}"`,
        `<a href="${section}" aria-current="${section === own ? "page" : "true"}"`,
      )
    : template;
}
// Au-delà, Google coupe la description.
const MAX_SUMMARY = 158;
const clip = (text, max = MAX_SUMMARY) =>
  text.length <= max
    ? text
    : text.slice(0, max).replace(/[\s,;:.]+\S*$/, "") + "…";
// Au-delà, Google risque de couper le titre dans ses résultats.
const MAX_TITLE = 65;
// Écrit une page avec ses métadonnées. `crumbs` : le fil d'Ariane, de l'accueil à la page.
// Adresse → nom, description et date de dernière modification (vide si inconnue), pour le plan du site et llms.txt.
const paths = new Map();
const person = { "@type": "Person", ...editor },
  site = {
    "@type": "WebSite",
    "@id": base + "/#site",
    name: brand,
    url: base + "/",
    inLanguage: "fr",
  };
function page(
  path,
  {
    title,
    name = title,
    crumb = name,
    description,
    type = "website",
    published, // jour de mise en ligne d'une fiche, pas celui de l'incident
    crumbs,
    content,
    image = "/partage.png",
    imageAlt = `${brand}, registre public des fuites de données personnelles en France`,
    listed = true, // sinon, absente du plan du site et des moteurs
    modified = published, // lastmod du plan du site ; à omettre si la date est inconnue
    facts, // propriétés schema.org ajoutées à l’article : sujet, sources
    look, // classe de la page, avec son style et son script : /bilan.css, /bilan.js
  },
) {
  if (paths.has(path)) throw Error("Adresse en double : " + path);
  const url = base + path,
    summary = clip(description),
    text = esc(summary),
    trail = crumbs
      ? {
          "@type": "BreadcrumbList",
          itemListElement: [["Registre", "/"], ...crumbs, [crumb, path]].map(
            ([label, to], i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: label,
              item: base + to,
            }),
          ),
        }
      : { ...site, description: summary, publisher: person },
    data =
      type === "article"
        ? {
            "@graph": [
              trail,
              {
                "@type": "Article",
                headline: name,
                description: summary,
                url,
                mainEntityOfPage: url,
                image: base + image,
                inLanguage: "fr",
                isPartOf: site,
                ...facts,
                ...(published && { datePublished: published }),
                author: person,
                publisher: person,
              },
            ],
          }
        : trail,
    head = `<title>${esc(title)}</title>
    <meta name="description" content="${text}" />
    ${listed ? `<link rel="canonical" href="${url}" />\n    <meta name="robots" content="max-image-preview:large" />` : '<meta name="robots" content="noindex" />'}
    <link rel="alternate" type="application/rss+xml" title="${esc(brand)}" href="/rss.xml" />
    <meta property="og:type" content="${type}" />
    <meta property="og:site_name" content="${esc(brand)}" />
    <meta property="og:locale" content="fr_FR" />
    <meta property="og:title" content="${esc(name)}" />
    <meta property="og:description" content="${text}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${base}${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${esc(imageAlt)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...data }).replaceAll("<", "\\u003c")}</script>`;
  if (listed) paths.set(path, { name, summary, modified });
  fs.mkdirSync("dist" + path, { recursive: true });
  fs.writeFileSync(
    "dist" + path + "index.html",
    located(path)
      .replace(
        "</head>",
        look
          ? `<link rel="stylesheet" href="${asset(look + ".css")}" /><script type="module" src="${asset(look + ".js")}"></script></head>`
          : "$&",
      )
      .replace("<body>", look ? `<body class="${look}">` : "$&")
      .replace("<!--head-->", () => head)
      .replace("<!--content-->", () => content),
  );
}
fs.mkdirSync("dist/data", { recursive: true });
for (const file of [
  "cnil.json",
  "cnil-stats.json",
  "sanctions.json",
  "failles.json",
])
  fs.copyFileSync("data/" + file, "dist/data/" + file);
fs.writeFileSync("dist/data/incidents.json", JSON.stringify(rows));
// Pour l'accueil, les listes et les statistiques : les mêmes fiches, sans ce que ces pages n'affichent pas.
fs.writeFileSync(
  "dist/data/registre.json",
  JSON.stringify(
    rows.map((x) => ({
      id: x.id,
      name: x.name,
      title: x.title,
      date: x.date,
      sector: x.sector,
      tags: x.tags,
      also: x.also,
      recheck: x.recheck,
      ...(x.logo && { logo: true }),
      ...about(x),
    })),
  ),
);
const json = (name) => JSON.parse(read("data/" + name + ".json"));
const all = themes(rows);
const themePath = (kind, name) =>
  all.find((t) => t.kind === kind && t.name === name)?.path;
// Même contenu que celui affiché ensuite par app.js, sans la recherche ni les filtres.
page("/", {
  title: brand + " : les fuites de données en France",
  description: `${rows.filter(confirmed).length} fuites de données recensées en France, avec leurs sources. Cherchez un organisme, voyez quelles données sont exposées et ce qu’il faut faire.`,
  modified: latest(rows),
  content:
    cover(rows, brand) +
    listing(
      split(rows),
      "registre",
      table(rows.slice(0, 12)) +
        '<a id="more" class="bouton" href="/fuites/">Toutes les fuites →</a>',
    ) +
    `<section class="cifras" id="parcourir">${browse(all)}</section>` +
    context(json("cnil"), json("cnil-stats"), true),
});
const branded = (p, crumbs = []) => {
  const title = p.title + " — " + brand;
  return {
    ...p,
    name: p.title,
    title: title.length > MAX_TITLE ? p.title : title,
    crumbs,
  };
};
const parent = ["Toutes les fuites", "/fuites/"];
page("/fuites/", { ...branded(index(rows, all)), modified: latest(rows) });
for (const t of all)
  page(t.path, {
    ...branded(theme(t, all), [parent]),
    modified: latest(t.rows),
  });
for (const kind of ["entreprises", "institutions"])
  page(`/${kind}/`, {
    ...branded(organisms(kind, rows, all)),
    modified: latest(split(rows)[kind].flatMap((org) => org.items)),
  });
page("/statistiques/", {
  ...branded(statistics(json("cnil"), json("cnil-stats"), rows)),
  modified: latest(rows),
});
page("/sanctions/", branded(sanctions(json("sanctions"))));
page("/guides/", {
  ...branded(guidesIndex(rows)),
  modified: latest(rows, CHECKED),
});
for (const g of guides)
  page(`/guides/${g.slug}/`, {
    ...branded(guidePage(g, rows, all), [["Guides", "/guides/"]]),
    modified: latest(matching(g, rows), CHECKED),
  });
page(REVIEW, {
  ...branded(
    review(
      rows,
      {
        national: json("cnil"),
        stats: json("cnil-stats"),
        fines: json("sanctions"),
        world: json("failles-" + YEAR),
      },
      themePath,
    ),
  ),
  image: `/partage-bilan-${YEAR}.png`,
  imageAlt: `Bilan ${YEAR} des fuites de données en France, ${brand}`,
  modified: latest(rows),
});
// Sans date de modification : le serveur refait cette page chaque jour, sans nouveau build.
page(FLAWS, branded(flaws(json("failles"))));
page("/methode/", branded(method));
page("/mentions-legales/", branded(legal));
page(
  "/plan-du-site/",
  branded(
    plan(
      all,
      guides.map((g) => [g.name, `/guides/${g.slug}/`]),
    ),
  ),
);
page("/contact/", branded(contact));
const sheet = csv(rows, base);
fs.writeFileSync("dist" + CSV, sheet);
page("/presse/", {
  ...branded(press(rows, json("cnil"), Buffer.byteLength(sheet))),
  modified: latest(rows),
});
page(CONNECT, branded(connect(base + MCP, base + CONNECT)));
page("/contact/envoye/", branded(received));
page("/hors-ligne/", branded(offline));
// Le service worker garde la page « Connexion impossible » avec ses styles, ses polices et theme.js.
// Son contenu change avec eux : le navigateur remplace alors tout ce qu'il avait gardé.
{
  const html = read("dist/hors-ligne/index.html"),
    files = [
      ...["style.css", "editorial.css", "theme.js"].map(asset),
      ...[...read("public/style.css").matchAll(/url\((\/[^)]+)\)/g)].map(
        ([, font]) => font,
      ),
    ],
    version = createHash("sha1")
      .update(html + files)
      .digest("base64url")
      .slice(0, 10);
  fs.writeFileSync(
    "dist/sw.js",
    `const version = ${JSON.stringify(version)}, files = ${JSON.stringify(files)};\n` +
      read("public/sw.js"),
  );
}
// « Fuite de données : Exemple, décembre 2026 », ce que l'on tape dans un moteur de recherche.
// Le jour distingue deux incidents du même mois, l'année seule laisse la place à un nom long.
const taken = new Set();
function headline(x, full) {
  const days = x.title ? [x.date.slice(0, 7), x.date] : [x.date],
    title =
      [...days.map((d) => date(d, "long")), x.date.slice(0, 4)]
        .map(
          (when) =>
            `${x.recheck ? "Cyberattaque" : "Fuite de données"} : ${x.short || x.name}, ${when}`,
        )
        .find((t) => t.length <= MAX_TITLE && !taken.has(t)) || full;
  if (x.title && title.length > MAX_TITLE)
    console.warn(`${x.id} : titre trop long, ajouter un nom court (short)`);
  taken.add(title);
  return title;
}
// Qui, quand, quelles données : la description affichée par Google. La note n'y suffit pas, car elle dit
// souvent « l'entreprise » ou « le club » sans le nommer, et Google la couperait.
function describe(x) {
  if (x.recheck)
    return `${x.short || x.name} : cyberattaque rendue publique ${x.date.length > 7 ? "le" : "en"} ${date(x.date, "long")}. Aucun vol de données personnelles n’est confirmé à ce stade.`;
  const start = `${x.short || x.name} : fuite de données rendue publique ${x.date.length > 7 ? "le" : "en"} ${date(x.date, "long")}.`,
    tags = bySensitivity(x.tags).map(lower),
    // De la liste complète à une seule donnée : la première version qui tient est gardée.
    cited = tags.map((_, left) => {
      const shown = tags.slice(0, tags.length - left).join(", ");
      return ` Données citées : ${shown}${left ? ` et ${left} autre${left > 1 ? "s" : ""}` : ""}.`;
    }),
    fits = (text) => text.length <= MAX_SUMMARY,
    text = x.tags.includes("Données non précisées")
      ? start + " Les données touchées ne sont pas précisées."
      : start + (cited.find((c) => fits(start + c)) || cited.at(-1)),
    more = text + " Ce qui s’est passé et que faire.";
  return fits(more) ? more : text;
}
let items = [];
for (let x of rows) {
  if (!x.urls.every((u) => new URL(u).protocol === "https:"))
    throw Error("URL non sécurisée");
  const path = "/fuites/" + slug(x) + "/",
    url = base + path,
    sector = themePath("secteur", x.sector),
    full = `${x.name} : ${x.title ? lower(x.title) : date(x.date, "long")}`;
  page(path, {
    title: headline(x, full),
    name: x.title ? full : x.name,
    crumb: x.name,
    description: describe(x),
    type: "article",
    facts: {
      about: { "@type": "Organization", name: x.name },
      articleSection: x.sector,
      citation: x.urls,
    },
    published: x.published,
    crumbs: [parent, ...(sector ? [[x.sector, sector]] : [])],
    listed: !x.noindex, // note presque identique à celle d'une autre fiche
    content: detail(x, rows, themePath),
  });
  items.push(
    "<item><title>" +
      esc(x.name + " · " + x.date + (x.recheck ? " · À confirmer" : "")) +
      "</title><link>" +
      url +
      "</link><guid>" +
      url +
      "</guid><description>" +
      esc(x.recheck ? DOUBT : x.tags.join(", ")) +
      "</description></item>",
  );
}
fs.writeFileSync(
  "dist/rss.xml",
  '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>' +
    esc(brand) +
    "</title><link>" +
    base +
    "/</link><description>Registre français des fuites de données</description>" +
    items.join("") +
    "</channel></rss>",
);
fs.writeFileSync(
  "dist/sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    [...paths]
      .map(
        ([path, { modified }]) =>
          `<url><loc>${base}${path}</loc>${modified ? `<lastmod>${modified}</lastmod>` : ""}</url>`,
      )
      .join("") +
    "</urlset>",
);
// Le site en une page de texte, pour les assistants qui la demandent. Google ne la lit pas.
const links = (list) =>
    list
      .map((path) => {
        const { name, summary } = paths.get(path);
        return `- [${name}](${base}${path}): ${summary}`;
      })
      .join("\n"),
  listed = [...paths.keys()];
fs.writeFileSync(
  "dist/llms.txt",
  `# ${brand}

> Registre public des fuites de données personnelles en France, avec ${rows.filter(confirmed).length} fiches confirmées. La dernière a été ajoutée le ${date(latest(rows), "long")}. Chaque fiche donne la date, les données citées, les gestes à faire et les sources.

Avant de citer le registre :

- La sélection n’est pas exhaustive. Le nombre de fiches ne donne pas le nombre de fuites en France.
- Un incident entre au registre si un organisme touché ou une autorité le confirme. Une revendication de pirates ne suffit pas.
- Une fiche « À confirmer » décrit une attaque établie dont le vol de données n’est pas confirmé. Ne pas la citer comme une fuite.
- La date d’une fiche est en général celle où l’incident a été rendu public.
- Une fiche ne prouve pas que les données d’une personne ont été touchées.
- Les statistiques nationales comptent les notifications reçues par la CNIL. Un même incident peut en produire plusieurs.
- Un agent d’intelligence artificielle prépare les fiches et les guides à partir des sources citées. ${team} les valide avant leur publication.

## Pages principales

${links(["/fuites/", "/entreprises/", "/institutions/", "/statistiques/", REVIEW, FLAWS, "/sanctions/", "/methode/"])}

## Que faire après une fuite

${links(listed.filter((path) => path.startsWith("/guides/")))}

## Fuites par année, par secteur et par donnée

${links(all.map((t) => t.path))}

## Fuites les plus récentes

${links(
  rows
    .map((x) => "/fuites/" + slug(x) + "/")
    .filter((path) => paths.has(path))
    .slice(0, 30),
)}

## Optional

- [Flux RSS](${base}/rss.xml): toutes les fiches, de la plus récente à la plus ancienne.
- [Plan du site](${base}/sitemap.xml): toutes les adresses, avec leur date de modification.
- [Serveur MCP](${base}${CONNECT}): le registre à interroger depuis un assistant, à l’adresse ${base}${MCP} (Streamable HTTP, sans authentification).
- [Tableau des fuites](${base}${CSV}): les fiches et leurs sources, au format CSV, sous licence CC BY 4.0.
${links(["/presse/", "/mentions-legales/", "/contact/"])}
`,
);
fs.writeFileSync(`dist/${KEY}.txt`, KEY);
fs.writeFileSync(
  "dist/robots.txt",
  `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`,
);
