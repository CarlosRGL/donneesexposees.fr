import { charts } from "../public/editorial.js";
import {
  esc,
  date,
  group,
  sensitive,
  slugify,
  lower,
  fineTable,
  orgTable,
  link,
  pictogram,
  count,
  doubt,
  heading,
  split,
  tabs,
} from "../public/shared.js";
import { help, list } from "../public/fiche.js";
import { DAYS, form } from "./contact.js";
import { PATH as REVIEW, YEAR } from "./bilan.js";
import { anchor, sections, SOURCE } from "./pied.js";

// Qui valide les fiches et les guides : méthode, espace presse et llms.txt. L'éditeur légal est `editor`, plus bas.
export const team = "L’équipe de Données exposées";

// Une page de thème n'existe qu'à partir de trois fiches.
const MIN = 3;
const kinds = {
  annee: ["Par année", (x) => [x.date.slice(0, 4)]],
  secteur: ["Par secteur", (x) => [x.sector]],
  donnee: ["Par donnée sensible", (x) => x.tags.filter(sensitive)],
};
const label = (name) => name.replace("N°", "Numéro");
// Une fiche à confirmer figure dans les listes, mais elle est comptée à part.
const waiting = (rows) => {
  const n = rows.length - count(rows);
  return n
    ? ` ${n > 1 ? `${n} autres restent` : "Un autre reste"} à confirmer.`
    : "";
};
export function themes(rows) {
  return Object.entries(kinds).flatMap(([kind, [, keys]]) =>
    Object.entries(
      group(
        rows.flatMap((x) => keys(x).map((name) => ({ name, x }))),
        (y) => y.name,
      ),
    )
      .filter(([, found]) => count(found.map((y) => y.x)) >= MIN)
      .map(([name, found]) => ({
        kind,
        name,
        path: `/fuites/${kind}/${slugify(label(name))}/`,
        rows: found.map((y) => y.x),
      }))
      .sort((a, b) =>
        kind === "annee"
          ? b.name.localeCompare(a.name)
          : count(b.rows) - count(a.rows),
      ),
  );
}
export const browse = (all, current) =>
  `<h2>Parcourir le registre</h2><dl class="gestes themes">${Object.entries(
    kinds,
  )
    .map(([kind, [title]]) => {
      const found = all.filter((t) => t.kind === kind);
      return found.length
        ? `<div><dt>${title}</dt><dd><ul>${found.map((t) => `<li><a href="${t.path}"${t === current ? ' aria-current="page"' : ""}>${esc(t.name)} <small>${count(t.rows)}</small></a></li>`).join("")}</ul></dd></div>`
        : "";
    })
    .join(
      "",
    )}<div><dt>Bilan</dt><dd><a href="${REVIEW}">L’année ${YEAR}</a></dd></div></dl>`;
const warning =
    'Sélection non exhaustive. Une fiche ne prouve pas que vos données ont été touchées. <a href="/methode/">Notre méthode</a>',
  caveat = `<p class="aide">${warning}</p>`;

/** Une liste du registre, qu'app.js complète : ses onglets marchent déjà, la place de la recherche est gardée. */
export const listing = (lists, current, content) =>
  `<div class="liste" id="liste">${current === "registre" ? heading : ""}<div class="barre"><div class="tools attente">${tabs(lists, current)}</div></div><div id="results">${content}</div></div>`;

// L'entreprise ou l'institution se décide dans data/organismes.json.
const kindsOfOrgs = {
  entreprises: {
    title: "Entreprises et associations touchées par une fuite de données",
    summary:
      "entreprises, associations, fédérations sportives et mutuelles touchées en France, avec la date de chaque fuite et les données citées.",
    note: 'Entreprises, associations, fédérations sportives, mutuelles, syndicats et partis du registre. Les entreprises publiques, comme La Poste, en font partie. Les administrations et les établissements publics sont dans <a href="/institutions/">Institutions</a>.',
  },
  institutions: {
    title: "Institutions publiques touchées par une fuite de données",
    summary:
      "administrations, collectivités, hôpitaux et établissements publics touchés, avec la date de chaque fuite et les données citées.",
    note: 'Administrations, collectivités, hôpitaux, universités et autres établissements publics du registre. Les entreprises publiques, comme La Poste, sont dans <a href="/entreprises/">Entreprises</a>.',
  },
};
/** `kind` : « entreprises » ou « institutions ». */
export function organisms(kind, rows, all) {
  const lists = split(rows),
    { title, summary, note } = kindsOfOrgs[kind];
  return {
    title,
    description: `${count(lists[kind])} ${summary}`,
    content: `<div id="tete"><a class="retour" href="/">Accueil</a><h1>${title}</h1></div>${listing(lists, kind, orgTable(lists[kind]))}<p class="aide">${note} ${warning}</p><section class="cifras" id="parcourir">${browse(all)}</section>`,
  };
}

export function index(rows, all) {
  const byName = [...rows].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return {
    title: "Toutes les fuites de données, par organisme",
    description: `${count(rows)} incidents recensés en France, à parcourir par organisme, par secteur, par année ou par donnée sensible.`,
    content: `<article class="fiche"><a class="retour" href="/">Accueil</a><h1>Toutes les fuites de données, par organisme</h1><p>${count(rows)} incidents recensés.${waiting(rows)} Chaque fiche indique les données citées, les précautions à prendre et les sources.</p>${caveat}${browse(all)}<h2>De A à Z</h2>${list(byName)}</article>`,
  };
}

export function theme(t, all) {
  const n = count(t.rows),
    name = lower(label(t.name)),
    title =
      t.kind === "annee"
        ? `Fuites de données en ${name}`
        : `Fuites de données\u00a0: ${name}`,
    intro = {
      annee: `${n} incidents du registre ont été rendus publics en ${name}.`,
      secteur: `${n} incidents du registre concernent le secteur « ${t.name} ».`,
      donnee: `${n} incidents du registre citent la donnée « ${t.name} ».`,
    }[t.kind],
    cited = Object.entries(
      group(
        t.rows.flatMap((x) => x.tags),
        (tag) => tag,
      ),
    )
      .filter(([tag]) => tag !== t.name && tag !== "Données non précisées")
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 4)
      .map(([tag, found]) => `${lower(tag)} (${found.length})`)
      .join(", "),
    names = [...new Set(t.rows.map((x) => x.name))].slice(0, 4).join(", "),
    months =
      t.kind === "annee"
        ? Object.entries(group(t.rows, (x) => x.date.slice(0, 7)))
            .map(([key, found]) => {
              const month = date(key, "long");
              return `<h2>${month[0].toUpperCase() + month.slice(1)}</h2>${list(found)}`;
            })
            .join("")
        : `<h2>Les fiches</h2>${list(t.rows)}`;
  return {
    title,
    description: `${intro} Dernières fiches : ${names}.`,
    content: `<article class="fiche"><a class="retour" href="/fuites/">Toutes les fuites</a><h1>${esc(title)}</h1><p>${esc(intro)}${waiting(t.rows)}${cited ? ` ${t.kind === "donnee" ? "Souvent citées avec elle" : "Données les plus citées"} : ${esc(cited)}.` : ""}${t.kind === "annee" && t.name === YEAR ? ` <a href="${REVIEW}">Lire le bilan ${YEAR}</a>` : ""}</p>${caveat}${months}${t.kind === "donnee" ? help([t.name]) : ""}${browse(all, t)}</article>`,
  };
}

export const statistics = (national, yearly, rows) => ({
  title: "Statistiques des violations de données en France",
  description:
    "Notifications de violations de données reçues par la CNIL : évolution mensuelle, origines, secteurs et types de données les plus cités.",
  content:
    "<h1>Statistiques des violations de données en France</h1>" +
    charts(national, yearly, rows),
});

export const sanctions = (fines) => ({
  title: "Sanctions de la CNIL : décisions et montants",
  description: `${fines.length} décisions de la CNIL relatives à la protection des données, avec leur date et leur montant.`,
  content: `<div id="tete"><h1>Sanctions de la CNIL</h1><p>Décisions relatives à la protection des données, tous motifs confondus. Une sanction ne signifie pas nécessairement qu’une fuite a eu lieu.</p></div><div id="liste">${fineTable([...fines].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12))}</div>`,
});

export const method = {
  title: "Sources et méthode",
  description:
    "Comment un incident entre au registre, comment le risque est estimé et d’où viennent les statistiques et les sanctions.",
  content: `<article><h1>Sources et méthode</h1><p>Registre indépendant. Sélection non exhaustive, sans données personnelles issues des fuites.</p>
<h2>Incidents</h2><p>Un incident entre au registre s’il touche des personnes en France et si un organisme touché ou une autorité le confirme. Une revendication de pirates ne suffit pas.</p><p id="a-confirmer">L’étiquette ${doubt} signale une attaque établie, sans que l’on sache si des données personnelles ont été volées. L’organisme touché ou une autorité a confirmé l’attaque, ou deux médias l’ont constatée. Le risque reste alors indéterminé, et la fiche ne compte dans aucun chiffre du registre. Si le vol est confirmé, la fiche est mise à jour et l’étiquette disparaît. S’il est écarté, la fiche est retirée.</p><p>Chaque fiche liste ses sources : communiqué de l’organisme, autorité comme la CNIL, ou presse. Sans communiqué public, elle s’appuie sur la presse qui rapporte la confirmation, parfois sur un seul article. Si l’organisme a seulement écrit aux personnes touchées, elle cite ce message d’après la copie publiée par ${link("https://bonjourlafuite.eu.org/", "Bonjour la fuite")}. Nous ne voyons pas l’original. Les chiffres sont attribués à ceux qui les avancent. Quand les données touchées ne sont pas précisées, la fiche le signale. La date est en général celle où l’incident a été rendu public. Aucun fichier issu d’une fuite n’est ouvert ni téléchargé pour établir une fiche.</p><p id="ia">Un agent d’intelligence artificielle prépare les fiches et les guides à partir des sources citées. ${team} les valide avant leur publication. Si vous repérez une erreur, <a href="/contact/">signalez-la</a>.</p>
<h2 id="risque">Estimation du risque</h2><ul class="niveles"><li><span class="risk r3">Très élevé</span> pour la santé, les cartes de paiement ou les clés d’accès.</li><li><span class="risk r2">Élevé</span> notamment pour les mots de passe, les pièces d’identité ou les IBAN.</li><li><span class="risk r1">Modéré</span> pour les autres catégories renseignées.</li><li><span class="risk r0">Indéterminé</span> quand les données touchées ne sont pas précisées.</li></ul><p>Cette règle indicative retient le niveau maximal et ne mesure pas votre risque individuel.</p>
<h2 id="etiquettes">Pictogrammes</h2><p>Dans les listes et en haut des fiches, trois pictogrammes renseignent sur l’organisme touché. Ils ne changent pas le risque estimé.</p><ul class="pictogrammes"><li>${pictogram("cac40")}<span><strong>CAC 40</strong> : l’entreprise, ou le groupe auquel elle appartient, fait partie de l’indice dans sa composition de décembre 2026.</span></li><li>${pictogram("public")}<span><strong>Organisme public</strong> : une administration, une collectivité ou un établissement qui en dépend. Une <strong>entreprise publique</strong> a plus de la moitié de son capital détenue par l’État, une collectivité ou un autre organisme public.</span></li><li>${pictogram("milliard")}<span><strong>Plus d’un milliard d’euros</strong> : le chiffre d’affaires annuel de l’entreprise, ou du groupe dont elle porte le nom, dans le monde entier.</span></li></ul><p>Une entreprise sans pictogramme peut dépasser le milliard : nous ne l’affichons pas quand nous n’avons pas trouvé de chiffre public. L’étiquette « Nouvelle » signale une fuite rendue publique hier ou aujourd’hui.</p>
<h2 id="statistiques">Statistiques nationales</h2><p>Les chiffres viennent du fichier des notifications de violations de données que la CNIL publie sur data.gouv.fr. Une notification est une déclaration faite par un organisme. Un même incident peut en produire plusieurs, surtout quand il touche un sous-traitant. Dans l’extraction de juin 2026, la CNIL signale deux incidents de ce type à l’origine de 11 635 notifications. Ils expliquent vraisemblablement les pics de mars et de novembre 2025.</p><p>Le fichier ne nomme aucun organisme et donne le nombre de personnes touchées par tranches. Une notification peut citer plusieurs origines et plusieurs types de données, si bien que les pourcentages de ces deux graphiques dépassent 100 % au total. La part d’actes malveillants additionne les actes externes et internes.</p>
<h2 id="failles">Failles de sécurité</h2><p>Les chiffres de la page <a href="/failles/">Failles de sécurité</a> viennent de la ${link("https://euvd.enisa.europa.eu/", "base européenne des vulnérabilités")}, tenue par l’ENISA, l’agence de l’Union européenne pour la cybersécurité. Elle recense les failles publiées dans le monde sous un numéro CVE. Le site la consulte chaque jour. « En un an » désigne les 365 derniers jours.</p><p>Les failles d’un logiciel sont celles que la base attribue à son éditeur, ou au produit pour Chrome, Android et VMware. Linux désigne le noyau, commun à toutes les distributions. Pour WordPress, le site compte les failles numérotées par Patchstack, Wordfence et WPScan, qui touchent surtout des extensions et des thèmes. Pour Firefox, il compte celles numérotées par Mozilla, Thunderbird compris.</p><p>Une faille est dite exploitée quand elle figure dans la liste de la CISA, l’agence américaine de cybersécurité, ou dans celle de l’Union européenne. Elle compte à la date où elle est entrée dans la première des deux, même si elle a été publiée des années plus tôt.</p>
<h2>Sanctions</h2><p>Extrait adapté de ${link("https://sanstrace.fr/observatoire/", "SansTrace")}, sources CNIL et Légifrance, sous ${link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}. Les décisions et les incidents sont comptés séparément.</p>
<h2 id="vie-privee">Vie privée</h2><p>Les recherches et la sélection sont traitées dans votre navigateur. Toute personne ayant accès à ce profil peut voir la sélection. Ouvrir une fiche transmet son adresse au serveur. Les courriers proposés dans les fiches se copient ou s’ouvrent dans votre messagerie, sans passer par le serveur. Effacez votre liste dans Mes services. Si vous choisissez un thème différent de celui de votre appareil, ce choix est aussi gardé dans votre navigateur. Le site y garde enfin la page affichée en cas de coupure de connexion, la même pour tout le monde. Installer l’application n’envoie rien de plus au serveur.</p><p>Le site compte ses visites sans cookie. Vous pouvez <a href="/mentions-legales/#audience">refuser cette mesure</a>.</p><p>Le <a href="/contact/">formulaire de contact</a> envoie au serveur ce que vous écrivez. Si vous <a href="/connecter/">reliez votre assistant au registre</a>, le serveur reçoit aussi les recherches de cet assistant et ne les enregistre pas. Les <a href="/mentions-legales/#donnees">mentions légales</a> disent ce qui est conservé.</p></article>`,
};

// L'éditeur du site, aussi déclaré comme auteur des fiches dans les données structurées.
export const editor = {
  name: "Carlos RGL",
  url: "https://www.carlosrgl.com/fr",
};
// Registres d'autres pays, issus de brechas.es ou de son idée. Seules les mentions légales les citent.
const registries = [
  ["Brechas Argentina", "Argentine", "https://brechasar.com/"],
  ["Brechas México", "Mexique", "https://brechasmexico.com/"],
  ["Brechas Uruguay", "Uruguay", "https://brechasuy.com/"],
  ["Datenlecks Schweiz", "Suisse", "https://datenlecks.ch/"],
  ["Brechas Colombia", "Colombie", "https://brechas.co/"],
  ["Filtraciones EC", "Équateur", "https://filtraciones.ec/"],
  ["Brechas Guatemala", "Guatemala", "https://brechasgt.com/"],
  ["Esclusas", "Panama", "https://esclusas.org/"],
];
export const legal = {
  title: "Mentions légales",
  description:
    "Éditeur et hébergeur du site, contact pour une correction ou un droit de réponse, données personnelles, licences et crédits.",
  content: `<article><h1>Mentions légales</h1>
<h2>Éditeur</h2><p>Site édité à titre personnel par ${link(editor.url, editor.name)}, directeur de la publication. Il est gratuit et sans publicité.</p>
<h2>Hébergeur</h2><p>OVH SAS, 2 rue Kellermann, 59100 Roubaix, France. ${link("https://www.ovhcloud.com/fr/", "ovhcloud.com")}</p>
<h2>Corrections et droit de réponse</h2><p>Pour signaler une erreur ou demander un droit de réponse, utilisez le <a href="/contact/">formulaire de contact</a>.</p>
<h2 id="donnees">Données personnelles</h2><p>Le site n’a ni compte ni cookie. La liste Mes services, le choix du thème et la page affichée sans connexion restent dans votre navigateur. Le détail figure dans <a href="/methode/#vie-privee">Sources et méthode</a>.</p><p>Le formulaire de contact enregistre votre message et, si vous la donnez, votre adresse e-mail. Pour limiter les envois répétés, il garde votre adresse IP en mémoire une heure au plus, sans l’enregistrer. Carlos RGL, responsable du traitement, utilise votre message et votre adresse e-mail pour traiter votre demande. La base légale est son intérêt légitime à tenir un registre exact. Le message est stocké chez l’hébergeur et effacé du site au bout de ${DAYS} jours. L’éditeur en reçoit une copie par e-mail, avec votre adresse si vous l’avez donnée, et la supprime une fois votre demande traitée. Cette copie part de la messagerie d’OVHcloud, l’hébergeur du site.</p><p>Si vous <a href="/connecter/">reliez votre assistant au registre</a>, le serveur reçoit ses recherches et y répond sans les enregistrer. Pour limiter les requêtes répétées, il garde l’adresse IP d’où elles viennent en mémoire une minute au plus. Un assistant en ligne, comme Claude ou ChatGPT, utilise l’adresse de ses propres serveurs. Son éditeur traite votre conversation selon ses règles.</p><p>Vous pouvez demander à consulter, corriger ou effacer ces données, ou vous opposer à leur utilisation, par le même formulaire. En cas de désaccord, vous pouvez ${link("https://www.cnil.fr/fr/adresser-une-plainte", "saisir la CNIL")}.</p>
<h2 id="audience">Mesure d’audience</h2><p>Le site compte ses visites avec ${link("https://umami.is/", "Umami")}, un logiciel libre installé sur le même serveur, chez l’hébergeur. À chaque visite, il enregistre l’adresse de la page ouverte, le site d’où vous venez, votre navigateur, votre système, votre type d’appareil et une localisation approximative (pays, région, ville). Vos recherches et votre liste Mes services ne sont jamais envoyées.</p><p>Le site efface la fin de votre adresse IP avant de la transmettre à Umami, qui ne l’enregistre pas. Umami s’en sert, avec votre navigateur, pour calculer un identifiant propre à ce site et renouvelé chaque mois. Carlos RGL utilise ces statistiques pour connaître la fréquentation du site, ce qui constitue son intérêt légitime. Il ne les transmet à personne. Elles sont effacées au bout de 25 mois.</p><p>Vous pouvez refuser cette mesure dans ce navigateur. Elle est aussi désactivée si votre navigateur envoie le signal « Do Not Track » ou « Global Privacy Control ».</p><p><button data-visites hidden></button></p>
<h2 id="licences">Code source et licences</h2><p>Le ${link(SOURCE, "code source du site")} est public, sous licence MIT. Vous pouvez le reprendre et le modifier.</p><p>Les fiches sont sous licence ${link("https://creativecommons.org/licenses/by/4.0/deed.fr", "CC BY 4.0")}. Vous pouvez les copier, les modifier et les publier, même à des fins commerciales, si vous citez « Données exposées » avec un lien vers la fiche ou vers le site, donnez le lien de la licence et signalez vos modifications. Cette licence ne couvre ni les articles cités, ni les noms et les logos des organismes.</p>
<h2>Crédits</h2><p>Site inspiré de ${link("https://brechas.es/", "brechas.es")}, de Miguel Ángel Durán (midudev). Le menu, l’application à installer, les listes, la recherche, la présentation des fiches, la page des failles de sécurité, celle qui explique comment connecter un assistant, les graphiques, les pictogrammes, le pied de page et l’empreinte du logo sont adaptés de son code, sous <a href="/LICENSE-midudev.txt">licence MIT</a>.</p><p>Des registres d’autres pays viennent aussi de brechas.es ou de son idée&nbsp;: ${registries
    .map(([name, country, url]) => `${link(url, name)} (${country})`)
    .join(
      ", ",
    )}.</p><p>Les <a href="/OFL.txt">polices</a> sont sous licence OFL. Les logos des organismes et des logiciels appartiennent à leurs titulaires et servent à les identifier. Ceux des logiciels viennent de ${link("https://simpleicons.org/", "Simple Icons")}.</p></article>`,
};

export const contact = {
  title: "Contact",
  description:
    "Signaler une erreur dans une fiche, demander un droit de réponse ou indiquer une fuite absente du registre.",
  content: `<article><h1>Contact</h1><p>Signalez une erreur dans une fiche, demandez un droit de réponse ou indiquez une fuite absente du registre.</p>${form()}<p class="aide">Le message est effacé du site au bout de ${DAYS} jours. <a href="/mentions-legales/#donnees">Vos données</a></p></article>`,
};

/** Toutes les pages, sauf les fiches : elles sont dans « Fuites de A à Z ». Les rubriques sont celles du pied de
    page. `guides` : le nom et l'adresse de chaque guide. */
export const plan = (all, guides) => {
  const links = (items) =>
      `<ul>${items.map((item) => `<li>${anchor(item)}</li>`).join("")}</ul>`,
    under = {
      "/guides/": links(guides),
      "/fuites/": `<ul>${Object.entries(kinds)
        .map(
          ([kind, [title]]) =>
            `<li>${title}${links(all.filter((t) => t.kind === kind).map((t) => [esc(t.name), t.path]))}</li>`,
        )
        .join("")}</ul>`,
    };
  return {
    title: "Plan du site",
    description:
      "Toutes les pages du site : le registre par organisme, par année, par secteur et par donnée, les guides, les statistiques et la méthode.",
    content: `<article class="plan"><h1>Plan du site</h1>${sections
      .map(
        ([title, items]) =>
          `<h2>${title}</h2><ul>${items.map((item) => `<li>${anchor(item)}${under[item[1]] || ""}</li>`).join("")}</ul>`,
      )
      .join("")}</article>`,
  };
};

// Affichée par le service worker (public/sw.js) à l'adresse demandée : le lien vide y retourne.
export const offline = {
  title: "Connexion impossible",
  description: "Le registre se consulte avec une connexion à internet.",
  content: `<article id="hors-ligne"><h1>Connexion impossible</h1><p>La page n’a pas pu être chargée. Vérifiez votre connexion à internet, puis réessayez.</p><p>Si d’autres sites s’ouvrent normalement, le problème vient sans doute du nôtre. Revenez dans quelques minutes.</p><p><a class="bouton" href="">Réessayer</a></p></article>`,
  listed: false,
};

export const received = {
  title: "Message enregistré",
  description: "Votre message a bien été enregistré.",
  content: `<article><h1>Message enregistré</h1><p>Si vous avez laissé une adresse e-mail, la réponse arrivera à cette adresse.</p><p><a href="/">Retour au registre</a></p></article>`,
  listed: false,
};
