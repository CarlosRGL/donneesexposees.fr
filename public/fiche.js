import {
  esc,
  date,
  slug,
  badge,
  mark,
  sensitive,
  bySensitivity,
  labels,
  pictogram,
  doubt,
} from "./shared.js";
import { normalizar } from "./search.js";

// Espaces insécables : un « : » ne commence jamais une ligne.
const texte = (s) =>
  esc(s)
    .replace(/ (?=[:;?!»])/g, "\u00a0")
    .replaceAll("« ", "«\u00a0");
/** La note d'une fiche : paragraphes séparés par une ligne vide, **gras**, lignes « - » d'une liste. */
const recit = (note) =>
  note
    .split("\n\n")
    .map((bloc) => {
      const [phrases, ...lignes] = bloc
        .split("\n- ")
        .map((s) => texte(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"));
      return `<p>${phrases}</p>${lignes.length ? `<ul class="enumeration">${lignes.map((s) => `<li>${s}</li>`).join("")}</ul>` : ""}`;
    })
    .join("");

// Pictogrammes de 24 × 24 adaptés de brechas.es (MIT). La première règle qui correspond l'emporte.
const icons = [
  [
    /non precise/,
    "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM9.4 9.6a2.7 2.7 0 1 1 3.9 2.4c-.9.4-1.3 1-1.3 1.8M12 16.8h.01",
  ],
  [
    /piece d/,
    "M3 5h18v14H3ZM10.5 10.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM5.5 16q3-3.5 6 0M14.5 10H18M14.5 14H18",
  ],
  [
    /mot de passe|identifiant|jeton|cle d/,
    "M5 11h14v10H5ZM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2",
  ],
  [/carte|fidelite/, "M3 5h18v14H3ZM3 10h18M6.5 15H11"],
  [
    /iban|rib|bic|bancaire|transaction|sepa/,
    "M3.5 9.5 12 4l8.5 5.5ZM3.5 20h17M6 9.5V17m4-7.5V17m4-7.5V17m4-7.5V17",
  ],
  [
    /securite sociale/,
    "M12 3 3.5 6v5c0 5 4 9 8.5 10 4.5-1 8.5-5 8.5-10V6ZM12 8.5v7M8.5 12h7",
  ],
  [
    /sante|medical|handicap/,
    "M12 20.5C5 15.5 3 12.5 3 9a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 3.5-2 6.5-9 11.5Z",
  ],
  [/photo/, "M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z"],
  [
    /telephone/,
    "M8.5 2.5h7q1.5 0 1.5 1.5v16q0 1.5-1.5 1.5h-7Q7 21.5 7 20V4q0-1.5 1.5-1.5ZM11 18.5h2",
  ],
  [/mail|message/, "M3 5h18v14H3ZM3 6l9 7 9-7"],
  [
    /adresse postale|pays|lieu|localisation/,
    "M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-6h4v6",
  ],
  [
    /naissance|rendez/,
    "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4",
  ],
  [/emploi|professionnel|siret|scolaire/, "M4 8h16v11H4ZM9 8V5h6v3M4 13h16"],
  [/commande|reservation/, "M5 8h14l1 13H4ZM8.5 11V7a3.5 3.5 0 0 1 7 0v4"],
  [
    /identite|civilite|mineur|abonne|adhesion|client/,
    "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c0-9 16-9 16 0",
  ],
  [/./, "M6 3h8l4 4v14H6ZM14 3v4h4M9 12h6M9 16h6"],
];
const icon = (tag) =>
  `<svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${icons.find(([rule]) => rule.test(normalizar(tag)))[1]}"/></svg>`;

export const link = (url, text) =>
  `<a rel="noreferrer" href="${url}">${text} ↗</a>`;
const cnil = "https://www.cnil.fr/fr/";

const host = (u) => new URL(u).hostname.replace(/^www\./, "");
// Un prestataire peut avoir vingt clients sur Bonjour la fuite : une seule ligne, un lien par client.
const client = (u) =>
  decodeURIComponent(new URL(u).hash.slice(1)).replace(/-\d{4}-\d\d-\d\d$/, "");
const sources = (urls) => {
  const messages = urls.filter((u) => host(u) === "bonjourlafuite.eu.org");
  return urls
    .filter((u) => messages.length < 2 || !messages.slice(1).includes(u))
    .map((u) =>
      messages.length > 1 && u === messages[0]
        ? `<li>${host(u)}\u00a0: ${messages.map((m) => link(esc(m), esc(client(m)))).join(", ")}</li>`
        : `<li>${link(esc(u), esc(host(u)))}</li>`,
    )
    .join("");
};

// L'essentiel des conseils. Le dernier élément nomme le guide qui les détaille, voir scripts/guides.js.
const steps = [
  [
    /mot de passe/,
    "Mot de passe",
    "Changez-le, y compris sur les autres sites où vous l’avez réutilisé. Activez la double authentification quand elle est proposée.",
    ["mot-de-passe", "Le guide Mot de passe"],
  ],
  [
    /cle d|jeton/,
    "Clés d’accès",
    "Remplacez les clés et les jetons concernés, puis vérifiez les connexions récentes.",
  ],
  [
    /iban|\brib\b|bancaire|sepa|transaction/,
    "Coordonnées bancaires",
    "Prévenez votre banque, surveillez vos opérations et vérifiez la liste des créanciers autorisés dans votre banque en ligne. Faites opposition à tout prélèvement inconnu.",
    ["iban", "Le guide IBAN"],
  ],
  [
    /carte de paiement/,
    "Carte de paiement",
    "Contrôlez vos paiements et signalez à votre banque toute opération que vous ne reconnaissez pas.",
    ["carte-bancaire", "Le guide Carte bancaire"],
  ],
  [
    /piece d|documents/,
    "Pièce d’identité ou documents",
    "Si l’on vous parle d’un crédit ou d’un compte que vous n’avez pas ouvert, déposez plainte. Vous pouvez aussi consulter le fichier Ficoba, qui recense vos comptes bancaires, depuis votre espace sur impots.gouv.fr.",
    ["piece-d-identite", "Le guide Pièce d’identité"],
  ],
  [
    /securite sociale/,
    "Numéro de sécurité sociale",
    "Surveillez les remboursements de votre caisse et de votre mutuelle. Contactez-les en cas d’anomalie.",
    ["sante-securite-sociale", "Le guide Santé et sécurité sociale"],
  ],
  [
    /sante|medical/,
    "Données de santé",
    "Méfiez-vous d’un message ou d’un appel qui cite votre dossier. Rappelez l’établissement au numéro que vous connaissez déjà.",
    ["sante-securite-sociale", "Le guide Santé et sécurité sociale"],
  ],
  [
    /mineur/,
    "Données de mineurs",
    "Prévenez l’enfant et ses proches. Un escroc peut citer son nom ou son école pour paraître crédible.",
  ],
  [
    /fidelite/,
    "Carte de fidélité",
    "Vérifiez votre solde de points et signalez à l’enseigne toute utilisation que vous ne reconnaissez pas.",
  ],
  [
    /commande|reservation|facture/,
    "Commandes et réservations",
    "Un message qui cite votre achat ou votre séjour peut être faux. Vérifiez-le dans votre compte client, sans passer par ses liens.",
  ],
  [
    /non precise/,
    "Données non précisées",
    "Quand l’organisme ne détaille pas les données touchées, demandez-lui si les vôtres en font partie.",
  ],
  [
    /./,
    "Dans tous les cas",
    "Ne cliquez pas sur les liens d’un message inattendu et n’ouvrez pas ses pièces jointes. Tapez vous-même l’adresse du site officiel.",
    ["telephone-email-adresse", "Reconnaître un faux message"],
  ],
];
export function help(tags, title = "Que faire si vous êtes concerné") {
  const text = normalizar(tags.join(" "));
  return `<h2>${title}</h2><dl class="gestes">${steps
    .filter(([rule]) => rule.test(text))
    .map(
      ([, name, advice, guide]) =>
        `<div><dt>${name}</dt><dd>${advice}${guide ? ` <a href="/guides/${guide[0]}/">${guide[1]}</a>` : ""}</dd></div>`,
    )
    .join(
      "",
    )}</dl><p>Besoin d’aide ? ${link("https://17cyber.gouv.fr/", "17Cyber")}, le service de la police, de la gendarmerie et de Cybermalveillance.gouv.fr, vous guide en ligne. Voir aussi <a href="/guides/">tous nos guides</a> et ${link(cnil + "conseils-fuite-vol-donnees", "les conseils de la CNIL")}.</p>`;
}

// Courriers adaptés des modèles de la CNIL (articles 12, 15, 17 et 19 du RGPD).
const closing = `Je vous remercie de me répondre dans les meilleurs délais, et au plus tard un mois après la réception de cette demande (article 12.3 du RGPD). Sans réponse ou en cas de réponse incomplète, je pourrai saisir la CNIL d’une réclamation.

Je vous prie d’agréer, Madame, Monsieur, mes salutations distinguées.

[Prénom et nom]
[Adresse e-mail ou numéro de client connu de votre organisme]`;
const access = (x) => `Madame, Monsieur,

Je vous prie de m’indiquer si des données me concernant figurent dans vos fichiers. Si c’est le cas, je souhaite obtenir, en application de l’article 15 du règlement général sur la protection des données (RGPD) :
- une copie de ces données, en langage clair ;
- les objectifs de leur utilisation, leurs destinataires et leur durée de conservation ;
- leur origine, si je ne vous les ai pas fournies moi-même.

Merci de préciser si mes données font partie de celles touchées par l’incident de sécurité « ${x.name} », rendu public ${x.date.length > 7 ? "le " : "en "}${date(x.date, "long")}, et lesquelles.

${closing}`;
const erasure = `Madame, Monsieur,

Je n’utilise plus votre service et les données que vous détenez sur moi ne sont plus nécessaires. En application de l’article 17.1 du règlement général sur la protection des données (RGPD), je vous demande de les effacer de vos fichiers et de transmettre cette demande aux organismes auxquels vous les auriez communiquées (article 19 du RGPD).

Si la loi vous oblige à en conserver certaines, merci de m’indiquer lesquelles, pour quelle raison et pour combien de temps.

${closing}`;
const letter = (subject, text) =>
  `<div class="courrier"><p class="actions"><button data-copy aria-live="polite">Copier le courrier</button><a class="secondaire" href="mailto:?subject=${encodeURIComponent(subject)}&amp;body=${encodeURIComponent(text.replaceAll("\n", "\r\n"))}">Ouvrir dans ma messagerie</a></p><details><summary>Lire le courrier</summary><pre>${esc(text)}</pre></details></div>`;

// Secteurs et fiches sans courrier d'effacement : services publics, dossiers de santé, registres officiels.
const keeps = [
  "Administration",
  "Enseignement",
  "Emploi",
  "Santé",
  "ccijp-2026",
  "i-cad-2026",
];

/** Une liste longue, en colonnes. */
export const list = (rows) =>
  `<ul class="proches">${rows.map((y) => `<li><a href="/fuites/${slug(y)}/"><strong>${esc(y.name)}${y.recheck ? " " + doubt : ""}</strong><span><span class="trait">${esc(y.title || y.tags.slice(0, 2).join(", "))}</span></span><time>${date(y.date)}</time></a></li>`).join("")}</ul>`;
/** Quelques fiches en fin de page, une ligne de texte chacune. */
export const mentions = (rows) =>
  `<ul class="autres">${rows.map((y) => `<li><a href="/fuites/${slug(y)}/">${esc(y.name)}</a>${y.recheck ? " " + doubt : ""} · ${date(y.date, "long")} · ${texte(y.title || y.tags.slice(0, 2).join(", "))}</li>`).join("")}</ul>`;

/** `path(genre, nom)` donne l'adresse de la page d'une année, d'un secteur ou d'une donnée, si elle existe. */
export function detail(x, rows = [], path = () => "") {
  const sector = path("secteur", x.sector),
    year = path("annee", x.date.slice(0, 4)),
    linked = (text, url) =>
      url ? `<a href="${url}">${esc(text)}</a>` : esc(text),
    others = rows.filter((y) => y.name === x.name && y.id !== x.id),
    near = rows
      .filter((y) => y.sector === x.sector && y.name !== x.name)
      .slice(0, 5),
    tags = bySensitivity(x.tags),
    known = labels(x),
    provider = x.via && rows.find((y) => y.id === x.via),
    clients = rows.filter((y) => y.via === x.id),
    more = [
      year && `<a href="${year}">fuites de ${x.date.slice(0, 4)}</a>`,
      sector && `<a href="${sector}">fuites du secteur ${esc(x.sector)}</a>`,
    ].filter(Boolean);
  return `<article class="fiche"><a class="retour" href="/#liste">Retour au registre</a><div class="organisme"><strong>${mark(x)}${esc(x.name)}</strong>${
    known.length
      ? `<ul class="etiquettes">${known.map(([name, text, detail]) => `<li><a href="/methode/#etiquettes" title="${esc(detail)}">${pictogram(name)}${esc(text)}</a></li>`).join("")}</ul>`
      : ""
  }<span>${linked(x.sector, sector)} · ${date(x.date, "long")}</span></div><h1>${texte(x.title || x.name)}</h1>${
    x.recheck
      ? `<div class="doute">${doubt}<p>L’attaque est établie, mais aucun vol de données personnelles n’est confirmé à ce stade. Le risque reste indéterminé, et cette fiche ne compte pas dans les chiffres du registre.</p><p>Si la fuite est confirmée, la fiche sera mise à jour. <a href="/methode/#a-confirmer">Quand utilisons-nous cette étiquette\u00a0?</a></p></div>`
      : `<p class="niveau">Risque estimé ${badge(x)} <a href="/methode/#risque">Comment l’estimons-nous\u00a0?</a></p>`
  }
<h2>${texte(`${x.recheck ? "Cyberattaque" : "Fuite de données"} ${x.short || x.name} : ce qui s’est passé`)}</h2>${recit(x.note || "Fiche issue de l’IDDN. Les liens ont été contrôlés automatiquement. Le périmètre et les données restent à vérifier auprès de l’organisme.")}${x.also ? `<p>${x.also[1] ? "Ces organismes ont prévenu leurs" : "Cet organisme a prévenu ses"} clients, adhérents ou allocataires de cette fuite, par un message publié en ligne, cité par la presse ou reproduit par Bonjour la fuite\u00a0: ${x.also.map(esc).join(", ")}.</p>` : ""}${provider ? `<p>Le prestataire touché a sa propre fiche\u00a0: <a href="/fuites/${slug(provider)}/">${esc(provider.name)}</a>.</p>` : ""}${clients.length ? `<h3>Fiches des organismes clients</h3>${mentions(clients)}` : ""}
${
  x.recheck
    ? help(["à confirmer"], "Que faire en attendant")
    : `<h2>Données potentiellement exposées</h2>${
        x.tags.join() === "Données non précisées"
          ? '<div class="inconnues"><span aria-hidden="true">?</span><h3>Non précisées</h3><p>Les sources citées plus bas ne disent pas lesquelles ont été touchées.</p></div>'
          : `<ul class="donnees">${tags.map((t) => `<li${sensitive(t) ? ' class="sensible"' : ""}>${icon(t)}${linked(t, path("donnee", t))}</li>`).join("")}</ul>`
      }<p class="aide">${tags.some(sensitive) ? "Les données les plus sensibles sont en rouge, en tête de liste. " : ""}Être client, usager ou adhérent ne suffit pas à établir que vos données ont été touchées.</p>
${help(x.tags)}`
}
<section class="demande"><h2>Demandez ce que l’organisme détient sur vous</h2><p>Vous avez le droit de savoir quelles données il conserve sur vous, gratuitement. Vous pouvez aussi lui demander si elles ${x.recheck ? "ont été volées" : "font partie de la fuite"}. La réponse doit arriver sous un mois, ou trois si la demande est complexe.</p>${letter("Demande d’accès à mes données personnelles (article 15 du RGPD)", access(x))}<p class="aide">Envoyez-le au délégué à la protection des données (DPO). Son contact figure en général dans la politique de confidentialité du site. Si l’organisme est le prestataire d’un service que vous utilisez, écrivez plutôt à ce service. Gardez une copie\u00a0: sans réponse au bout d’un mois, vous pouvez ${link(cnil + "adresser-une-plainte", "saisir la CNIL")}.</p>${
    keeps.includes(x.sector) || keeps.includes(x.id)
      ? ""
      : `<h3>Vous n’utilisez plus ce service\u00a0?</h3><p>Demandez l’effacement de vos données. L’organisme peut garder celles que la loi l’oblige à conserver, comme les factures.</p>${letter("Demande d’effacement de mes données personnelles (article 17 du RGPD)", erasure)}`
  }<p class="aide">Courriers adaptés des modèles de la CNIL\u00a0: ${link(cnil + "modele/courrier/exercer-son-droit-dacces", "accès")}, ${link(cnil + "modele/courrier/supprimer-des-donnees-personnelles", "effacement")}.</p></section>
<h2>Sources</h2><ul class="sources">${sources(x.urls)}</ul><div class="suivre"><button class="secondaire" data-add="${esc(x.name)}"></button><p class="aide">Vous retrouverez ses fiches dans <a href="/#suivi">Mes services</a>. La liste reste dans ce navigateur.</p></div>${
    others.length
      ? `<h2>${others.length > 1 ? "Autres fiches" : "Autre fiche"} du même organisme</h2>${mentions(others)}`
      : ""
  }${near.length ? `<h2>Autres fuites du secteur ${esc(x.sector)}</h2>${mentions(near)}` : ""}<p class="aide">${x.published ? `Fiche publiée le ${date(x.published, "long")}. ` : ""}<a href="/contact/?fiche=/fuites/${slug(x)}/" rel="nofollow">Signaler une erreur dans cette fiche</a></p>${more.length ? `<p class="aide">Voir aussi les ${more.join(" et les ")}.</p>` : ""}</article>`;
}
