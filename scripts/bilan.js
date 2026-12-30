// Bilan de l'année en dix-sept scènes, d'après celui de brechas.es (https://brechas.es/2026/, licence MIT).
// Tout est dans le HTML : sans JavaScript, la page se lit de haut en bas. public/bilan.js en fait un récit.
import { fmt } from "../public/editorial.js";
import {
  confirmed,
  date,
  esc,
  group,
  levels,
  link,
  risk,
  sensitive,
  slug,
  time,
} from "../public/shared.js";
import { always, guides } from "./guides.js";
import software from "../data/logiciels.json" with { type: "json" };

export const YEAR = "2026";
export const PATH = `/bilan-${YEAR}/`;

// Un million ou plus, du plus grand au plus petit. Le nombre vient de l'organisme touché ou de
// l'administration responsable, jamais d'un pirate ni de la presse. Chaque extrait reprend mot pour mot
// le titre de la fiche : le build s'arrête si le titre change.
// Six services publics ou fichiers de l'État, trois fédérations : le texte de la page le dit aussi.
export const millions = {
  "urssaf-2026": "jusqu’à 12 millions de salariés",
  "ants-2026": "11,7 millions de comptes du portail potentiellement concernés",
  "france-education-international-2026": "environ 5 millions de candidats",
  "bloctel-2026": "trois millions de numéros de téléphone",
  "ffgym-2026": "2,9 millions de licenciés et anciens licenciés",
  "ffvoile-2026-10": "plus de deux millions de fiches de licenciés",
  "ffbb-2026": "jusqu’à 2 millions de licenciés",
  "afpa-2026": "1,7 million de personnes",
  "pierre-vacances-2026": "1,6 million de réservations",
  "ficoba-2026": "1,2 million de comptes bancaires",
};
// Un million ou plus d'après une autre source que l'organisme : presse, CNIL, document publié par un tiers.
const elsewhere = [
  "cegedim-2026",
  "almerys-2026",
  "chu-bordeaux-2026",
  "pulsy-2026",
  "maileva-2026",
  "enseignement-catholique-2026",
  "dgfip-2026",
];
// Sanctions financières prononcées après une fuite, avec la fiche de cette fuite. Le fichier de la CNIL ne le
// dit pas : le lien vient de ses communiqués, cités à droite.
const punished = [
  ["CNILTEXT000053352594", "Free Mobile", "free-2024"], // cnil.fr/fr/sanction-free-2026
  ["CNILTEXT000053352643", "Free", "free-2024"], // cnil.fr/fr/sanction-free-2026
  ["CNILTEXT000053408671", "France Travail", "france-travail-2024"], // cnil.fr/fr/violation-de-donnees-sanction-5millions-france-travail
  [
    "sanction-hopital-prive-loire", // cnil.fr/fr/sanction-hopital-prive-loire
    "Hôpital privé de la Loire",
    "hopital-prive-loire-2025",
  ],
];
// La faille de l'année. Correctif : metabase.com/blog, 6 août 2026. Numéro et note : base européenne (EUVD).
// Les intrusions reprennent les dates de la fiche : le build s'arrête si la note ne contient plus l'extrait.
const flaw = {
  tool: "Metabase",
  cve: "CVE-2026-72898",
  fixed: "2026-08-06",
  intrusions: {
    "shipup-2026": [
      ...["2026-07-31", "2026-08-17"],
      "entre le 31 juillet et le 17 août 2026",
    ],
    "macadam-2026": ["2026-08-02", "2026-08-02", "le 2 août 2026"],
    "telecoop-2026": ["2026-08-18", "2026-08-19", "les 18 et 19 août 2026"],
    "delicity-2026": ["2026-08-09", "2026-08-24", "entre le 9 et le 24 août"],
    "greengo-2026": [
      ...["2026-08-09", "2026-09-07"],
      "entre le 9 août et le 7 septembre 2026",
    ],
  },
};
// Par où le pirate est entré : valeur du champ `entry`, libellé, et un mot que la fiche doit contenir.
const doors = {
  faille: [
    "Une faille ou une erreur technique",
    /faille|vulnérab|faibless|défaut|erreur/,
  ],
  compte: [
    "Un compte ou un accès détourné",
    /compte|identifiant|clés? d’accès|accès technique/,
  ],
  code: ["Un code malveillant sur le site", /malveillant|programme/],
  tromperie: [
    "Un hameçonnage ou une ruse",
    /hameçonnage|se faisant passer|fausse demande/,
  ],
};
// Les titres contiennent des espaces insécables.
// Sans la mise en forme des notes : gras, listes et sauts de ligne.
const plain = (text) =>
  text
    .toLowerCase()
    .replace(/\*\*|^- /gm, "")
    .replace(/\s/g, " ");
const words = { un: "1", deux: "2", trois: "3" };
const quantity = (text) => {
  const n = text.match(/(\d+(?:,\d+)?|\p{L}+) millions?/iu)?.[1];
  if (!/^\d/.test(n) && !words[n])
    throw Error("Bilan : nombre illisible, " + text);
  return words[n] || n;
};

/** Crêtes de l'empreinte du logo, dans un carré de 600 unités : deux queues et un arc. Le paramètre est
 * la distance parcourue. Adapté de src/data/huella-anual.ts (brechas.es, licence MIT). */
function ridge(radius) {
  const tail = 286 * (1 - (radius / 264) ** 1.6) ** 0.65,
    arc = Math.PI * radius;
  return {
    length: 2 * tail + arc,
    at(distance) {
      let x, y;
      if (distance < tail || distance > tail + arc) {
        const left = distance < tail;
        y = left ? tail - distance : distance - tail - arc;
        x = (left ? -1 : 1) * (radius + 0.00094 * y * y) - 0.00021 * y * y;
      } else {
        const angle = (distance - tail) / radius;
        x = -radius * Math.cos(angle);
        y = -radius * Math.sin(angle);
      }
      // Le logo est incliné de 22°.
      return [300 + x * 0.927 - y * 0.375, 287 + x * 0.375 + y * 0.927];
    },
  };
}
/** Autant de traits que de fiches, de l'extérieur vers le centre. */
export function print(total) {
  const rows = Math.min(17, Math.max(1, Math.floor(total / 3))),
    step = 252 / rows,
    width = Math.round(step * 0.63),
    ridges = Array.from({ length: rows }, (_, i) => ridge(252 - i * step)),
    whole = ridges.reduce((sum, r) => sum + r.length, 0),
    paths = [];
  let covered = 0;
  for (const { length, at } of ridges) {
    // Arrondir le cumul évite de perdre ou d'inventer une fiche entre deux crêtes.
    covered += length;
    const n = Math.round((total * covered) / whole) - paths.length;
    for (let i = 0; i < n; i++) {
      const gap = length / n,
        margin = Math.min(width * 0.78, gap * 0.36),
        size = gap - 2 * margin,
        parts = Math.ceil(size / 9);
      let d = "";
      for (let j = 0; j <= parts; j++)
        d +=
          (j ? "L" : "M") +
          at(i * gap + margin + (j * size) / parts)
            .map((v) => v.toFixed(1))
            .join(" ");
      paths.push(d);
    }
  }
  return { width, paths };
}

const count = (items) =>
  Object.entries(group(items, (name) => name))
    .map(([name, found]) => [name, found.length])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
const month = (key) =>
  new Date(key + "-01T12:00Z").toLocaleString("fr-FR", { month: "long" });
const icon = (d, size = 18) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const arrow = icon("M4 12h16m-6-6 6 6-6 6");
const more = (href, text) =>
  `<a class="suite" href="${href}">${text} ${arrow}</a>`;
/** Des boutons au choix, avec le nom du groupe pour les lecteurs d'écran. */
const choices = (name, buttons, style = "choix") =>
  `<div class="${style}" role="group" aria-label="${name}"><ul>${buttons.map((button) => `<li>${button}</li>`).join("")}</ul></div>`;
/** Les lignes d'un classement. */
const ranking = (rows) =>
  `<ol>${rows.map((row) => `<li>${row}</li>`).join("")}</ol>`;
const millionsOf = (euros) =>
  (Math.round(euros / 1e5) / 10).toLocaleString("fr-FR");
const figures = ["", "Une", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept"];
const DAY = 864e5,
  gap = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
/** Du premier au dernier jour d'une liste, avec quelques jours de plus de chaque côté. */
const margins = (days, more) => {
  const sorted = days.toSorted(),
    move = (day, n) =>
      new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
  return [move(sorted[0], -more), move(sorted.at(-1), more)];
};
/** Une ligne du temps par organisme : un trait pour une période, un point pour chaque date. `said` décrit la
 * ligne aux lecteurs d'écran. Les bornes sont des dates ; `flag` marque un jour sur toutes les lignes. */
function frise(title, rows, from, to, style, flag) {
  const place = (day) =>
      ((100 * gap(from, day)) / gap(from, to)).toFixed(2) + "%",
    starts = [];
  for (let d = new Date(from + "T00:00Z"); d <= new Date(to);) {
    if (d.getUTCDate() === 1) starts.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return `<div class="frise"><h3>${title}</h3><div class="reperes" aria-hidden="true"><p>${starts
    .map(
      (day) =>
        `<span style="left:${place(day)}">${new Date(day).toLocaleString("fr-FR", { month: style, timeZone: "UTC" })}</span>`,
    )
    .join(
      "",
    )}</p></div><ol>${rows.map(({ name, said, days, span }) => `<li><b>${name}</b><span class="lu"> : ${said}</span><span class="ligne" aria-hidden="true">${starts.map((day) => `<s style="left:${place(day)}"></s>`).join("")}${flag ? `<u style="left:${place(flag)}"></u>` : ""}${span ? `<i style="left:${place(span[0])};right:calc(100% - ${place(span[1])})"></i>` : ""}${days.map((day) => `<em style="left:${place(day)}"></em>`).join("")}</span></li>`).join("")}</ol></div>`;
}
/** `start`, premier jour de l'intrusion, `known`, jour où l'organisme l'a apprise, et `entry` : l'ordre des
 * dates est bon, et la fiche dit tout cela. Une `date` arrêtée au mois ne donne pas de délai. */
export const traced = ({ title, note, date: told, start, known, entry }) => {
  const text = plain(title + " " + note),
    days = [start, known].filter((day) => day !== undefined);
  return (
    (!days.length || /^20\d\d-\d\d-\d\d$/.test(told)) &&
    days.every((day) => {
      if (!/^20\d\d-\d\d-\d\d$/.test(day) || !(day <= told)) return false;
      const time = Date.parse(day);
      if (
        !Number.isFinite(time) ||
        new Date(time).toISOString().slice(0, 10) !== day
      )
        return false;
      const [n, name] = date(day, "long").split(" ");
      return new RegExp(`(?<!\\d)${n}\\b[^.]{0,40}${name}`).test(text);
    }) &&
    !(start > known) &&
    (entry === undefined || !!doors[entry]?.[1].test(text))
  );
};
const MONTH = 30;
/** Un cadran ouvert en bas, de 0 à 30 jours, puis une place pour tous les délais plus longs. Chaque fiche est
 * un point, empilé vers le centre. */
function dial(list, median) {
  const at = (days, radius) => {
      const angle = ((330 * days) / (MONTH + 1) - 165) * (Math.PI / 180);
      return [Math.sin(angle) * radius, -Math.cos(angle) * radius].map((v) =>
        v.toFixed(1),
      );
    },
    stacks = group(list, ({ days }) => Math.min(days, MONTH + 1)),
    step = Math.min(
      13,
      130 / Math.max(...Object.values(stacks).map((s) => s.length)),
    ),
    places = Array.from({ length: MONTH + 2 }, (_, i) => i);
  return `<svg viewBox="-285 -280 570 540" aria-hidden="true"><path d="${places.map((i) => `M${at(i, 243)}L${at(i, i % 5 ? 248 : 253)}`).join("")}"/><path class="mediane" d="M${at(median, 104)}L${at(median, 240)}"/>${places
    .filter((i) => i > MONTH || i % 5 === 0)
    .map((i) => {
      const [x, y] = at(i, 270);
      return `<text x="${x}" y="${y}" dy=".35em">${i > MONTH ? "plus" : i}</text>`;
    })
    .join("")}${places
    .flatMap((i) =>
      (stacks[i] || []).map((_, k) => {
        const [x, y] = at(i, 230 - k * step);
        return `<circle cx="${x}" cy="${y}" r="${(step * 0.42).toFixed(1)}"/>`;
      }),
    )
    .join(
      "",
    )}<text class="milieu" y="14">${fmt(median)}</text><text y="46">jours,</text><text y="72">délai médian</text></svg>`;
}
/** Un carré par fiche, rangés par groupe. Chaque groupe est un seul tracé. */
function mosaic(groups, columns) {
  let i = 0;
  const paths = groups.map(([key, n]) => {
    let d = "";
    for (const end = i + n; i < end; i++)
      d += `M${10 * (i % columns)} ${10 * Math.floor(i / columns)}h8v8h-8z`;
    return `<path data-porte="${key}" d="${d}"/>`;
  });
  return `<svg viewBox="0 0 ${10 * columns - 2} ${10 * Math.ceil(i / columns) - 2}" aria-hidden="true">${paths.join("")}</svg>`;
}
// « Almerys », sans la précision entre parenthèses.
const brief = (name) => name.replace(/ \(.*\)$/, "");

/** Les fiches de l'année, sauf celles à confirmer. L'échantillon local n'a pas de date de publication. */
export const yearly = (all) =>
  all.filter((x) => x.published && x.date.startsWith(YEAR) && confirmed(x));
/** Jour de mise en ligne de la dernière fiche : « 29 décembre 2026 ». */
export const closing = (rows) =>
  date(
    rows.reduce((max, x) => (x.published > max ? x.published : max), ""),
    "long",
  );

/** Un client et son prestataire qui ont chacun leur fiche comptent pour une seule fuite. */
export const outsourcing = (rows) => {
  const all = rows.filter((x) => !x.via);
  return {
    leaks: all.length,
    outsourced: all.filter((x) => x.provider).length,
  };
};

/** `path(genre, nom)` donne l'adresse d'une page de thème, si elle existe. `national`, `stats` et `fines`
 * viennent de la CNIL, `world` de la base européenne des vulnérabilités, sur l'année civile. */
export function review(all, { national, stats, fines, world }, path) {
  const rows = yearly(all).sort(
      (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    ),
    total = rows.length,
    find = (id) => {
      const x = rows.find((y) => y.id === id);
      if (!x) throw Error("Bilan : fiche introuvable, " + id);
      return x;
    },
    href = (x) => `/fuites/${slug(x)}/`,
    to = (address, content) =>
      address
        ? `<a href="${address}">${content}</a>`
        : `<span>${content}</span>`,
    top = Object.entries(millions).map(([id, text]) => {
      const x = find(id);
      if (!plain(x.title).includes(plain(text)))
        throw Error("Bilan : le titre ne donne plus ce nombre, " + id);
      return { x, text, n: quantity(text) };
    }),
    closed = closing(rows),
    perLevel = levels
      .map((name, i) => ({
        i,
        name,
        n: rows.filter((x) => risk(x) === i).length,
      }))
      .reverse(),
    serious = rows.filter((x) => risk(x) > 1).length,
    sectors = count(rows.map((x) => x.sector)),
    tags = count(rows.flatMap((x) => x.tags)),
    risky = tags.filter(([name]) => sensitive(name)),
    cited = (name) => tags.find(([tag]) => tag === name)[1],
    { leaks, outsourced } = outsourcing(rows),
    providers = rows
      .filter((x) => x.also)
      .map((x) => ({
        x,
        clients: [
          ...x.also,
          ...rows.filter((y) => y.via === x.id).map((y) => y.name),
        ].sort((a, b) => a.localeCompare(b, "fr")),
      }))
      .sort((a, b) => b.clients.length - a.clients.length)
      .slice(0, 5),
    // La CNIL, sur les mois publiés cette année et les mêmes mois de l'année précédente.
    months = Object.keys(national)
      .filter((k) => k.startsWith(YEAR))
      .sort(),
    last = YEAR - 1,
    before = (k) => national[last + k.slice(4)] || 0,
    sum = (value) => months.reduce((s, k) => s + value(k), 0),
    peak = Math.max(...months.flatMap((k) => [national[k], before(k)])),
    busiest = months.reduce((a, b) => (before(b) > before(a) ? b : a)),
    { width, paths } = print(total),
    year = path("annee", YEAR);

  // Secteurs où une donnée à risque revient le plus. En dessous de dix fiches, une part ne veut rien dire.
  const exposed = sectors
    .filter(([, n]) => n > 9)
    .map(([name, n]) => {
      const some = rows.filter((x) => x.sector === name && risk(x) > 1).length;
      return { name, n, some, part: Math.round((100 * some) / n) };
    })
    .sort((a, b) => b.some / b.n - a.some / a.n);
  const kit = ["Identité", "Adresse e-mail", "Téléphone"],
    reachable = rows.filter((x) => kit.every((tag) => x.tags.includes(tag)));

  // Organismes qui ont plusieurs fiches dans l'année, dans l'ordre de la deuxième.
  const twice = Object.entries(group(rows, (x) => brief(x.name)))
      .filter(([, list]) => list.length > 1)
      .map(([name, list]) => ({
        name: brief(list.find((x) => x.short)?.short || name),
        list,
      }))
      .sort((a, b) => a.list[1].date.localeCompare(b.list[1].date)),
    often = twice.some(({ list }) => list.length > 2) ? "au moins " : "",
    // Une date peut s'arrêter au mois : elle ne donne pas d'écart en jours.
    closest = twice
      .filter(({ list }) => list.every((x) => x.date.length === 10))
      .map(({ name, list }) => ({
        name,
        days: Math.min(
          ...list.slice(1).map((x, i) => gap(list[i].date, x.date)),
        ),
      }))
      .sort((a, b) => a.days - b.days)[0];

  // Par quoi les données sont parties, d'après les organismes qui ont prévenu la CNIL.
  const origins = stats[YEAR].origines.slice(0, 5);
  if (
    !origins[0][0].startsWith("Piratage") ||
    stats[YEAR].n !== sum((k) => national[k])
  )
    throw Error("Bilan : le fichier de la CNIL a changé");
  const sent = origins.find(([name]) => name.includes("mauvais destinataire"));

  const decisions = fines.filter((x) => x.date.startsWith(YEAR) && x.amount),
    euros = decisions.reduce((s, x) => s + x.amount, 0),
    known = punished.map(([url, name, id]) => {
      const fine = decisions.find((x) => x.url.endsWith(url)),
        x = all.find((y) => y.id === id);
      if (!fine || !x) throw Error("Bilan : sanction introuvable, " + name);
      return { name, x, amount: fine.amount };
    }),
    leaked = known.reduce((s, x) => s + x.amount, 0),
    UNIT = 5e5, // un carré, en euros
    squares = (amount) =>
      `<span class="carres" aria-hidden="true">${Array.from({ length: Math.ceil(amount / UNIT) }, (_, i) => `<i style="--part:${Math.min(1, amount / UNIT - i).toFixed(2)}"></i>`).join("")}</span>`;

  // Failles publiées dans le monde : total de chaque année, d'après ses mois.
  const yearsOf = Object.entries(
      group(Object.entries(world.mois), ([k]) => k.slice(0, 4)),
    )
      .map(([name, list]) => ({
        name,
        list: list.sort(([a], [b]) => a.localeCompare(b)),
        n: list.reduce((s, [, n]) => s + n, 0),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [previous, thisYear] = yearsOf.slice(-2),
    tallest = Math.max(...Object.values(world.mois));
  if (thisYear.name !== YEAR || !world.jour.startsWith(YEAR))
    throw Error("Bilan : les failles ne sont pas celles de " + YEAR);
  // Les cinq premiers de chaque classement, puis leur rang parmi eux.
  const brands = Object.entries(software).map(([id, { nom, logo }]) => ({
      ...{ id, nom, logo },
      ...world.logiciels[id],
    })),
    ranked = (key, other) => (a, b) => b[key] - a[key] || b[other] - a[other],
    published = brands.toSorted(ranked("failles", "exploitees")),
    attacked = brands.toSorted(ranked("exploitees", "failles")),
    shown = brands.filter(
      (x) => published.indexOf(x) < 5 || attacked.indexOf(x) < 5,
    ),
    left = published.filter((x) => shown.includes(x)),
    right = attacked.filter((x) => shown.includes(x)),
    // Celui qui gagne le plus de places d'un classement à l'autre.
    riser = shown.toSorted(
      (a, b) =>
        left.indexOf(b) -
        right.indexOf(b) -
        (left.indexOf(a) - right.indexOf(a)),
    )[0],
    brand = ({ id, nom, logo }, value) =>
      `<li${id === riser.id ? ' class="vif"' : ""}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${logo}"/></svg><b>${nom}</b> <strong>${fmt(value)}</strong></li>`;

  // Les fiches qui citent l'outil, et celles qui parlent d'une faille.
  const text = (x) => plain([x.title, x.note, x.provider].join(" ")),
    hit = rows.filter((x) => text(x).includes(flaw.tool.toLowerCase())),
    blamed = hit.filter((x) => /\bfaille/.test(text(x))),
    dates = (x) => {
      const [from, to, quote] = flaw.intrusions[x.id] || [];
      if (from && !text(x).includes(plain(quote)))
        throw Error("Bilan : la note ne donne plus ces dates, " + x.id);
      return from && [from, to];
    };
  Object.keys(flaw.intrusions).map(find);
  // Celle dont les clients ont appris l'intrusion le plus tard.
  const slowest = hit
      .filter(dates)
      .toSorted(
        (a, b) => gap(dates(b)[1], b.date) - gap(dates(a)[1], a.date),
      )[0],
    early = hit.filter((x) => dates(x)?.[0] < flaw.fixed),
    day = (d) => date(d, "long").replace(/ \d{4}$/, "");

  // Du premier jour de l'intrusion, ou du jour où l'organisme l'a apprise, jusqu'à l'annonce.
  const delays = [
      ["start", "l’intrusion"],
      ["known", "la détection"],
    ].map(([key, name]) => {
      const list = rows
          .filter((x) => x[key])
          .map((x) => ({ x, days: gap(x[key], x.date) }))
          .sort((a, b) => b.days - a.days),
        n = list.length;
      return {
        ...{ key, name, list },
        median: (list[(n - 1) >> 1].days + list[n >> 1].days) / 2,
        late: list.filter(({ days }) => days > MONTH),
      };
    }),
    // Les tranches du cadran, pour les lecteurs d'écran.
    spans = [
      [0, 3, "3 jours ou moins"],
      [4, 7, "de 4 à 7 jours"],
      [8, 14, "de 8 à 14 jours"],
      [15, MONTH, `de 15 à ${MONTH} jours`],
      [MONTH + 1, Infinity, `plus de ${MONTH} jours`],
    ];
  const entries = Object.entries(doors).map(([key, [name]]) => ({
      ...{ key, name },
      list: rows.filter((x) => x.entry === key),
    })),
    told = entries.reduce((s, { list }) => s + list.length, 0);

  // Les traits suivent la date des fiches dans la première scène, puis le niveau de risque dans la
  // quatrième. Un seul dessin sert aux deux : les groupes découpent les traits par niveau.
  let start = 0;
  const strokes = perLevel
    .map(({ i, n }) => {
      const part = paths.slice(start, start + n).map((d, k) => {
        return `<path class="r${risk(rows[start + k])}" pathLength="1" d="${d}"/>`;
      });
      start += n;
      return `<g id="traits-${i}">${part.join("")}</g>`;
    })
    .join("");
  const listed = (x) =>
    `<li><a href="${href(x)}"><span><b>${esc(brief(x.name))}</b> ${esc(x.title)}</span>${time(x.date)}</a></li>`;
  const uses = (own) =>
    perLevel
      .map(
        ({ i }) =>
          `<use href="#traits-${i}"${own ? "" : ` class="r${i}" data-niveau="${i}"`}/>`,
      )
      .join("");
  const line = ([name, n], max, kind) =>
    to(
      kind && path(kind, name),
      `<b>${esc(name)}</b> <em>${fmt(n)}</em><i style="--part:${((100 * n) / max).toFixed(1)}%"></i>`,
    );

  // Les gestes viennent des guides, relus et sourcés : ne pas en écrire d'autres ici.
  const cases = [
    [
      "dans-tous-les-cas",
      "Toute fuite",
      "Dans tous les cas",
      always,
      "/guides/",
      "Voir tous les guides",
    ],
    ...guides.map((g) => [
      "gestes-" + g.slug,
      g.short || g.name,
      g.name,
      g.now,
      `/guides/${g.slug}/`,
      "Voir le guide complet",
    ]),
  ];

  const scenes = [
    [
      "couverture",
      "Couverture",
      `<div class="texte"><h2>L’empreinte<br>de ${YEAR}</h2>
<p class="chapeau">${fmt(total)} fiches de fuites de données en France. Chaque trait est une fiche, et sa couleur indique le risque estimé.</p>
<a class="action" href="#millions">Voir le bilan ${arrow}</a>
<p class="note">Registre arrêté au ${closed}. Sélection non exhaustive.</p></div>
<svg class="traits couleurs" viewBox="0 0 600 600" stroke-width="${width}" aria-hidden="true">${uses(true)}</svg>`,
    ],
    [
      "millions",
      "Au-delà du million",
      `<div class="texte"><h2><strong>${top.length}</strong> fuites <span class="uni">au-delà</span> du million</h2>
<p class="chapeau">Six concernent un service public ou un fichier de l’État, trois une fédération sportive.</p>
<p class="note">Nombres donnés par l’organisme ou l’administration. Ils comptent des personnes, des comptes, des fiches, des numéros de téléphone ou des réservations, et ne s’additionnent donc pas.</p>
${more("#toutes", `Voir les ${top.length} fuites`)}</div>
<ol class="grands">${top
        .slice(0, 5)
        .map(
          ({ x, text, n }) =>
            `<li><a href="${href(x)}"><strong>${n}<small> M</small></strong><span><b>${esc(x.short || brief(x.name))}</b> ${esc(text)}</span></a></li>`,
        )
        .join("")}</ol>`,
    ],
    [
      "secteurs",
      "Secteurs",
      `<div class="texte"><h2><strong>${sectors.length}</strong> secteurs</h2>
<p class="chapeau">Le secteur « ${esc(sectors[0][0])} » arrive en tête, avec ${sectors[0][1]} fiches sur ${fmt(total)}. Dans le secteur « ${esc(exposed[0].name)} », ${exposed[0].part} % des fiches citent une donnée à risque.</p>
${choices("Classement à afficher", ['<button type="button" data-voir="presents" aria-pressed="true">Les plus présents</button>', '<button type="button" data-voir="exposes" aria-pressed="false">Les plus à risque</button>'])}
<p class="note">Une fiche appartient à un seul secteur. Le registre ne compte que des fuites rendues publiques.</p>
${more("#tous-secteurs", `Voir les ${sectors.length} secteurs`)}</div>
<div class="volets"><div class="rang" id="presents"><h3>Secteurs les plus présents</h3>${ranking(
        sectors.slice(0, 5).map((s) => line(s, sectors[0][1], "secteur")),
      )}</div><div class="rang" id="exposes"><h3>Part des fiches qui citent une donnée à risque</h3>${ranking(
        exposed
          .slice(0, 5)
          .map(({ name, n, some, part }) =>
            to(
              path("secteur", name),
              `<b>${esc(name)} <small>${some} fiches sur ${n}</small></b> <em>${part} %</em><i style="--part:${part}%"></i>`,
            ),
          ),
      )}</div></div>`,
    ],
    [
      "risque",
      "Risque",
      `<div class="texte"><h2>La couleur du risque</h2>
<p class="chapeau">${fmt(serious)} fiches sur ${fmt(total)} citent une donnée à risque, comme un mot de passe, un IBAN ou un numéro de sécurité sociale.</p>
${choices(
  "Mettre un niveau de risque en avant",
  perLevel.map(
    ({ i, name, n }) =>
      `<button type="button" class="r${i}" data-niveau="${i}" aria-pressed="false" disabled>${name} <b>${fmt(n)}</b></button>`,
  ),
  "niveaux",
)}
<p class="note">Le risque est estimé d’après les données citées. Il ne dit pas si les vôtres ont été touchées.</p>
${more("/methode/#risque", "Comment le risque est estimé")}</div>
<svg class="traits" viewBox="0 0 600 600" stroke-width="${width}" aria-hidden="true">${uses()}</svg>`,
    ],
    [
      "donnees",
      "Données citées",
      `<div class="texte"><h2>Les données citées</h2>
<p class="chapeau">L’identité figure dans ${fmt(cited("Identité"))} fiches, l’adresse <span class="uni">e-mail</span> dans ${fmt(cited("Adresse e-mail"))}. Avec le téléphone, les trois sont réunis dans ${fmt(reachable.length)} fiches, de quoi préparer une arnaque crédible.</p>
${choices("Données à afficher", ['<button type="button" data-voir="citees" aria-pressed="true">Les plus citées</button>', '<button type="button" data-voir="a-risque" aria-pressed="false">À risque</button>'])}
<p class="note">Une fiche peut citer plusieurs types de données.</p></div>
<div class="volets">${[
        ["citees", "Données les plus citées", tags],
        ["a-risque", "Données à risque les plus citées", risky],
      ]
        .map(
          ([id, title, list]) =>
            `<div class="cartes" id="${id}"><h3>${title}</h3>${ranking(
              list
                .slice(0, 6)
                .map(([name, n]) =>
                  to(
                    path("donnee", name),
                    `<strong>${fmt(n)}</strong> <b>${esc(name)}</b>${path("donnee", name) ? arrow : ""}`,
                  ),
                ),
            )}</div>`,
        )
        .join("")}</div>`,
    ],
    [
      "entrees",
      "Portes d’entrée",
      `<div class="texte"><h2><strong>${told}</strong> portes d’entrée <span class="uni">connues</span></h2>
<p class="chapeau">Une faille ou une erreur technique dans ${entries[0].list.length} cas, un compte ou un accès détourné dans ${entries[1].list.length}. La porte d’entrée reste inconnue pour ${fmt(total - told)} fiches.</p>
<p class="note">D’après les organismes et la presse. Le rôle des prestataires est compté dans la scène suivante.</p>
${more("#fiches-entrees", `Voir les ${told} fiches`)}</div>
<div class="portes"><h3>Un carré par fiche</h3>${mosaic(
        [
          ...entries.map(({ key, list }) => [key, list.length]),
          ["inconnue", total - told],
        ],
        36,
      )}<ul>${[
        ...entries.map(({ key, name, list }) => [key, name, list.length]),
        ["inconnue", "Non précisé", total - told],
      ]
        .map(
          ([key, name, n]) =>
            `<li><i data-porte="${key}"></i><span>${name}</span> <b>${fmt(n)}</b></li>`,
        )
        .join("")}</ul></div>`,
    ],
    [
      "prestataires",
      "Prestataires",
      `<div class="texte"><h2>Une fuite, <span class="uni"><span id="clients">${providers[0].clients.length}</span> organismes</span></h2>
<p class="chapeau">${fmt(outsourced)} fuites sur ${fmt(leaks)} sont passées par un prestataire, parfois commun à plusieurs organismes.</p>
${choices(
  "Prestataire à afficher",
  providers.map(
    ({ x, clients }, i) =>
      `<button type="button" data-voir="chez-${x.id}" data-clients="${clients.length}" aria-pressed="${!i}">${esc(brief(x.name))}</button>`,
  ),
)}
<p class="note">Les cinq fiches qui réunissent le plus d’organismes. Seuls sont cités ceux qu’une source relie au prestataire.</p></div>
<div class="volets">${providers
        .map(
          ({ x, clients }) =>
            `<div class="orbite" id="chez-${x.id}"><h3><a href="${href(x)}">${esc(brief(x.name))}</a></h3><ul>${clients
              .map((name, i, list) => {
                const angle = (360 * (i + 0.5)) / list.length - 90;
                return `<li${angle > 90 ? ' class="gauche"' : ""} style="--angle:${angle.toFixed(1)}deg"><span>${esc(brief(name))}</span></li>`;
              })
              .join("")}</ul></div>`,
        )
        .join("")}</div>`,
    ],
    [
      "delais",
      "Délais d’annonce",
      `<div class="texte"><h2>Combien de temps <span class="uni">avant l’annonce ?</span></h2>
<p class="chapeau">Sur ${delays[0].list.length} fiches, la moitié des annonces arrivent au moins ${fmt(delays[0].median)} jours après l’intrusion, dont ${delays[0].late.length} après plus de ${MONTH} jours.</p>
${choices(
  "Point de départ du délai",
  delays.map(
    ({ key, name }, i) =>
      `<button type="button" data-voir="delai-${key}" aria-pressed="${!i}">Depuis ${name}</button>`,
  ),
)}
<p class="note">Chaque point représente une fiche aux dates précises.</p>
${more("#lire-delais", "Comment lire ces délais")}</div>
<div class="volets">${delays
        .map(
          ({ key, name, list, median }) =>
            `<div class="cadran" id="delai-${key}"><h3>De ${name} à l’annonce, ${list.length} fiches</h3>${dial(list, median)}<p class="lu">Délai médian : ${fmt(median)} jours. ${spans
              .map(
                ([from, to, span]) =>
                  `${span} : ${list.filter(({ days }) => days >= from && days <= to).length}`,
              )
              .join(", ")}.</p></div>`,
        )
        .join("")}</div>`,
    ],
    [
      "deux-fois",
      "Touchés deux fois",
      `<div class="texte"><h2><strong>${twice.length}</strong> organismes touchés <span class="uni">${often}deux fois</span></h2>
<p class="chapeau">L’écart le plus court est de ${closest.days} jours, chez ${esc(closest.name)}.</p>
<p class="note">Chaque point est le jour où une fuite a été rendue publique. Le compte se fait sur le nom des fiches.</p>
${more("#fiches-deux-fois", `Voir les ${twice.flatMap((x) => x.list).length} fiches`)}</div>
${frise(
  `Fuites rendues publiques en ${YEAR}`,
  twice.map(({ name, list }) => ({
    name: esc(name),
    said: list.map((x) => date(x.date, "long")).join(" et "),
    days: list.map((x) => x.date),
  })),
  YEAR + "-01-01",
  YEAR + "-12-31",
  "narrow",
)}`,
    ],
    // Pas « cnil » : les bloqueurs de bandeaux cookies masquent tout élément de ce nom.
    [
      "par-mois",
      "Chiffres de la CNIL",
      `<div class="texte"><h2>Ce que compte la CNIL</h2>
<p class="nombre"><strong>${fmt(sum((k) => national[k]))}</strong> notifications de ${month(months[0])} à ${month(months.at(-1))}</p>
<p class="chapeau">La CNIL en avait reçu ${fmt(sum(before))} à la même période de ${last}, dont ${fmt(before(busiest))} en ${month(busiest)}.</p>
<p class="note">Son fichier public s’arrête en ${month(months.at(-1))}. Il ne nomme aucun organisme, et un même incident peut donner plusieurs notifications.</p>
${more("/statistiques/", "Toutes les statistiques")}</div>
<div class="mois"><h3>Notifications par mois <span class="cle avant">${last}</span> <span class="cle">${YEAR}</span></h3><ol>${months
        .map(
          (k) =>
            `<li><b>${month(k)}</b>${[
              [before(k), last, "avant"],
              [national[k], YEAR, ""],
            ]
              .map(
                ([n, label, kind]) =>
                  `<span class="${kind}" style="--ratio:${(n / peak).toFixed(3)}"><i></i><span class="lu">${label} : </span>${fmt(n)}</span>`,
              )
              .join("")}</li>`,
        )
        .join("")}</ol></div>`,
    ],
    [
      "origines",
      "Origine des fuites",
      `<div class="texte"><h2><strong>${Math.round((100 * origins[0][1]) / stats[YEAR].n)} %</strong> de piratages</h2>
<p class="chapeau">${fmt(origins[0][1])} des ${fmt(stats[YEAR].n)} notifications reçues par la CNIL de ${month(months[0])} à ${month(months.at(-1))} citent un piratage, un logiciel malveillant ou un hameçonnage.</p>
<p class="note">${fmt(sent[1])} citent un simple envoi au mauvais destinataire. Une notification peut avoir plusieurs origines.</p>
${more("/statistiques/", "Toutes les statistiques")}</div>
<div class="rang longs"><h3>Origines les plus citées</h3>${ranking(origins.map((o) => line(o, origins[0][1])))}</div>`,
    ],
    [
      "sanctions",
      "Sanctions",
      `<div class="texte"><h2><strong>${millionsOf(euros)}<small> M€</small></strong> de sanctions</h2>
<p class="chapeau">La CNIL a prononcé ${decisions.length} sanctions financières en ${YEAR}. ${figures[known.length]} punissent une fuite de ${[...new Set(known.map(({ x }) => x.date.slice(0, 4)))].sort().join(" ou ")}, pour ${millionsOf(leaked)} M€.</p>
<p class="note">Un carré vaut ${fmt(UNIT)} €. Amendes et astreintes publiées, la dernière en ${month(decisions.reduce((max, x) => (x.date > max ? x.date : max), "").slice(0, 7))}.</p>
${more("/sanctions/", "Toutes les sanctions")}</div>
<ul class="grands montants">${[
        ...known.map(({ name, x, amount }) => [name, amount, href(x)]),
        [`${decisions.length - known.length} autres sanctions`, euros - leaked],
      ]
        .map(
          ([name, amount, address]) =>
            `<li>${to(address, `<strong>${millionsOf(amount)}<small> M€</small></strong><span><b>${esc(name)}</b>${squares(amount)}</span>`)}</li>`,
        )
        .join("")}</ul>`,
    ],
    [
      "rythme",
      "Toujours plus de failles",
      `<div class="texte"><h2><strong>${millionsOf((1e6 * thisYear.n) / previous.n)}</strong> fois plus <span class="uni">de failles</span></h2>
<p class="chapeau">${fmt(thisYear.n)} failles de sécurité ont été publiées dans le monde en ${YEAR}, contre ${fmt(previous.n)} en ${previous.name}.</p>
<p class="note">Une faille est un défaut dans un logiciel, qu’une mise à jour corrige. Base européenne des vulnérabilités, relevé du ${date(world.jour, "long")}.</p>
${more("/failles/", "Suivre les failles")}</div>
<div class="annees"><h3>Failles publiées chaque mois</h3><ol>${yearsOf
        .map(
          ({ name, list, n }) =>
            `<li><span class="barres" aria-hidden="true">${list.map(([, v]) => `<i style="--part:${((100 * v) / tallest).toFixed(1)}%"></i>`).join("")}</span><b>${name}</b><span class="lu"> : </span><span>${fmt(n)}</span></li>`,
        )
        .join("")}</ol></div>`,
    ],
    [
      "exploitees",
      "Publiées ou exploitées",
      `<div class="texte"><h2><strong>${fmt(world.exploitees)}</strong> failles exploitées</h2>
<p class="chapeau">${left[0].nom} compte ${fmt(left[0].failles)} failles publiées et ${fmt(left[0].exploitees)} exploitées. ${riser.nom} en compte ${fmt(riser.failles)} et ${fmt(riser.exploitees)}.</p>
<p class="note">Exploitée : signalée en ${YEAR}, aux États-Unis ou dans l’Union européenne, comme utilisée par des pirates. Certaines sont plus anciennes. Logiciels en tête de l’un ou l’autre classement.</p>
${more("/methode/#failles", "Comment elles sont comptées")}</div>
<div class="pentes" style="--lignes:${shown.length}"><h3>Publiées</h3><h3>Exploitées</h3><ol>${left.map((x) => brand(x, x.failles)).join("")}</ol><svg viewBox="0 0 100 ${shown.length}" preserveAspectRatio="none" aria-hidden="true">${left
        .map((x, i) => {
          const [a, b] = [i + 0.5, right.indexOf(x) + 0.5];
          return `<path${x === riser ? ' class="vif"' : ""} d="M0 ${a}C50 ${a} 50 ${b} 100 ${b}"/>`;
        })
        .join(
          "",
        )}</svg><ol>${right.map((x) => brand(x, x.exploitees)).join("")}</ol></div>`,
    ],
    [
      "metabase",
      "La faille Metabase",
      `<div class="texte"><h2>Une faille, <span class="uni">${hit.length} fiches</span></h2>
<p class="chapeau">Metabase sert à analyser des données. Des pirates exploitaient sa faille avant le correctif du ${day(flaw.fixed)} : ${early.map((x) => esc(x.short || brief(x.name))).join(" et ")} étaient déjà touchés.</p>
<p class="note">${esc(slowest.short || brief(slowest.name))} a prévenu ses utilisateurs le ${day(slowest.date)}, pour une intrusion du ${day(dates(slowest)[0])}. ${figures[blamed.length]} fiches parlent de la faille, les autres seulement d’un accès à Metabase.</p>
${more("#fiches-metabase", `Voir les ${hit.length} fiches`)}</div>
${frise(
  `<span class="cle trait">Intrusion</span> <span class="cle point">Annonce</span> <span class="cle jour">Correctif</span>`,
  hit.map((x) => {
    const span = dates(x);
    return {
      name: esc(x.short || brief(x.name)),
      said: `${span ? `intrusion ${span[0] === span[1] ? `le ${day(span[0])}` : `du ${day(span[0])} au ${day(span[1])}`}, ` : ""}annonce le ${day(x.date)}`,
      days: [x.date],
      span,
    };
  }),
  ...margins(
    hit.flatMap((x) => [x.date, ...(dates(x) || [])]),
    5,
  ),
  "short",
  flaw.fixed,
)}`,
    ],
    [
      "gestes",
      "Les bons gestes",
      `<div class="texte"><h2>Que faire en cas <span class="uni">de fuite ?</span></h2>
<p class="chapeau">Les premiers gestes dépendent de la donnée qui a fuité.</p>
${choices(
  "Donnée qui a fuité",
  cases.map(
    ([id, name], i) =>
      `<button type="button" data-voir="${id}" aria-pressed="${!i}">${name}</button>`,
  ),
)}
<p class="note">Conseils de la CNIL, de Cybermalveillance.gouv.fr et des services publics, cités dans chaque guide. Victime d’une fraude ? ${link("https://17cyber.gouv.fr/", "17Cyber")} vous aide en ligne.</p></div>
<div class="volets">${cases
        .map(
          ([id, , title, steps, address, text]) =>
            `<div class="consignes" id="${id}"><h3>${title}</h3><ol>${steps.map(([what, how]) => `<li><b>${what}</b><p>${how}</p></li>`).join("")}</ol>${more(address, text)}</div>`,
        )
        .join("")}</div>`,
    ],
    [
      "vos-donnees",
      "Vos données",
      `<div class="texte"><h2>Et vos données ?</h2>
<p class="chapeau">Cherchez un organisme dont vous êtes client, ou gardez votre liste dans Mes services. Elle reste dans votre navigateur.</p>
<div class="sorties"><a class="action" href="/#registre">Chercher un organisme ${arrow}</a>${more(year, `Voir les ${fmt(total)} fiches`)}</div></div>
<div class="image"><canvas id="image" width="1080" height="1920" role="img" aria-label="Image à partager : l’empreinte de ${YEAR} et le nombre de fiches par niveau de risque" data-titre="L’empreinte|de ${YEAR}" data-total="${fmt(total)} fiches de fuites|de données en France" data-date="Registre arrêté au ${closed}" data-largeur="${width}"></canvas><a class="suite" id="telecharger" data-fichier="bilan-${YEAR}-donnees-exposees.png">Télécharger l’image ${icon("M12 4v11m-5-5 5 5 5-5M5 20h14")}</a></div>`,
    ],
  ];

  // Première scène de chaque chapitre.
  const chapters = {
    couverture: "Les fuites",
    rythme: "Les failles de sécurité",
    gestes: "Et maintenant",
  };
  const close = `<form method="dialog"><button class="rond" aria-label="Fermer">${icon("M6 6l12 12M18 6 6 18", 20)}</button></form>`,
    dialog = (id, title, body) =>
      `<dialog id="${id}" aria-labelledby="titre-${id}"><div class="fenetre"><div class="entete"><h2 id="titre-${id}">${title}</h2>${close}</div><div class="corps">${body}</div></div></dialog>`;
  const page = {
    title: `Bilan ${YEAR} des fuites de données en France`,
    description: `${total} fiches de fuites rendues publiques en ${YEAR} : données citées, secteurs, prestataires, sanctions de la CNIL et failles de sécurité.`,
    look: "bilan",
    content: `<h1 class="lu">Bilan ${YEAR} des fuites de données en France</h1>
<div class="outils"><button type="button" id="partager" hidden>${icon("M12 15V3m-5 5 5-5 5 5M5 12H4v8h16v-8h-1")}<span>Partager</span></button><a class="rond" href="/" aria-label="Quitter le bilan">${icon("M6 6l12 12M18 6 6 18", 22)}</a></div>
<svg class="lu" width="0" height="0" aria-hidden="true"><defs>${strokes}</defs></svg>
<div id="scenes">${scenes.map(([id, , content]) => `<section class="scene" id="${id}">${content}</section>`).join("\n")}</div>
<nav id="commandes" aria-label="Scènes du bilan" hidden><a class="sommaire" href="#sommaire">${icon("M4 6h16M4 12h16M4 18h10")}<span>Sommaire<span class="long"> et méthode</span></span></a>
<ol class="progres">${scenes.map(([id, name], i) => `<li${i && chapters[id] ? ' class="chapitre"' : ""}><a href="#${id}" aria-label="${i + 1}. ${name}" title="${name}"><span></span></a></li>`).join("")}</ol>
<span class="compteur" aria-hidden="true"><span id="actuelle">1</span> / ${scenes.length}</span>
<button type="button" class="rond" id="lecture" aria-label="Lecture automatique" aria-pressed="false"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4 20 12 7 20Z"/><path d="M6 5h4v14H6ZM14 5h4v14h-4Z"/></svg></button>
<button type="button" class="rond" id="precedente" aria-label="Scène précédente">${icon("M20 12H4m6-6-6 6 6 6", 20)}</button>
<button type="button" class="rond" id="suivante" aria-label="Scène suivante">${icon("M4 12h16m-6-6 6 6-6 6", 20)}${icon("M4 10a8 8 0 1 1 1 7M4 4v6h6", 20)}</button></nav>
${dialog(
  "sommaire",
  "Sommaire et méthode",
  `${scenes.map(([id, name], i) => `${chapters[id] ? `${i ? "</ol>" : ""}<h3>${chapters[id]}</h3><ol>` : ""}<li><a href="#${id}">${name}</a></li>`).join("")}</ol>
<h3 id="lire">Comment lire ces chiffres</h3>
<p>Ce bilan compte des fiches. Une fiche réunit parfois plusieurs organismes. À l’inverse, une même fuite peut avoir plusieurs fiches quand des organismes préviennent leurs clients sans nommer leur prestataire commun. Les fiches <a href="/methode/#a-confirmer">« À confirmer »</a> n’y figurent pas.</p>
<p>La scène des prestataires compte des fuites. Quand un organisme et son prestataire ont chacun une fiche, les deux comptent pour une, soit ${fmt(leaks)} fuites pour ${fmt(total)} fiches. Une fuite est passée par un prestataire quand une source dit que les données ont été prises chez lui, ou avec un accès obtenu par lui. Le compte reste approximatif, car des organismes ne parlent pas de leur prestataire, et plusieurs fiches au prestataire non nommé peuvent venir de la même fuite.</p>
<p>Le registre a ouvert le 21 décembre ${YEAR}. Plusieurs fuites du début de l’année attendent encore une source qui les confirme. Une courbe de nos fiches par mois montrerait surtout l’avancée de ce travail, donc nous n’en publions pas. Les courbes par mois de ce bilan viennent de la CNIL et de la base européenne des vulnérabilités.</p>
<p>Les failles sont celles publiées dans le monde du 1er janvier au ${date(world.jour, "long")}. Une hausse ne dit pas que les logiciels sont moins sûrs, car un logiciel très examiné a plus de failles publiées. <a href="/methode/#failles">Comment elles sont comptées</a></p>
<p>Le risque est une estimation faite à partir des données citées. Pour savoir si les vôtres ont été touchées, <a href="/#registre">cherchez un organisme</a>, puis suivez <a href="/guides/">le guide qui correspond</a>.</p>
<p>Pour citer ce bilan : « Données exposées, registre arrêté au ${closed} », avec un lien vers cette page. Pour une question ou une erreur, <a href="/contact/">écrivez-nous</a>.</p>
<p><button type="button" class="suite" id="imprimer" hidden>Imprimer le bilan</button></p>`,
)}
${dialog(
  "toutes",
  `${top.length} fuites au-delà du million`,
  `<p>Le nombre vient de l’organisme touché ou de l’administration responsable. Il compte, selon les cas, des personnes, des comptes, des fiches, des numéros de téléphone ou des réservations, et c’est parfois un maximum. Ces nombres ne s’additionnent donc pas.</p>
<ul>${top.map(({ x }) => listed(x)).join("")}</ul>
<p>D’autres fuites dépassent peut-être ce seuil, mais nous n’avons pas trouvé un tel nombre dans une annonce de l’organisme : ${elsewhere
    .map(find)
    .map((x) => `<a href="${href(x)}">${esc(x.name)}</a>`)
    .join(", ")}. Chaque fiche dit qui l’avance.</p>`,
)}
${dialog(
  "fiches-entrees",
  `${told} portes d’entrée connues`,
  `<p>Quand une source décrit plusieurs étapes, la première compte. Un mot de passe obtenu par hameçonnage est donc rangé avec les hameçonnages. Un vol de clé d’accès est rangé avec les comptes détournés.</p>
${entries.map(({ name, list }) => `<h3>${name} (${list.length})</h3><ul>${list.map(listed).join("")}</ul>`).join("")}`,
)}
${dialog(
  "lire-delais",
  "Comment lire ces délais",
  `<p>L’annonce est le jour où la fuite est devenue publique, par un message aux personnes touchées, un communiqué ou un article. La détection est le jour où l’organisme dit l’avoir découverte ou apprise, parfois par son prestataire. Quand l’intrusion a duré plusieurs jours, le délai part du premier.</p>
<p>Le calcul porte sur ${delays[0].list.length} fiches depuis l’intrusion et ${delays[1].list.length} depuis la détection. Ce ne sont pas les mêmes, donc les deux médianes ne se soustraient pas. Beaucoup de messages ne sont pas datés, et leurs fiches n’entrent pas dans le calcul.</p>
<p>Un organisme a 72 heures pour prévenir la CNIL d’une fuite qui présente un risque. Il ne doit prévenir les personnes que si ce risque est élevé, « dans les meilleurs délais », sans nombre de jours fixé. ${link("https://www.cnil.fr/fr/les-violations-de-donnees-personnelles", "Les règles expliquées par la CNIL")}</p>
${delays
  .map(
    ({ name, late }) =>
      `<h3>Plus de ${MONTH} jours depuis ${name}</h3><ul>${late.map(({ x, days }) => `<li><a href="${href(x)}"><span><b>${esc(brief(x.name))}</b> ${esc(x.title)}</span><b class="uni">${days} jours</b></a></li>`).join("")}</ul>`,
  )
  .join("")}`,
)}
${dialog(
  "fiches-deux-fois",
  `${twice.length} organismes touchés ${often}deux fois`,
  `<p>Le compte se fait sur le nom des fiches. Un organisme cité par la fiche d’un prestataire n’y figure pas s’il n’a pas deux fiches à son nom.</p>
<ul>${twice.map(({ list }) => list.map(listed).join("")).join("")}</ul>`,
)}
${dialog(
  "fiches-metabase",
  `${hit.length} fiches citent Metabase`,
  `<p>La faille porte le numéro ${link("https://euvd.enisa.europa.eu/vulnerability/" + flaw.cve, flaw.cve)}. Elle est notée 10 sur 10 et permettait de prendre le contrôle de l’outil sans mot de passe. Metabase a ${link("https://www.metabase.com/blog/security-update-6-aug-2026", `publié son correctif le ${date(flaw.fixed, "long")}`)}.</p>
<ul>${hit.map(listed).join("")}</ul>
<p>Toutes les fiches ne nomment pas la faille. ${link("https://doc.scalingo.com/security/bulletins/ssb-2026-004", "Le bulletin de Scalingo")} la confirme pour cet hébergeur.</p>`,
)}
${dialog(
  "tous-secteurs",
  `Fiches par secteur`,
  `<ul>${sectors.map(([name, n]) => `<li>${to(path("secteur", name), `<span>${esc(name)}</span><b>${fmt(n)}</b>`)}</li>`).join("")}</ul>`,
)}`,
  };
  // Espaces insécables : un « : » ne commence jamais une ligne.
  page.content = page.content
    .replace(/ (?=[?!»]|[:;] )/g, "\u00a0")
    .replaceAll("« ", "«\u00a0");
  return page;
}
