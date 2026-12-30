import { esc, date } from "../public/shared.js";
import { link, mentions } from "../public/fiche.js";
import { normalizar } from "../public/search.js";

// Chaque consigne, délai ou numéro vient d'une page citée en bas du guide.
// Après relecture de ces pages, mettre à jour CHECKED.
export const CHECKED = "2026-12-28";
const PUBLISHED = "2026-12-28";
const cnil = "https://www.cnil.fr/fr/",
  cyber = "https://www.cybermalveillance.gouv.fr/tous-nos-contenus/",
  service = "https://www.service-public.gouv.fr/particuliers/vosdroits/";
const pages = {
  fuite: [
    "CNIL, fuite ou vol de données : que pouvez-vous faire ?",
    cnil + "conseils-fuite-vol-donnees",
  ],
  iban: [
    "CNIL, fuite de données et vol de votre IBAN",
    cnil +
      "fuite-de-donnees-sur-internet-et-vol-de-votre-iban-comment-vous-proteger-si-vous-etes-concerne",
  ],
  indemnite: [
    "CNIL, dans quels cas peut-on être indemnisé ?",
    cnil + "violations-de-donnees-personnelles-cas-indemnite",
  ],
  passe: [
    "CNIL, conseils pour un bon mot de passe",
    cnil + "les-conseils-de-la-cnil-pour-un-bon-mot-de-passe",
  ],
  violation: [
    "Cybermalveillance.gouv.fr, violation ou fuite de données",
    cyber + "fiches-reflexes/que-faire-en-cas-de-fuite-de-donnees-personnelles",
  ],
  etapes: [
    "Cybermalveillance.gouv.fr et CNIL, que faire en 3 étapes clés (PDF)",
    "https://www.cybermalveillance.gouv.fr/medias/2026/06/violationdedonnees.pdf",
  ],
  mdp: [
    "Cybermalveillance.gouv.fr, bien gérer ses mots de passe",
    cyber + "bonnes-pratiques/mots-de-passe",
  ],
  compte: [
    "Cybermalveillance.gouv.fr, piratage de compte",
    cyber + "fiches-reflexes/piratage-de-compte",
  ],
  usurpation: [
    "Cybermalveillance.gouv.fr, usurpation d’identité",
    cyber + "fiches-reflexes/usurpation-identite-que-faire",
  ],
  hameconnage: [
    "Cybermalveillance.gouv.fr, hameçonnage",
    cyber + "fiches-reflexes/hameconnage-phishing",
  ],
  telephone: [
    "Cybermalveillance.gouv.fr, spam téléphonique",
    cyber + "fiches-reflexes/spam-telephonique",
  ],
  prelevement: ["Service-public, prélèvement bancaire", service + "F20752"],
  carte: [
    "Service-public, fraude à la carte bancaire",
    service + "F35460/0_0_0",
  ],
  perceval: [
    "Service-public, signaler une fraude à la carte (Perceval)",
    service + "R46526",
  ],
  banque: [
    "Banque de France, votre identité a été usurpée (PDF)",
    "https://www.banque-france.fr/system/files/2025-02/Flyer_usurpation_identite.pdf",
  ],
  masecurite: [
    "Ma Sécurité, usurpation d’identité : comment l’éviter ?",
    "https://www.masecurite.interieur.gouv.fr/fr/fiches-pratiques/numerique/usurpation-identite",
  ],
  ameli: [
    "Assurance Maladie, reconnaître un message frauduleux",
    "https://www.ameli.fr/assure/droits-demarches/principes/attention-courrier-appels-courriels-sms-frauduleux",
  ],
};
// Garde ensemble les guillemets, la ponctuation double, les numéros et les heures.
const bind = (html) =>
  html.replace(/(?<=«) | (?=[»?:;!])|(?<=\d) (?=\d|h\b)/g, "\u00a0");
const guide = (slug, text) => `<a href="/guides/${slug}/">${text}</a>`;
const complaint =
  "Allez au commissariat ou à la gendarmerie avec vos preuves : messages, captures d’écran, adresses de sites.";

export const guides = [
  {
    slug: "mot-de-passe",
    description:
      "Votre mot de passe figure dans une fuite de données ? Où le changer d’abord, comment en choisir un autre et que faire si un compte a été piraté.",
    name: "Mot de passe",
    title: "Mot de passe dans une fuite de données : que faire ?",
    summary:
      "Le changer partout où il a servi, en commençant par la messagerie.",
    rule: /mot de passe/,
    intro:
      "Si vous utilisiez ce mot de passe sur plusieurs sites, tous ces comptes peuvent être piratés.",
    now: [
      [
        "Changez-le tout de suite",
        "Faites-le sur le site touché et partout où vous l’avez réutilisé. N’attendez pas que la fuite soit confirmée.",
      ],
      [
        "Commencez par votre messagerie principale",
        "Continuez avec les impôts, la banque et les sites marchands.",
      ],
      [
        "Choisissez un mot de passe différent pour chaque compte",
        "Comptez au moins 12 caractères, avec des majuscules, des minuscules, des chiffres et des signes. Un gestionnaire de mots de passe les retient à votre place. Cybermalveillance.gouv.fr cite KeePassXC, gratuit et en français.",
      ],
      [
        "Activez la double authentification",
        "Le site demande alors une confirmation en plus du mot de passe, par exemple un code reçu sur votre téléphone.",
      ],
    ],
    after: "Si un compte a été piraté",
    used: [
      [
        "Vous ne pouvez plus vous connecter",
        "Signalez le piratage au service et demandez la réinitialisation du mot de passe.",
      ],
      [
        "Vérifiez les coordonnées de récupération",
        "Faites une capture d’écran des numéros et des adresses e-mail inconnus, puis supprimez-les. Sur une messagerie, cherchez aussi les redirections et les règles de filtrage que vous n’avez pas créées.",
      ],
      [
        "Déconnectez les appareils inconnus",
        "Sans cela, le pirate peut rester connecté même après le changement de mot de passe.",
      ],
      [
        "Prévenez vos contacts et votre banque",
        "Le pirate peut écrire à vos proches en votre nom. Si le compte contenait vos coordonnées bancaires, la banque doit le savoir tout de suite.",
      ],
      ["Portez plainte si vous avez subi un préjudice", complaint],
    ],
    sources: ["mdp", "passe", "fuite", "etapes", "compte"],
  },
  {
    slug: "iban",
    description:
      "Votre IBAN a fuité ? Prévenez votre banque, surveillez les prélèvements et contestez ceux que vous ne reconnaissez pas : démarches et délais.",
    name: "IBAN",
    title: "IBAN dans une fuite de données : que faire ?",
    summary:
      "Prévenir la banque, surveiller les prélèvements et contester ceux que vous ne reconnaissez pas.",
    rule: /iban|\brib\b|bancaire|sepa/,
    intro:
      "Avec votre IBAN, un escroc peut tenter un prélèvement sur votre compte ou souscrire un abonnement que vous paierez.",
    now: [
      [
        "Prévenez votre banque",
        "Elle peut placer le compte sous vigilance renforcée. Demandez-lui si vous pouvez créer une « liste blanche » : seuls les créanciers que vous choisissez pourront alors faire des prélèvements.",
      ],
      [
        "Surveillez vos opérations",
        "Vérifiez aussi la liste des créanciers autorisés dans votre banque en ligne, et activez les notifications de paiement si elles existent. Ne signez pas de mandat de prélèvement dont vous doutez.",
      ],
      [
        "Méfiez-vous d’un faux conseiller bancaire",
        "Il peut citer votre IBAN pour vous mettre en confiance et vous presser de confirmer un paiement. Appelez vous-même votre conseiller, au numéro inscrit sur vos relevés.",
      ],
      [
        "Réagissez si votre téléphone perd le réseau",
        "Avec vos données personnelles, un escroc peut demander à votre opérateur une nouvelle carte SIM et recevoir vos codes à votre place. Contactez vite l’opérateur si la coupure n’a pas d’explication.",
      ],
    ],
    after: "Si un prélèvement inconnu est passé",
    used: [
      [
        "Contestez-le par écrit auprès de votre banque",
        "Utilisez la messagerie ou le formulaire de votre espace client, ou une lettre recommandée. Gardez la preuve et la date de l’envoi. Demandez aussi la suppression de l’autorisation de prélèvement.",
      ],
      [
        "Respectez le délai",
        "Vous avez 13 mois après le débit pour un prélèvement que vous n’avez pas autorisé, ou 70 jours si la banque du bénéficiaire est hors de l’Espace économique européen. Pour un prélèvement autorisé, le délai est de 8 semaines.",
      ],
      [
        "Vérifiez le remboursement",
        "Pour un prélèvement non autorisé, la banque doit rendre la somme au plus tard à la fin du premier jour ouvrable après votre demande. Elle rembourse aussi les frais qu’il a entraînés.",
      ],
      [
        "En cas de désaccord",
        "Faites appel au médiateur bancaire. Si sa réponse ne vous convient pas, vous avez cinq ans après l’opération pour aller devant la justice civile.",
      ],
      ["Portez plainte", complaint],
    ],
    sources: ["iban", "violation", "etapes", "prelevement"],
  },
  {
    slug: "carte-bancaire",
    description:
      "Les données de votre carte bancaire ont fuité ? Comment faire opposition, signaler un paiement frauduleux et demander son remboursement.",
    name: "Carte bancaire",
    title: "Carte bancaire dans une fuite de données : que faire ?",
    summary:
      "Faire opposition, signaler la fraude et demander le remboursement.",
    rule: /carte de paiement/,
    intro:
      "Avec les données de votre carte, un escroc peut payer en ligne alors que vous l’avez toujours en main.",
    now: [
      [
        "Faites opposition si les données de la carte ont été volées",
        "Contactez votre banque ou appelez le 0 892 705 705, ouvert jour et nuit. L’appel est payant. Selon les banques, l’opposition peut l’être aussi.",
      ],
      [
        "Surveillez vos paiements",
        "Un achat en ligne inconnu ou un code de confirmation que vous n’avez pas demandé doit vous alerter.",
      ],
      [
        "Ne donnez ni code ni carte",
        "Un faux service antifraude peut vous appeler pour vous faire valider une opération. Un faux coursier peut même venir chercher la carte et son code secret.",
      ],
      [
        "Supprimez les cartes enregistrées sur les sites marchands",
        "Cybermalveillance.gouv.fr conseille de ne pas y laisser ses coordonnées de carte.",
      ],
    ],
    after: "Si un paiement frauduleux est passé",
    used: [
      [
        "Faites opposition au plus vite",
        "Si vous tardez, la banque peut refuser de vous rembourser.",
      ],
      [
        "Déclarez la fraude",
        `Le service gratuit ${link(pages.perceval[1], "Perceval")} prend les signalements en ligne. Il faut être majeur, avoir toujours la carte et avoir déjà fait opposition. Vous pouvez aussi porter plainte. Dans les deux cas, transmettez le récépissé à votre banque.`,
      ],
      [
        "Demandez le remboursement",
        "La banque doit rendre les sommes et les agios au plus tard à la fin du premier jour ouvrable après votre contestation. Le paiement doit dater de moins de 13 mois, ou de 70 jours s’il a été fait hors de l’Espace économique européen.",
      ],
      [
        "En cas de désaccord",
        "Saisissez le médiateur bancaire, puis la justice si le litige continue.",
      ],
    ],
    sources: ["carte", "perceval", "violation", "usurpation"],
  },
  {
    slug: "piece-d-identite",
    description:
      "Votre pièce d’identité a fuité ? Comment repérer une usurpation d’identité, vérifier les comptes ouverts à votre nom et porter plainte.",
    name: "Pièce d’identité",
    title: "Pièce d’identité dans une fuite de données : que faire ?",
    summary:
      "Repérer une usurpation, vérifier les comptes et les crédits ouverts à votre nom.",
    rule: /piece d|documents/,
    intro:
      "Avec des papiers à votre nom, un escroc peut chercher à ouvrir un compte bancaire ou une ligne téléphonique, à souscrire un crédit ou à louer une voiture.",
    now: [
      [
        "Repérez les premiers signes d’usurpation",
        "Les victimes découvrent souvent l’usurpation après coup. Méfiez-vous d’un courrier inattendu, d’une demande de crédit inconnue, d’un contrat que vous n’avez pas signé ou d’une activité inhabituelle sur vos comptes en ligne.",
      ],
      [
        "Vérifiez qui vous demande vos papiers",
        "N’envoyez ni pièce d’identité, ni fiche de paie, ni avis d’imposition, ni RIB à quelqu’un dont vous n’êtes pas certain.",
      ],
      [
        "Marquez les prochaines copies de vos papiers",
        `Écrivez dessus le motif, la date et le destinataire. Le service public ${link("https://filigrane.beta.gouv.fr/", "Filigrane Facile")} le fait en ligne. France Identité permet aussi de créer un justificatif à usage unique.`,
      ],
    ],
    after: "Si votre identité a été usurpée",
    used: [
      [
        "Portez plainte pour chaque fait",
        "Gardez les preuves et une copie de chaque plainte, pour vos démarches auprès des banques et des administrations. L’association France Victimes vous accompagne gratuitement au 116 006, tous les jours de 9 h à 19 h.",
      ],
      ["Prévenez toutes vos banques", "Elles pourront surveiller vos comptes."],
      [
        "Cherchez les comptes ouverts à votre nom",
        "Le fichier Ficoba les recense. Faites la demande sur impots.gouv.fr, dans votre espace particulier, rubrique « Autres services ».",
      ],
      [
        "Vérifiez si vous êtes fiché à la Banque de France",
        `La demande se fait ${link("https://accueil.banque-france.fr/index.html#/accueil", "en ligne")}, par courrier ou au guichet, sur rendez-vous au 3414. Recommencez régulièrement, car il n’existe pas d’inscription préventive. Si vous êtes fiché à tort, envoyez une lettre signée, la copie de votre plainte et celle de votre pièce d’identité.`,
      ],
      [
        "Faites annuler et renouveler les pièces utilisées",
        "Cybermalveillance.gouv.fr le conseille pour celles dont les escrocs se sont servis.",
      ],
      [
        "Répondez aux organismes qui vous mettent en cause",
        "Envoyez-leur une attestation sur l’honneur disant que vous n’êtes pas l’auteur des faits, avec une copie de la plainte.",
      ],
    ],
    sources: ["usurpation", "banque", "etapes", "fuite", "masecurite"],
  },
  {
    slug: "sante-securite-sociale",
    description:
      "Vos données de santé ou votre numéro de sécurité sociale ont fuité ? Comment reconnaître un faux message de l’Assurance Maladie et protéger votre compte.",
    name: "Santé et sécurité sociale",
    short: "Santé",
    title: "Données de santé ou numéro de Sécu : que faire ?",
    summary: "Reconnaître un faux message de l’Assurance Maladie.",
    rule: /securite sociale|sante|medical/,
    intro:
      "Un escroc peut se servir de ces données pour rendre crédible un faux message de la sécurité sociale.",
    now: [
      [
        "Reconnaissez un faux message",
        "L’Assurance Maladie ne demande jamais votre mot de passe ameli, des informations médicales, vos coordonnées bancaires complètes ou votre numéro de carte bancaire. Ses SMS viennent tous du 38 663 et commencent par « ASSURANCE MALADIE ».",
      ],
      [
        "Vérifiez qui vous appelle",
        "Demandez à l’interlocuteur votre dernier remboursement : un vrai conseiller peut le voir. L’Assurance Maladie appelle depuis le 3646, ou le 01 78 85 70 03 pour son service sophia.",
      ],
      [
        "Surveillez vos remboursements",
        "L’Assurance Maladie peut vous envoyer un e-mail quand elle a fait un versement dans les 15 derniers jours. Regardez aussi l’activité de votre compte ameli.",
      ],
      [
        "Protégez votre compte ameli",
        "Choisissez un mot de passe qui ne sert nulle part ailleurs et suivez la connexion en deux étapes.",
      ],
    ],
    after: "Si vos données circulent ou ont servi",
    used: [
      [
        "Vous avez donné vos identifiants ameli",
        "Appelez le 3646. Votre caisse ferme le compte le temps de le réactiver avec un nouveau mot de passe.",
      ],
      [
        "Vos données sont publiées en ligne",
        `Demandez leur suppression à la plateforme, et leur retrait aux moteurs de recherche. Si elles sont toujours accessibles un mois après, vous pouvez ${link(cnil + "adresser-une-plainte", "saisir la CNIL")}.`,
      ],
      ["Portez plainte", complaint],
    ],
    sources: ["ameli", "fuite", "etapes", "violation"],
  },
  {
    slug: "telephone-email-adresse",
    description:
      "Votre téléphone, votre e-mail ou votre adresse a fuité ? Comment reconnaître les faux messages et les faux appels, et où les signaler.",
    name: "Téléphone, e-mail, adresse",
    short: "Coordonnées",
    title: "Téléphone, e-mail ou adresse dans une fuite : que faire ?",
    summary: "Déjouer les faux messages et les faux appels, et les signaler.",
    rule: /telephone|e-mail|adresse postale/,
    intro:
      "Le principal risque est un faux message ou un faux appel, rendu crédible par ce que l’escroc sait de vous.",
    now: [
      [
        "N’ouvrez ni lien ni pièce jointe d’un message inattendu",
        "Tapez vous-même l’adresse du site officiel pour accéder à votre compte.",
      ],
      [
        "Vérifiez auprès de l’organisme",
        "Contactez-le à ses coordonnées officielles, surtout si l’on vous presse de répondre.",
      ],
      [
        "Ne donnez aucune information sensible",
        "Refusez de communiquer un code, un mot de passe, un numéro de carte bancaire ou une copie de pièce d’identité par message ou par téléphone.",
      ],
      [
        "Ne rappelez pas un numéro surtaxé ou étranger inconnu",
        "Un appel manqué sans message peut servir à vous faire payer la communication.",
      ],
      [
        "Signalez et bloquez l’expéditeur",
        `Transférez les SMS et signalez les appels au ${link("https://www.33700.fr/", "33700")}, puis bloquez le numéro. Pour un e-mail, utilisez ${link("https://www.signal-spam.fr/", "Signal Spam")}. Pour un faux site, ${link("https://phishing-initiative.eu/contrib/", "Phishing Initiative")}.`,
      ],
    ],
    after: "Si vous avez répondu à un escroc",
    used: [
      [
        "Vous avez donné vos données bancaires",
        `Faites opposition immédiatement auprès de votre banque. Voir les guides ${guide("carte-bancaire", "Carte bancaire")} et ${guide("iban", "IBAN")}.`,
      ],
      [
        "Vous avez donné un mot de passe",
        `Changez-le sur le site concerné et partout où il a servi. Voir le guide ${guide("mot-de-passe", "Mot de passe")}.`,
      ],
      [
        "Portez plainte en cas de débit frauduleux ou d’usurpation",
        "Gardez le message reçu et vos autres preuves. Vous pouvez aller au commissariat, à la gendarmerie, ou écrire au procureur de la République.",
      ],
    ],
    sources: ["violation", "hameconnage", "telephone", "fuite"],
  },
];

/** Les gestes valables quelle que soit la donnée. */
export const always = [
  [
    "Lisez le message de l’organisme et gardez-le",
    "Il indique les données qui ont pu fuiter et pourra vous servir plus tard.",
  ],
  [
    "Demandez si vous êtes concerné",
    `La CNIL ne peut pas vous le dire, mais l’organisme le peut. <a href="/fuites/">Chaque fiche du registre</a> propose un courrier prêt à envoyer. La CNIL déconseille les sites qui prétendent vérifier si vos données ont fuité.`,
  ],
  [
    "Méfiez-vous des messages qui citent vos données",
    `Le guide ${guide("telephone-email-adresse", "Téléphone, e-mail, adresse")} explique comment repérer un faux conseiller bancaire, un faux livreur ou un faux service public.`,
  ],
  [
    "Sécurisez le compte touché",
    `Changez son ${guide("mot-de-passe", "mot de passe")} s’il a été compromis et activez la double authentification.`,
  ],
  [
    "Restez attentif dans la durée",
    "Surveillez vos comptes bancaires et vos comptes en ligne. La CNIL conseille de rester vigilant à long terme.",
  ],
];

const steps = (items) =>
  `<ol class="etapes">${items.map(([title, text]) => `<li><div><h3>${title}</h3><p>${text}</p></div></li>`).join("")}</ol>`;
const cited = (names) =>
  `<h2>Sources</h2><ul class="sources">${names.map((name) => `<li>${link(pages[name][1], pages[name][0])}</li>`).join("")}</ul><p class="aide">Sources relues le ${date(CHECKED, "long")}. <a href="/contact/">Signaler une erreur dans ce guide</a></p>`;
// Numéros et horaires : fiche « hameçonnage », ajoutée aux sources de chaque guide.
const support = `<h2>Se faire aider</h2><dl class="gestes"><div><dt>${link("https://17cyber.gouv.fr/", "17Cyber")}</dt><dd>Assistance en ligne de la police, de la gendarmerie et de Cybermalveillance.gouv.fr.</dd></div><div><dt>116 006</dt><dd>France Victimes, tous les jours de 9 h à 19 h. Gratuit.</dd></div><div><dt>0 805 805 817</dt><dd>Info Escroqueries, du lundi au vendredi de 9 h à 18 h 30. Gratuit.</dd></div></dl>`;
export const matching = (g, rows) =>
  rows.filter((x) => x.tags.some((tag) => g.rule.test(normalizar(tag))));
const cards = (items, rows) =>
  `<ul class="proches guides">${items
    .map((g) => {
      const n = matching(g, rows).length;
      return `<li><a href="/guides/${g.slug}/"><strong>${g.name}</strong><span>${g.summary}</span>${n ? `<small>${n} fiche${n > 1 ? "s" : ""}</small>` : ""}</a></li>`;
    })
    .join("")}</ul>`;

export const guidesIndex = (rows) => ({
  title: "Que faire si vos données ont fuité ?",
  description:
    "Mot de passe, IBAN, carte bancaire, pièce d’identité, santé : les gestes à faire après une fuite de données, d’après la CNIL et les services publics.",
  content:
    bind(`<article class="fiche"><h1>Que faire si vos données ont fuité ?</h1><p>L’organisme touché doit vous prévenir si la fuite vous expose à un risque. Recevoir ce message ne veut pas dire que vos données ont déjà servi à une fraude.</p><h2>Quelle donnée a fuité ?</h2>${cards(guides, rows)}
<h2>Dans tous les cas</h2>${steps(always)}
<h2>Vos droits</h2><p>Si vous pensez que l’organisme a mal protégé vos données, vous pouvez ${link(cnil + "adresser-une-plainte", "saisir la CNIL")}. En cas de fraude, portez plainte au commissariat ou à la gendarmerie.</p><p>Une fuite ne donne pas automatiquement droit à une indemnisation. Il faut démontrer une violation du RGPD, un préjudice réel et un lien entre les deux. La demande se fait devant le juge, car la CNIL n’accorde pas de dommages et intérêts.</p>
${support}${cited(["fuite", "iban", "violation", "etapes", "indemnite", "hameconnage"])}</article>`),
});

export function guidePage(g, rows, all) {
  const found = matching(g, rows),
    refs = [...new Set([...g.sources, "hameconnage"])],
    themes = all.filter(
      (t) => t.kind === "donnee" && g.rule.test(normalizar(t.name)),
    );
  return {
    title: g.title,
    crumb: g.name,
    description: g.description,
    type: "article",
    published: PUBLISHED,
    facts: { citation: refs.map((name) => pages[name][1]) },
    content: bind(
      `<article class="fiche"><a class="retour" href="/guides/">Tous les guides</a><h1>${g.title}</h1><p>${g.intro}</p><h2>À faire maintenant</h2>${steps(g.now)}<section class="demande"><h2>${g.after}</h2>${steps(g.used)}</section>${support}${cited(refs)}${
        found.length
          ? `<h2>Dernières fuites qui citent cette donnée</h2>${mentions(found.slice(0, 5))}${themes.length ? `<p>Toutes les fiches : ${themes.map((t) => `<a href="${t.path}">${esc(t.name)}</a>`).join(", ")}</p>` : ""}`
          : ""
      }<h2>Les autres guides</h2>${cards(
        guides.filter((other) => other !== g),
        rows,
      )}</article>`,
    ),
  };
}
